/**
 * Handlers for git hook events: post-merge / post-rewrite (pull), pre-push, and the
 * merge driver. Each returns an exit code and never throws: on an internal error it
 * prints a warning and lets git continue (SPEC 8.2 step 6).
 */
import fs from 'node:fs';
import { capWarnings, collectNotes, folderWarnings, formatCatchup } from '../core/catchup.js';
import { localDate } from '../core/edit.js';
import { tamperWarnings } from '../core/tamper.js';
import { gitConfig, runGit, tryGit } from '../core/git.js';
import { mergeHandoffs } from '../core/merge.js';
import { checkPush, parsePrePushInput } from '../core/staleness.js';
import { readState, updateState } from '../core/state.js';
import { instructionFileWarning, resolveRepo } from '../core/paths.js';
import { sanitizeForDisplay } from '../core/sanitize.js';
import { changedTeammates, commitExists, instructionFilesInWorkTree } from '../core/teammates.js';
import { fullHead, openWorkspace } from '../core/workspace.js';
import type { CommandContext } from '../commands/types.js';
import { agentEnvMarker, HOOK_BLOCK_EXIT, isSkipped } from './env.js';

export type PrePushMode = 'auto' | 'warn' | 'off';

/** Text fed back to an agent (or shown to a human) when the handoff is stale (SPEC 8.1). */
export function staleReason(handoffRel: string): string {
  return `Update ${handoffRel} (message, Now, Next for you, History line, any decisions), run \`npx teamhandoff lint\` if available and fix what it reports, commit it, then push again.`;
}

/** Run a handler, turning any internal error into a warning and exit 0. */
export async function failOpen(
  ctx: CommandContext,
  what: string,
  handler: () => number | Promise<number>,
): Promise<number> {
  try {
    return await handler();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    ctx.stderr(`teamhandoff: ${what} skipped after an internal error: ${message}\n`);
    return 0;
  }
}

function warnInstructionFiles(ctx: CommandContext, root: string): void {
  for (const file of instructionFilesInWorkTree(root)) {
    ctx.stdout(`teamhandoff: WARNING: ${sanitizeForDisplay(instructionFileWarning(file))}\n`);
  }
}

/**
 * After a pull: print changed teammates' messages, mark them pending for the agent.
 * `post-rewrite amend` is ignored; `post-rewrite rebase` and `post-merge` both land here.
 */
export function handlePull(ctx: CommandContext, event: string, args: readonly string[]): number {
  if (isSkipped(ctx.env)) return 0;
  if (event === 'post-rewrite' && args[0] !== 'rebase') return 0;
  const repo = resolveRepo(ctx.cwd);
  const root = repo.root;
  const head = fullHead(root);
  if (!head) return 0;
  const state = readState(repo.stateDir);
  // Nothing new since the last run (SPEC 12 idle path, < 200 ms): only the cheap
  // instruction-file check. Folder checks already ran when these commits arrived,
  // and the user's identity (three git config calls) isn't needed.
  if (state.terminalSeen === head) {
    warnInstructionFiles(ctx, root);
    return 0;
  }
  const workspace = openWorkspace(ctx.cwd, repo);
  const from =
    state.terminalSeen && commitExists(root, state.terminalSeen)
      ? state.terminalSeen
      : tryGit(['rev-parse', '--verify', '-q', 'ORIG_HEAD'], { cwd: root });
  warnInstructionFiles(ctx, root);
  // ORIG_HEAD can also show that nothing moved.
  if (from === head) return 0;
  const authors = from ? changedTeammates(root, from, head, workspace.user.slug) : [];
  // Capped so pull output stays short; `teamhandoff verify` lists every one.
  for (const warning of capWarnings(folderWarnings(root, workspace.user.slug, head, from))) {
    ctx.stdout(`teamhandoff: WARNING: ${warning}\n`);
  }
  // Tamper warnings for edits in what was just pulled.
  const warn = (author: string) => tamperWarnings(root, author, head, from);
  ctx.stdout(formatCatchup(collectNotes(root, authors, head, warn)));
  updateState(workspace.repo.stateDir, (s) => ({
    ...s,
    terminalSeen: head,
    pending: [...new Set([...s.pending, ...authors])].sort(),
  }));
  return 0;
}

/** Read the pre-push mode from git config, defaulting to auto. */
export function prePushMode(root: string): PrePushMode {
  const value = gitConfig('teamhandoff.prePush', root);
  return value === 'warn' || value === 'off' ? value : 'auto';
}

/** Hook for headless writing (M4). Returns an exit code, or null when unavailable. */
export type AutoWriter = (
  ctx: CommandContext,
  uncovered: readonly string[],
) => Promise<number | null>;

/**
 * pre-push (SPEC 8.2): allow fresh pushes silently; for stale ones, warn, or in
 * `auto` mode write the handoff and ask for a second push. Inside an agent, tell
 * the agent to write it (SPEC change 10).
 */
export async function handlePrePush(
  ctx: CommandContext,
  stdin: string,
  autoWrite?: AutoWriter,
): Promise<number> {
  if (isSkipped(ctx.env)) return 0;
  const workspace = openWorkspace(ctx.cwd);
  const root = workspace.repo.root;
  const mode = prePushMode(root);
  if (mode === 'off' || !fs.existsSync(workspace.handoffFile)) return 0;
  const result = checkPush(
    root,
    parsePrePushInput(stdin),
    workspace.handoffRel,
    workspace.user.email,
  );
  if (!result.stale) return 0;

  // `warn` is the user's explicit choice and applies inside agents too.
  if (mode === 'auto' && agentEnvMarker(ctx.env)) {
    ctx.stderr(
      `teamhandoff: handoff is stale. ${staleReason(workspace.handoffRel)}\n` +
        `teamhandoff: (blocked because ${agentEnvMarker(ctx.env) ?? ''} is set. A person, not an agent, can push anyway with TEAMHANDOFF_SKIP=1 git push.)\n`,
    );
    return HOOK_BLOCK_EXIT;
  }
  if (mode === 'auto' && autoWrite) {
    // The handoff commit lands on HEAD, so writing only helps when HEAD is what's
    // being pushed. Pushing another branch, an older commit or a tag just warns.
    const head = tryGit(['rev-parse', 'HEAD'], { cwd: root });
    if (head !== null && result.tips.every((tip) => tip === head)) {
      const code = await autoWrite(ctx, result.uncovered);
      if (code !== null) return code;
    } else {
      ctx.stderr(
        `teamhandoff: not writing your handoff automatically: this push isn't your current commit.\n`,
      );
    }
  }
  ctx.stderr(
    `teamhandoff: ${workspace.handoffRel} wasn't updated for ${result.uncovered.length} commit(s). ` +
      `Consider: npx teamhandoff write (or set teamhandoff.prePush=off)\n`,
  );
  return 0;
}

/**
 * Merge driver: `merge-driver <base> <ours> <theirs> <path>`. Writes the result into
 * <ours> and returns 0. When it can't merge safely it falls back to git's own
 * three-way merge; conflicts then come back as HOOK_BLOCK_EXIT with markers in the
 * file. Any other code makes run.sh run `git merge-file` itself.
 */
export function handleMergeDriver(ctx: CommandContext, args: readonly string[]): number {
  const [base, ours, theirs] = args;
  if (!base || !ours || !theirs) return 1;
  try {
    const merged = mergeHandoffs(
      fs.readFileSync(base, 'utf8'),
      fs.readFileSync(ours, 'utf8'),
      fs.readFileSync(theirs, 'utf8'),
      localDate(ctx.now),
    );
    fs.writeFileSync(ours, merged);
    return 0;
  } catch {
    const result = runGit(['merge-file', ours, base, theirs], { cwd: ctx.cwd });
    if (result.status === 0) return 0;
    // merge-file exits with the number of conflicts (> 0), or < 0 on error.
    return result.status !== null && result.status > 0 ? HOOK_BLOCK_EXIT : 1;
  }
}
