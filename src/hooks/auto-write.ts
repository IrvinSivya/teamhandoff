/**
 * Write the user's handoff without them (SPEC 8.2 step 4), for `pre-push` in `auto`
 * mode and for `teamhandoff write`.
 *
 * 1. Gather the uncovered commits' subjects and a diffstat (git reads only).
 * 2. Ask the first installed agent CLI in `teamhandoff.writeAgents` order, headless
 *    and read-only, with the bounded prompt. One agent at most, so the push waits
 *    no longer than `teamhandoff.timeout`.
 * 3. If there is no agent, or it fails, times out or answers with something that
 *    isn't a valid handoff, write the what-only fallback instead.
 * 4. Write the file and commit only it (`handoff: update <user>`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { HEADLESS_AGENTS, runHeadless, type HeadlessAgent } from '../agents/headless.js';
import { localDate } from '../core/edit.js';
import { gitConfig, runGit, tryGit } from '../core/git.js';
import { buildWritePrompt, type CommitInfo } from '../core/prompt.js';
import { footerIdentity, openWorkspace, shortHead, type Workspace } from '../core/workspace.js';
import type { CommandContext } from '../commands/types.js';
import { HOOK_BLOCK_EXIT } from './env.js';
import { acceptAgentOutput, fallbackHandoff } from '../core/writer.js';
import { findExecutable } from '../core/which.js';
import { sanitizeForDisplay } from '../core/sanitize.js';

export const DEFAULT_TIMEOUT_SECONDS = 90;
const MAX_COMMITS_LISTED = 200;

export interface WriteOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  now: Date;
  /** Short shas of the commits to describe. */
  uncovered: readonly string[];
  /** `none` skips agents and writes the fallback. Default: config order. */
  agent?: HeadlessAgent | 'none' | undefined;
  commit: boolean;
}

export type WriteResult =
  | {
      ok: true;
      /** Which agent wrote it, or null for the what-only fallback. */
      writtenBy: HeadlessAgent | null;
      /** Why the fallback was used, when it was. */
      fallbackReason: string | null;
      commitSha: string | null;
    }
  | { ok: false; reason: string };

export async function writeHandoff(
  workspace: Workspace,
  options: WriteOptions,
): Promise<WriteResult> {
  const root = workspace.repo.root;
  const blocked = whyNotNow(workspace);
  if (blocked) return { ok: false, reason: blocked };

  const current = fs.readFileSync(workspace.handoffFile, 'utf8');
  const commits = commitInfo(root, options.uncovered);
  const headSha = shortHead(root) ?? '-';
  const ctx = {
    today: localDate(options.now),
    headSha,
    identity: footerIdentity(root, workspace.user),
  };

  let writtenBy: HeadlessAgent | null = null;
  let fallbackReason: string | null = null;
  let text: string | null = null;
  const agent = options.agent === 'none' ? null : pickAgent(root, options.env, options.agent);
  if (agent) {
    const prompt = buildWritePrompt({
      user: workspace.user.slug,
      today: ctx.today,
      headSha,
      current,
      commits,
      totalCommits: options.uncovered.length,
      diffstat: diffstat(root, options.uncovered),
    });
    const result = await runHeadless(agent, prompt, {
      cwd: root,
      env: options.env,
      timeoutMs: timeoutSeconds(root) * 1000,
      model: gitConfig('teamhandoff.model', root),
    });
    if (result.ok) {
      const accepted = acceptAgentOutput(result.text, current, ctx);
      if (accepted.ok) {
        text = accepted.text;
        writtenBy = agent;
      } else {
        fallbackReason = `${agent}'s answer was unusable (${accepted.reason})`;
      }
    } else {
      fallbackReason = result.detail;
    }
  } else {
    fallbackReason = options.agent === 'none' ? 'asked for no agent' : 'no agent CLI found';
  }

  if (text === null) {
    const fallback = fallbackHandoff(current, commits, ctx, options.uncovered.length);
    if (!fallback.ok) {
      return { ok: false, reason: `your handoff file needs fixing first (${fallback.reason})` };
    }
    text = fallback.text;
  }

  fs.writeFileSync(workspace.handoffFile, text);
  if (!options.commit) return { ok: true, writtenBy, fallbackReason, commitSha: null };
  const committed = commitHandoff(workspace);
  if (!committed.ok) {
    // Put the file back so the user's tree is as it was, and say why git refused.
    fs.writeFileSync(workspace.handoffFile, current);
    return { ok: false, reason: `git commit failed: ${committed.error}` };
  }
  return { ok: true, writtenBy, fallbackReason, commitSha: committed.sha };
}

/** Situations where writing and committing would get in the user's way. */
function whyNotNow(workspace: Workspace): string | null {
  const root = workspace.repo.root;
  if (!fs.existsSync(workspace.handoffFile)) return `${workspace.handoffRel} doesn't exist`;
  const gitDir = tryGit(['rev-parse', '--absolute-git-dir'], { cwd: root });
  if (gitDir) {
    const busy = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'];
    if (busy.some((name) => fs.existsSync(path.join(gitDir, name)))) {
      return 'a merge, rebase or cherry-pick is in progress';
    }
  }
  const dirty = tryGit(['status', '--porcelain', '--', workspace.handoffRel], { cwd: root });
  if (dirty) return `${workspace.handoffRel} has uncommitted changes; commit or discard them first`;
  return null;
}

/** The first installed agent in config order (or the one asked for, if installed). */
function pickAgent(
  root: string,
  env: NodeJS.ProcessEnv,
  requested: HeadlessAgent | undefined,
): HeadlessAgent | null {
  // An empty teamhandoff.writeAgents means "no agents"; unset means the default order.
  const configured = tryGit(['config', '--get', 'teamhandoff.writeAgents'], { cwd: root });
  const order = requested
    ? [requested]
    : (configured ?? HEADLESS_AGENTS.join(','))
        .split(',')
        .map((name) => name.trim())
        .filter((name): name is HeadlessAgent =>
          (HEADLESS_AGENTS as readonly string[]).includes(name),
        );
  return order.find((name) => findExecutable(name, env) !== null) ?? null;
}

export function timeoutSeconds(root: string): number {
  const value = Number(gitConfig('teamhandoff.timeout', root));
  return Number.isFinite(value) && value >= 5 && value <= 600 ? value : DEFAULT_TIMEOUT_SECONDS;
}

/** Subjects of the given commits, newest first. */
function commitInfo(root: string, shas: readonly string[]): CommitInfo[] {
  if (shas.length === 0) return [];
  const out = tryGit(
    ['log', '--no-walk=sorted', '--format=%h%x00%s', ...shas.slice(0, MAX_COMMITS_LISTED)],
    { cwd: root },
  );
  return (out ?? '')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [sha = '', subject = ''] = line.split('\0');
      return { sha, subject };
    });
}

/** `path | +added -deleted` per file, summed over the commits, biggest first. */
function diffstat(root: string, shas: readonly string[]): string[] {
  if (shas.length === 0) return [];
  const out = tryGit(
    ['show', '--numstat', '--format=', '--no-renames', ...shas.slice(0, MAX_COMMITS_LISTED)],
    { cwd: root },
  );
  const totals = new Map<string, { added: number; deleted: number }>();
  for (const line of (out ?? '').split(/\r?\n/)) {
    const [added = '', deleted = '', file] = line.split('\t');
    if (!file) continue;
    const entry = totals.get(file) ?? { added: 0, deleted: 0 };
    entry.added += Number(added) || 0; // "-" for binary files
    entry.deleted += Number(deleted) || 0;
    totals.set(file, entry);
  }
  return [...totals.entries()]
    .sort(([, a], [, b]) => b.added + b.deleted - (a.added + a.deleted))
    .map(([file, { added, deleted }]) => `${file} | +${String(added)} -${String(deleted)}`);
}

/**
 * Commit only the handoff file, whatever else is staged. `--no-verify` skips the
 * user's pre-commit and commit-msg hooks: a formatter rewriting the file or a
 * commit-message rule rejecting "handoff: update" would break the push flow.
 */
function commitHandoff(
  workspace: Workspace,
): { ok: true; sha: string | null } | { ok: false; error: string } {
  const root = workspace.repo.root;
  const result = runGit(
    [
      'commit',
      '--no-verify',
      '-q',
      '-m',
      `handoff: update ${workspace.user.slug}`,
      '--',
      workspace.handoffRel,
    ],
    { cwd: root },
  );
  if (result.status !== 0) {
    const error = (result.stderr || result.stdout).trim().split(/\r?\n/)[0] ?? '';
    return { ok: false, error: sanitizeForDisplay(error.slice(0, 200)) || 'unknown error' };
  }
  return { ok: true, sha: shortHead(root) };
}

/** pre-push `auto` mode: write and commit, then ask for a second push. */
export async function autoWriteOnPush(
  ctx: CommandContext,
  uncovered: readonly string[],
): Promise<number | null> {
  const workspace = openWorkspace(ctx.cwd);
  const result = await writeHandoff(workspace, {
    cwd: ctx.cwd,
    env: ctx.env,
    now: ctx.now,
    uncovered,
    commit: true,
  });
  if (!result.ok) {
    ctx.stderr(`teamhandoff: couldn't write your handoff: ${result.reason}\n`);
    return null; // the caller warns and lets the push through
  }
  for (const line of describeWrite(workspace, result)) ctx.stderr(`teamhandoff: ${line}\n`);
  return HOOK_BLOCK_EXIT;
}

/** Human-readable lines about a successful write. */
export function describeWrite(
  workspace: Workspace,
  result: Extract<WriteResult, { ok: true }>,
): string[] {
  const lines: string[] = [];
  if (result.writtenBy) lines.push(`${workspace.handoffRel} written by ${result.writtenBy}.`);
  else {
    lines.push(
      `${workspace.handoffRel} got a short automatic update (${result.fallbackReason ?? 'no agent'}). Edit its message any time.`,
    );
  }
  lines.push(
    result.commitSha
      ? `handoff added (commit ${result.commitSha}). Push again.`
      : `updated ${workspace.handoffRel} but couldn't commit it; commit it, then push again.`,
  );
  return lines;
}
