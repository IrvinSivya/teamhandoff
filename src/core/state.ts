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

export interface InstallRecord {
  createdAgentsMd: boolean;
  createdClaudeMd: boolean;
  /** Exact line we inserted into an existing CLAUDE.md, so uninstall removes only that. */
  claudeImportAdded: boolean;
  /** Files we appended a line to (husky hook files, lefthook-local.yml...). */
  appendedLines: { file: string; line: string }[];
  /** Files we created and should delete on uninstall (repo-relative or absolute). */
  createdFiles: string[];
  /** git config keys we set (local scope). */
  gitConfigKeys: string[];
  agents: string[];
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
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(statePath(stateDir), 'utf8'));
  } catch {
    return defaultState();
  }
  return normalizeState(raw);
}

/** Write state atomically. Prunes old sessions first. */
export function writeState(stateDir: string, state: State, now: Date = new Date()): void {
  fs.mkdirSync(stateDir, { recursive: true });
  const target = statePath(stateDir);
  const temp = `${target}.${process.pid}.tmp`;
  const pruned = { ...state, sessions: pruneSessions(state.sessions, now) };
  fs.writeFileSync(temp, `${JSON.stringify(pruned, null, 2)}\n`);
  fs.renameSync(temp, target);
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
  if (typeof raw.terminalSeen === 'string') state.terminalSeen = raw.terminalSeen;
  if (typeof raw.agentSeen === 'string') state.agentSeen = raw.agentSeen;
  if (Array.isArray(raw.pending)) {
    state.pending = raw.pending.filter((item): item is string => typeof item === 'string');
  }
  if (isRecord(raw.sessions)) {
    for (const [id, session] of Object.entries(raw.sessions)) {
      if (isRecord(session) && typeof session.startedAt === 'string') {
        state.sessions[id] = {
          startHead: typeof session.startHead === 'string' ? session.startHead : null,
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
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const appended = Array.isArray(raw.appendedLines)
    ? raw.appendedLines.flatMap((item) =>
        isRecord(item) && typeof item.file === 'string' && typeof item.line === 'string'
          ? [{ file: item.file, line: item.line }]
          : [],
      )
    : [];
  return {
    createdAgentsMd: raw.createdAgentsMd === true,
    createdClaudeMd: raw.createdClaudeMd === true,
    claudeImportAdded: raw.claudeImportAdded === true,
    appendedLines: appended,
    createdFiles: strings(raw.createdFiles),
    gitConfigKeys: strings(raw.gitConfigKeys),
    agents: strings(raw.agents),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
