/**
 * Agent-neutral handlers for agent hook events (SPEC 8.1, 8.4, 8.5).
 *
 * - session-start: inject what changed in teammates' files since this clone's
 *   agent last looked (zero output when nothing changed), then advance agentSeen.
 * - pre-tool: deny a `git push` while the user's handoff is stale, with the
 *   instructions as the reason, so the agent writes it from its own context.
 * - stop: once per session, if code changed but the handoff didn't, nudge.
 * Each returns a HookDecision; adapters turn it into the agent's exact output.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { capWarnings, folderWarnings } from '../core/catchup.js';
import { buildContext, type TeammateUpdate } from '../core/context.js';
import { gitConfig, tryGit } from '../core/git.js';
import { checkHead } from '../core/staleness.js';
import { readState, updateState } from '../core/state.js';
import { runtimeDir } from '../install/runtime.js';
import { HANDOFF_DIR, instructionFileWarning } from '../core/paths.js';
import { sanitizeForDisplay } from '../core/sanitize.js';
import {
  changedTeammates,
  commitExists,
  handoffAt,
  instructionFilesInWorkTree,
  lastCommitFor,
} from '../core/teammates.js';
import { fullHead, openWorkspace, type Workspace } from '../core/workspace.js';
import type { HookDecision, ParsedEvent } from '../agents/types.js';
import { tamperWarnings } from '../core/tamper.js';
import { isSkipped } from './env.js';
import { prePushMode, staleReason } from './git-events.js';
import { claimOnce } from './once.js';
import { findGitPushes } from './push-detect.js';

export const STOP_NUDGE =
  "Code changed but your handoff didn't. If you made a decision a teammate could undo, record it now.";

export interface AgentHookContext {
  cwd: string;
  env: NodeJS.ProcessEnv;
  now: Date;
  /** Extra warnings per teammate (tamper evidence plugs in here). */
  warningsFor?: (workspace: Workspace, author: string) => string[];
  /** Extra text added at session start (Gemini gets the AGENTS.md block). */
  sessionPrefix?: string;
}

export function handleSessionStart(ctx: AgentHookContext, event: ParsedEvent): HookDecision {
  if (isSkipped(ctx.env)) return { kind: 'none' };
  const workspace = installedWorkspace(event.cwd ?? ctx.cwd);
  if (!workspace) return { kind: 'none' };
  const root = workspace.repo.root;
  const head = fullHead(root);
  const state = readState(workspace.repo.stateDir);
  const sessionId = event.sessionId ?? 'unknown';

  recordSessionStart(workspace, sessionId, head, ctx.now);
  // A resumed session already holds what we injected before.
  if (event.source === 'resume' || !head) return { kind: 'none' };
  if (
    !claimOnce(workspace.repo.stateDir, `session-start:${sessionId}:${event.source ?? ''}:${head}`)
  ) {
    return { kind: 'none' };
  }

  const since = state.agentSeen && commitExists(root, state.agentSeen) ? state.agentSeen : null;
  const text = sessionPayload(workspace, head, since, ctx.warningsFor, ctx.sessionPrefix);

  updateState(workspace.repo.stateDir, (s) => ({ ...s, agentSeen: head, pending: [] }), ctx.now);
  return text ? { kind: 'context', text } : { kind: 'none' };
}

/**
 * The session-start text: warnings about odd files, then what changed in each
 * teammate's handoff between `since` (null: first look, full files) and `head`.
 * Shared by the hook and `teamhandoff context`; it changes no state.
 */
export function sessionPayload(
  workspace: Workspace,
  head: string,
  since: string | null,
  warningsFor?: (workspace: Workspace, author: string) => string[],
  prefix?: string,
): string {
  const root = workspace.repo.root;
  const authors = changedTeammates(root, since, head, workspace.user.slug);
  const updates: TeammateUpdate[] = authors.flatMap((author) => {
    const after = handoffAt(root, head, author);
    if (!after) return [];
    return [
      {
        author,
        sha: lastCommitFor(root, author, head),
        before: since ? handoffAt(root, since, author) : null,
        after,
        warnings: warningsFor?.(workspace, author) ?? tamperWarnings(root, author, head, since),
      },
    ];
  });
  const warnings = capWarnings([
    ...instructionFilesInWorkTree(root).map((file) =>
      sanitizeForDisplay(instructionFileWarning(file)),
    ),
    ...folderWarnings(root, workspace.user.slug, head, since),
  ]).map((w) => `WARNING: ${w}`);
  return [prefix ?? '', ...warnings, buildContext(updates)].filter(Boolean).join('\n\n');
}

export function handlePreTool(ctx: AgentHookContext, event: ParsedEvent): HookDecision {
  if (isSkipped(ctx.env)) return { kind: 'none' };
  const start = event.cwd ?? ctx.cwd;
  // Check the repo each push actually runs in (`cd ../api && git push` pushes ../api).
  const dirs = findGitPushes(event.command ?? '')
    .filter((push) => !push.skipped)
    .map((push) => path.resolve(start, push.dir));
  for (const dir of new Set(dirs)) {
    const reason = staleReasonFor(dir);
    if (reason) return { kind: 'deny', reason };
  }
  return { kind: 'none' };
}

/** The 8.1 reason if `dir` is in a teamhandoff repo whose handoff is stale, else null. */
function staleReasonFor(dir: string): string | null {
  const workspace = installedWorkspace(dir);
  if (!workspace || !fs.existsSync(workspace.handoffFile)) return null;
  // Same switch as the git pre-push hook: only `auto` (the default) blocks agents.
  if (prePushMode(workspace.repo.root) !== 'auto') return null;
  const result = checkHead(workspace.repo.root, workspace.handoffRel, workspace.user.email);
  return result.stale ? staleReason(workspace.handoffRel) : null;
}

export type StopNudgeMode = 'block' | 'message' | 'off';

export function stopNudgeMode(root: string): StopNudgeMode {
  const value = gitConfig('teamhandoff.stopNudge', root);
  return value === 'message' || value === 'off' ? value : 'block';
}

export function handleStop(ctx: AgentHookContext, event: ParsedEvent): HookDecision {
  if (isSkipped(ctx.env) || event.stopHookActive) return { kind: 'none' };
  const workspace = installedWorkspace(event.cwd ?? ctx.cwd);
  if (!workspace) return { kind: 'none' };
  const root = workspace.repo.root;
  const mode = stopNudgeMode(root);
  if (mode === 'off' || !fs.existsSync(workspace.handoffFile)) return { kind: 'none' };
  const sessionId = event.sessionId ?? 'unknown';
  const state = readState(workspace.repo.stateDir);
  const session = state.sessions[sessionId];
  if (!session || session.nudged || !session.startHead) return { kind: 'none' };

  // Only what this session changed: files already dirty at start count if they changed again.
  const changed = changedSince(root, session.startHead).filter(
    (file) => fingerprint(root, file) !== session.startDirty[file],
  );
  if (changed.includes(workspace.handoffRel) || !changed.some(isCodePath)) return { kind: 'none' };
  if (!claimOnce(workspace.repo.stateDir, `stop:${sessionId}`)) return { kind: 'none' };

  updateState(
    workspace.repo.stateDir,
    (s) => {
      const current = s.sessions[sessionId] ?? session;
      return { ...s, sessions: { ...s.sessions, [sessionId]: { ...current, nudged: true } } };
    },
    ctx.now,
  );
  return mode === 'message'
    ? { kind: 'notify', text: STOP_NUDGE }
    : { kind: 'block-stop', reason: STOP_NUDGE };
}

/** Files changed since `rev`: committed, staged, unstaged and untracked. */
function changedSince(root: string, rev: string): string[] {
  const diff = tryGit(['diff', '--name-only', '--no-renames', rev], { cwd: root }) ?? '';
  const untracked = tryGit(['ls-files', '--others', '--exclude-standard'], { cwd: root }) ?? '';
  return [...diff.split(/\r?\n/), ...untracked.split(/\r?\n/)].filter(Boolean);
}

/** Code, as opposed to docs or handoff files. Docs-only sessions get no nudge (SPEC 8.5). */
export function isCodePath(file: string): boolean {
  if (file.startsWith(`${HANDOFF_DIR}/`)) return false;
  if (/^docs?\//i.test(file)) return false;
  return (
    !/\.(md|mdx|markdown|txt|rst|adoc)$/i.test(file) && !/^(LICENSE|CHANGELOG|AUTHORS)/i.test(file)
  );
}

function recordSessionStart(
  workspace: Workspace,
  sessionId: string,
  head: string | null,
  now: Date,
): void {
  const root = workspace.repo.root;
  // Snapshot outside the lock: it runs git and reads files.
  const startDirty = head ? snapshotDirty(root, head) : {};
  updateState(
    workspace.repo.stateDir,
    (state) => {
      if (state.sessions[sessionId]) return state; // resume/compact keep the original start
      const session = { startHead: head, startedAt: now.toISOString(), nudged: false, startDirty };
      return { ...state, sessions: { ...state.sessions, [sessionId]: session } };
    },
    now,
  );
}

/** At most this many already-dirty files are remembered per session. */
const MAX_SNAPSHOT_FILES = 200;
/** Files above this size are fingerprinted by size and mtime instead of content. */
const MAX_HASHED_BYTES = 2_000_000;

/** Fingerprints of files already changed or untracked relative to `head`. */
function snapshotDirty(root: string, head: string): Record<string, string> {
  const snapshot: Record<string, string> = {};
  for (const file of changedSince(root, head).slice(0, MAX_SNAPSHOT_FILES)) {
    snapshot[file] = fingerprint(root, file);
  }
  return snapshot;
}

/** A short content fingerprint of a work-tree file ('-' when it doesn't exist). */
function fingerprint(root: string, file: string): string {
  const full = path.join(root, file);
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile()) return 'other';
    if (stat.size > MAX_HASHED_BYTES) return `size:${String(stat.size)}:${String(stat.mtimeMs)}`;
    return crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex').slice(0, 16);
  } catch {
    return '-';
  }
}

/** The workspace at `dir` if teamhandoff is installed there, else null (never creates state). */
function installedWorkspace(dir: string): Workspace | null {
  let workspace: Workspace;
  try {
    workspace = openWorkspace(dir);
  } catch {
    return null; // not a git repo, or one we can't read
  }
  return fs.existsSync(runtimeDir(workspace.repo.stateDir)) ? workspace : null;
}
