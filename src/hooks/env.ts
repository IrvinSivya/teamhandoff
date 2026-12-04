/**
 * Environment checks shared by all hook handlers.
 */

/** Set on every headless agent call we make, so our own hooks stay silent inside it. */
export const NESTED_ENV = 'TEAMHANDOFF_NESTED';
/** Users set this to skip teamhandoff for one command, e.g. `TEAMHANDOFF_SKIP=1 git push`. */
export const SKIP_ENV = 'TEAMHANDOFF_SKIP';

/**
 * Variables that agent CLIs set in the shell commands they run (SPEC change 10).
 * When present, a `git push` came from an agent: it should write the handoff
 * itself rather than us starting a second, headless agent.
 */
const AGENT_ENV_VARS = [
  'CLAUDECODE',
  'CODEX_THREAD_ID',
  'CODEX_SESSION_ID',
  'GEMINI_SESSION_ID',
  'GEMINI_CLI',
  'COPILOT_HOOK_DEPTH',
  'CURSOR_AGENT',
  'CURSOR_VERSION',
] as const;

export function isSkipped(env: NodeJS.ProcessEnv): boolean {
  return env[SKIP_ENV] === '1' || env[NESTED_ENV] === '1';
}

/** Name of the variable showing we run inside an agent, or null. */
export function agentEnvMarker(env: NodeJS.ProcessEnv): string | null {
  return AGENT_ENV_VARS.find((name) => env[name] !== undefined && env[name] !== '') ?? null;
}

/**
 * Exit code a hook handler returns to deliberately stop git (stale push in an agent,
 * or a merge conflict with markers written). hooks/run.sh turns it into exit 1 and
 * turns every other non-zero code (crashes) into success, so only a decision we
 * made on purpose can block git.
 */
export const HOOK_BLOCK_EXIT = 3;
