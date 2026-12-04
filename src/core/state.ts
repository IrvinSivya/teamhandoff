/**
 * Local per-clone state in `<git common dir>/teamhandoff/state.json` (never committed).
 *
 * - terminalSeen: commit at which teammates' messages were last printed in the terminal.
 * - agentSeen: commit at which teammates' handoffs were last injected into an agent.
 *   Pull advances terminalSeen only; a successful SessionStart advances agentSeen
 *   (SPEC 8.3 and 8.4), so the agent still gets what the human already saw.
 * - pending: teammates whose files changed since agentSeen.
 * - sessions: per agent session, the HEAD at start and whether we already nudged.
 * - install: what `init` created or modified, so `uninstall` can revert exactly.
 *
 * Writes are atomic (write a temp file, then rename) so a crash never leaves
 * half-written JSON. Unknown or corrupt state falls back to defaults.
 */
import fs from 'node:fs';
import path from 'node:path';

export const STATE_VERSION = 1;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 50;

export interface SessionState {
  startHead: string | null;
  startedAt: string;
  nudged: boolean;
}

/** What `init` changed, so `uninstall` can revert exactly that and nothing else. */
export interface InstallRecord {
  /** AGENTS.md: whether we created the file, and the exact text we appended. */
  agentsMd: { created: boolean; inserted: string | null };
  /** CLAUDE.md: whether we created the file, and the exact import line we inserted. */
  claudeMd: { created: boolean; inserted: string | null };
  /** How git hooks were installed. */
  hookMode: 'config' | 'shim' | 'husky' | 'manual' | null;
  /** Hook shim files we wrote, and where we moved the hook that was there before. */
  shims: { file: string; previous: string | null }[];
  /** Lines appended to existing files (husky hooks, .git/info/exclude, ...). */
  appendedLines: { file: string; line: string }[];
  /** Files we created and delete on uninstall (absolute paths). */
  createdFiles: string[];
  /** Local git config keys we set. */
  gitConfigKeys: string[];
  /** Agents configured by init. */
  agents: string[];
  /** Work tree whose AGENTS.md and CLAUDE.md init edited (worktrees share this state). */
  sharedFilesRoot: string | null;
}

export function emptyInstallRecord(): InstallRecord {
  return {
    agentsMd: { created: false, inserted: null },
    claudeMd: { created: false, inserted: null },
    hookMode: null,
    shims: [],
    appendedLines: [],
    createdFiles: [],
    gitConfigKeys: [],
    agents: [],
    sharedFilesRoot: null,
  };
}

export interface State {
  version: number;
  terminalSeen: string | null;
  agentSeen: string | null;
  pending: string[];
  sessions: Record<string, SessionState>;
  install: InstallRecord | null;
}

export function defaultState(): State {
  return {
    version: STATE_VERSION,
    terminalSeen: null,
    agentSeen: null,
    pending: [],
    sessions: {},
    install: null,
  };
}

export function statePath(stateDir: string): string {
  return path.join(stateDir, 'state.json');
}

/** Read state, returning defaults when the file is missing or unreadable. */
export function readState(stateDir: string): State {
  const file = statePath(stateDir);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return defaultState();
  }
  try {
    return normalizeState(JSON.parse(text));
  } catch {
    // Keep the unreadable file so the install record isn't silently lost.
    fs.copyFileSync(file, `${file}.corrupt-${Date.now()}`);
    return defaultState();
  }
}

/** Write state atomically. Prunes old sessions first. */
export function writeState(stateDir: string, state: State, now: Date = new Date()): void {
  fs.mkdirSync(stateDir, { recursive: true });
  const target = statePath(stateDir);
  const temp = `${target}.${process.pid}.tmp`;
  const pruned = { ...state, sessions: pruneSessions(state.sessions, now) };
  fs.writeFileSync(temp, `${JSON.stringify(pruned, null, 2)}\n`);
  renameWithRetry(temp, target);
}

/**
 * On Windows, rename fails with EPERM/EBUSY while antivirus or another process has
 * the target open. Retry briefly, then give up and remove the temp file.
 */
function renameWithRetry(from: string, to: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= 5 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) {
        fs.rmSync(from, { force: true });
        throw error;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * (attempt + 1));
    }
  }
}

/** Read, change and write state in one step. */
export function updateState(stateDir: string, change: (state: State) => State): State {
  const next = change(readState(stateDir));
  writeState(stateDir, next);
  return next;
}

/** Drop sessions older than a week and keep at most the 50 newest. */
export function pruneSessions(
  sessions: Record<string, SessionState>,
  now: Date,
): Record<string, SessionState> {
  const fresh = Object.entries(sessions)
    .filter(([, session]) => now.getTime() - Date.parse(session.startedAt) < SESSION_TTL_MS)
    .sort(([, a], [, b]) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, MAX_SESSIONS);
  return Object.fromEntries(fresh);
}

/** Coerce parsed JSON into a valid State, keeping only fields with the right types. */
function normalizeState(raw: unknown): State {
  const state = defaultState();
  if (!isRecord(raw)) return state;
  // Commit ids reach git as arguments, so accept only hex (never something like "--exec").
  if (isSha(raw.terminalSeen)) state.terminalSeen = raw.terminalSeen;
  if (isSha(raw.agentSeen)) state.agentSeen = raw.agentSeen;
  if (Array.isArray(raw.pending)) {
    state.pending = raw.pending.filter(
      (item): item is string => typeof item === 'string' && /^[a-z0-9-]{1,40}$/.test(item),
    );
  }
  if (isRecord(raw.sessions)) {
    for (const [id, session] of Object.entries(raw.sessions)) {
      if (UNSAFE_KEYS.has(id)) continue;
      if (isRecord(session) && typeof session.startedAt === 'string') {
        state.sessions[id] = {
          startHead: isSha(session.startHead) ? session.startHead : null,
          startedAt: session.startedAt,
          nudged: session.nudged === true,
        };
      }
    }
  }
  if (isRecord(raw.install)) state.install = normalizeInstall(raw.install);
  return state;
}

function normalizeInstall(raw: Record<string, unknown>): InstallRecord {
  const record = emptyInstallRecord();
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const fileEdit = (value: unknown): { created: boolean; inserted: string | null } =>
    isRecord(value)
      ? {
          created: value.created === true,
          inserted: typeof value.inserted === 'string' ? value.inserted : null,
        }
      : { created: false, inserted: null };
  record.agentsMd = fileEdit(raw.agentsMd);
  record.claudeMd = fileEdit(raw.claudeMd);
  const modes = ['config', 'shim', 'husky', 'manual'] as const;
  record.hookMode = modes.find((mode) => mode === raw.hookMode) ?? null;
  if (Array.isArray(raw.shims)) {
    record.shims = raw.shims.flatMap((item) =>
      isRecord(item) && typeof item.file === 'string'
        ? [{ file: item.file, previous: typeof item.previous === 'string' ? item.previous : null }]
        : [],
    );
  }
  if (Array.isArray(raw.appendedLines)) {
    record.appendedLines = raw.appendedLines.flatMap((item) =>
      isRecord(item) && typeof item.file === 'string' && typeof item.line === 'string'
        ? [{ file: item.file, line: item.line }]
        : [],
    );
  }
  record.createdFiles = strings(raw.createdFiles);
  record.gitConfigKeys = strings(raw.gitConfigKeys);
  record.agents = strings(raw.agents);
  record.sharedFilesRoot = typeof raw.sharedFilesRoot === 'string' ? raw.sharedFilesRoot : null;
  return record;
}

/** Keys that would modify an object's prototype instead of adding a property. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSha(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{4,64}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
