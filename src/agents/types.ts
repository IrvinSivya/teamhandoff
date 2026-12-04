/**
 * The contract every agent adapter implements.
 *
 * Hook handling is split in two: handlers in src/hooks/agent-events.ts decide
 * *what* to do (inject context, deny a push, nudge at stop) using an agent-neutral
 * ParsedEvent and HookDecision; adapters translate the agent's stdin JSON into a
 * ParsedEvent and render a HookDecision as that agent's exact stdout and exit code.
 */
import type { InstallRecord } from '../core/state.js';

export const AGENT_NAMES = ['claude', 'codex', 'gemini', 'cursor', 'copilot'] as const;
export type AgentName = (typeof AGENT_NAMES)[number];

export const HOOK_EVENTS = ['session-start', 'pre-tool', 'stop'] as const;
export type HookEvent = (typeof HOOK_EVENTS)[number];

export interface ParsedEvent {
  event: HookEvent;
  sessionId: string | null;
  /** Directory the agent is working in (falls back to the process cwd). */
  cwd: string | null;
  /** Session start reason: startup, resume, clear, compact (agent-specific values). */
  source: string | null;
  /** Shell command about to run (pre-tool only). */
  command: string | null;
  /** True when this stop event follows a stop we already blocked (loop guard). */
  stopHookActive: boolean;
}

export type HookDecision =
  | { kind: 'none' }
  | { kind: 'context'; text: string }
  | { kind: 'deny'; reason: string }
  | { kind: 'block-stop'; reason: string }
  | { kind: 'notify'; text: string };

export interface RenderedOutput {
  stdout: string;
  exitCode: number;
}

export interface AgentInstallContext {
  root: string;
  commonDir: string;
  /** Absolute path of the hook launcher (`~/.teamhandoff/hook.mjs`). */
  launcher: string;
  record: InstallRecord;
  /** The user's home folder. */
  home: string;
  /** Environment (CODEX_HOME and similar overrides). */
  env: NodeJS.ProcessEnv;
}

export interface AgentAdapter {
  name: AgentName;
  /** Executable names that suggest the agent is installed. */
  executables: readonly string[];
  parse: (event: HookEvent, payload: Record<string, unknown>) => ParsedEvent;
  render: (event: HookEvent, decision: HookDecision) => RenderedOutput;
  /** Throw a UserError if install would fail; runs before init changes anything. */
  check: (ctx: AgentInstallContext) => void;
  /** Write this agent's hook config; returns notes for the user. */
  install: (ctx: AgentInstallContext) => string[];
  /** Remove what install wrote. */
  uninstall: (ctx: AgentInstallContext) => string[];
}

/** Read a string field from an unknown JSON object. */
export function str(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' ? value : null;
}

/** Read a nested object field. */
export function obj(payload: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = payload[key];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
