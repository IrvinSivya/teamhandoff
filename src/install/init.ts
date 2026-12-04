/**
 * `teamhandoff init`: idempotent setup for one clone (SPEC section 11).
 *
 * Shared, committed changes: `.teamhandoff/<user>.md`, the AGENTS.md block, the
 * CLAUDE.md import. Everything else is local to this clone: the runtime copy and
 * hook dispatcher under `.git/teamhandoff/`, git hooks in `.git/config`, the merge
 * driver, and agent hook configs in local or user-level files. Every change is
 * recorded in state.json so `uninstall` can revert exactly.
 */
import fs from 'node:fs';
import path from 'node:path';
import { localDate, templateHandoff } from '../core/edit.js';
import { UserError } from '../core/errors.js';
import { runGit, tryGit } from '../core/git.js';
import { handoffAbsPath, handoffRelPath, resolveRepo, type RepoPaths } from '../core/paths.js';
import { emptyInstallRecord, readState, updateState, type InstallRecord } from '../core/state.js';
import { resolveUser, validateSlug, type ResolvedUser } from '../core/user.js';
import { footerIdentity, fullHead, shortHead } from '../core/workspace.js';
import { ensureClaudeImport, findBlock, upsertAgentsBlock } from './blocks.js';
import { findForeignContent } from './foreign.js';
import { installGitHooks } from './githooks.js';
import { installMergeDriver } from './mergedriver.js';
import { installRuntime, writeDispatcher } from './runtime.js';

export interface InitOptions {
  cwd: string;
  now: Date;
  /** Override the handoff name (stored in `git config teamhandoff.user`). */
  user?: string | undefined;
  /** Where the built CLI lives; defaults to the running build. */
  runtimeSource?: string | undefined;
  /** Use pre-2.54 hook installation even on newer git. */
  forceLegacyHooks?: boolean | undefined;
  /** Checks run before anything is changed; they throw a UserError to stop init. */
  preflight?: readonly ((repo: RepoPaths) => void)[];
  /** Extra installers run after the core setup (agent adapters plug in here). */
  extraSteps?: readonly ((ctx: InitStepContext) => string[])[];
}

export interface InitStepContext {
  repo: RepoPaths;
  user: string;
  record: InstallRecord;
}

export interface InitResult {
  user: string;
  notes: string[];
}

/** Init refused to run; the message explains why and what to do. */
export class InitRefusedError extends UserError {}

export function runInit(options: InitOptions): InitResult {
  const repo = resolveRepo(options.cwd);
  const state = readState(repo.stateDir);
  const record = state.install ?? emptyInstallRecord();
  const notes: string[] = [];
  for (const check of options.preflight ?? []) check(repo);

  let user: ResolvedUser;
  try {
    if (options.user !== undefined) setUserOverride(repo.root, options.user, record);
    user = resolveUser(repo.root);
    refuseUnsafeFolder(repo.root, user.slug);

    notes.push(...createOwnHandoff(repo, options, user));
    notes.push(...updateSharedFiles(repo.root, record));

    installRuntime(repo.stateDir, options.runtimeSource);
    writeDispatcher(repo.stateDir);
    const hookPaths = { root: repo.root, commonDir: repo.commonDir, stateDir: repo.stateDir };
    notes.push(
      ...installGitHooks(hookPaths, record, { forceLegacy: options.forceLegacyHooks ?? false }),
    );
    notes.push(...installMergeDriver(hookPaths, record));
    for (const step of options.extraSteps ?? [])
      notes.push(...step({ repo, user: user.slug, record }));
  } finally {
    // Saved even when a step fails, so uninstall can still undo what was done.
    const head = fullHead(repo.root);
    updateState(repo.stateDir, (latest) => ({
      ...latest,
      // First run: start the terminal feed from here; the agent still gets full files once.
      terminalSeen: latest.terminalSeen ?? head,
      install: record,
    }));
  }
  notes.push(
    `you are "${user.slug}" (from ${user.source}); change with: teamhandoff init --user <name>`,
    'Commit .teamhandoff/, AGENTS.md and CLAUDE.md. Teammates run `npx teamhandoff init` once after cloning.',
  );
  return { user: user.slug, notes };
}

function setUserOverride(root: string, slug: string, record: InstallRecord): void {
  const problem = validateSlug(slug);
  if (problem) throw new InitRefusedError(problem);
  runGit(['config', '--local', 'teamhandoff.user', slug], { cwd: root });
  if (!record.gitConfigKeys.includes('teamhandoff.user'))
    record.gitConfigKeys.push('teamhandoff.user');
}

/** Refuse foreign `.teamhandoff/` content and ignored handoff paths (SPEC change 2). */
function refuseUnsafeFolder(root: string, slug: string): void {
  const foreign = findForeignContent(root);
  if (foreign.length > 0) {
    const list = foreign.map((entry) => `  .teamhandoff/${entry.name} ${entry.reason}`).join('\n');
    throw new InitRefusedError(
      `.teamhandoff/ contains files teamhandoff didn't write, so it won't touch the folder:\n${list}\n` +
        'Another tool may use this folder. Move those files, then run init again.',
    );
  }
  const rel = handoffRelPath(slug);
  if (tryGit(['check-ignore', '-q', '--', rel], { cwd: root }) !== null) {
    throw new InitRefusedError(
      `${rel} is ignored by git (.gitignore, .git/info/exclude or a global excludes file), ` +
        'so teammates would never see it. Remove the ignore rule for .teamhandoff/, then run init again.',
    );
  }
}

function createOwnHandoff(
  repo: RepoPaths,
  options: InitOptions,
  user: ReturnType<typeof resolveUser>,
): string[] {
  const file = handoffAbsPath(repo.root, user.slug);
  if (fs.existsSync(file)) return [];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = templateHandoff(
    footerIdentity(repo.root, user),
    localDate(options.now),
    shortHead(repo.root),
  );
  fs.writeFileSync(file, text);
  return [`created ${handoffRelPath(user.slug)}`];
}

/** Insert or refresh the AGENTS.md block and the CLAUDE.md import. */
function updateSharedFiles(root: string, record: InstallRecord): string[] {
  const notes: string[] = [];
  const agentsFile = path.join(root, 'AGENTS.md');
  const agentsBefore = readIfExists(agentsFile);
  const agents = upsertAgentsBlock(agentsBefore, record.agentsMd.inserted);
  if (agents.changed) {
    fs.writeFileSync(agentsFile, agents.text);
    notes.push(
      agentsBefore === null
        ? 'created AGENTS.md with the teamhandoff block'
        : findBlock(agentsBefore)
          ? 'updated the teamhandoff block in AGENTS.md'
          : 'added the teamhandoff block to AGENTS.md',
    );
  }
  record.agentsMd = {
    created: record.agentsMd.created || agentsBefore === null,
    inserted: agents.inserted ?? record.agentsMd.inserted,
  };

  const claudeFile = path.join(root, 'CLAUDE.md');
  const claudeBefore = readIfExists(claudeFile);
  const claude = ensureClaudeImport(claudeBefore);
  if (claude.changed) {
    fs.writeFileSync(claudeFile, claude.text);
    notes.push(
      claudeBefore === null
        ? 'created CLAUDE.md importing AGENTS.md'
        : 'added @AGENTS.md to the top of CLAUDE.md',
    );
  }
  record.claudeMd = {
    created: record.claudeMd.created || claudeBefore === null,
    inserted: claude.inserted ?? record.claudeMd.inserted,
  };
  // State is shared by every worktree; remember which checkout's files we edited.
  if (agents.changed || claude.changed) record.sharedFilesRoot = root;
  return notes;
}

function readIfExists(file: string): string | null {
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}
