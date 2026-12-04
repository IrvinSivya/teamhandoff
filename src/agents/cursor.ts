/**
 * Cursor adapter, Agents Window (SPEC 8.6; details in docs/research/cheap-and-effective.md §5).
 *
 * - sessionStart -> `{"additional_context"}`. Best effort: Cursor often doesn't
 *   pass it to the model, and cloud agents never fire sessionStart.
 * - beforeShellExecution -> `{"permission":"deny","user_message","agent_message"}`.
 *   Missing or malformed output blocks the command, so "no opinion" is an explicit
 *   `{"permission":"allow"}`. The matcher is tested against the command text, so
 *   node only starts for commands that mention git.
 * - stop -> `{"followup_message"}` (sent as the next user message); `loop_count`
 *   above 0 means we are already in a follow-up, which is the loop guard. No
 *   nudge after a cancelled or failed run. Cursor has no plain message at stop,
 *   so `teamhandoff.stopNudge=message` shows nothing here.
 * - Hooks go in `~/.cursor/hooks.json` (`"version": 1`).
 */
import path from 'node:path';
import {
  str,
  type AgentAdapter,
  type HookDecision,
  type HookEvent,
  type ParsedEvent,
  type RenderedOutput,
} from './types.js';
import { userLevelInstall } from './user-level.js';

const HOOK_TIMEOUT_SECONDS = 15;

export function cursorHookGroups(command: (event: HookEvent) => string): Record<string, unknown[]> {
  const handler = (event: HookEvent, extra: Record<string, unknown> = {}) => ({
    command: command(event),
    timeout: HOOK_TIMEOUT_SECONDS,
    ...extra,
  });
  return {
    sessionStart: [handler('session-start')],
    beforeShellExecution: [handler('pre-tool', { matcher: 'git' })],
    stop: [handler('stop')],
  };
}

export function parseCursor(event: HookEvent, payload: Record<string, unknown>): ParsedEvent {
  const roots = payload.workspace_roots;
  const firstRoot = Array.isArray(roots) && typeof roots[0] === 'string' ? roots[0] : null;
  const loopCount = typeof payload.loop_count === 'number' ? payload.loop_count : 0;
  // Cursor sends a stop follow-up as a new user message, which would restart an
  // agent the user just cancelled. Only nudge after a run that completed.
  const status = str(payload, 'status');
  const interrupted = event === 'stop' && status !== null && status !== 'completed';
  return {
    event,
    sessionId: str(payload, 'conversation_id') ?? str(payload, 'session_id'),
    cwd: str(payload, 'cwd') ?? firstRoot,
    source: null,
    // Only our own beforeShellExecution hook gates pushes. When Cursor runs a hook
    // from Claude's settings (as preToolUse), its output schema there is unverified
    // and malformed output blocks, so that call always answers "allow".
    command: payload.hook_event_name === 'beforeShellExecution' ? str(payload, 'command') : null,
    stopHookActive: loopCount > 0 || payload.stop_hook_active === true || interrupted,
  };
}

export function renderCursor(event: HookEvent, decision: HookDecision): RenderedOutput {
  const json = (value: unknown): RenderedOutput => ({
    stdout: `${JSON.stringify(value)}\n`,
    exitCode: 0,
  });
  switch (decision.kind) {
    case 'context':
      return json({ additional_context: decision.text });
    case 'deny':
      return json({
        permission: 'deny',
        user_message: decision.reason,
        agent_message: decision.reason,
      });
    case 'block-stop':
      return json({ followup_message: decision.reason });
    case 'notify':
    case 'none':
      return event === 'pre-tool' ? json({ permission: 'allow' }) : { stdout: '', exitCode: 0 };
  }
}

export const cursorAdapter: AgentAdapter = {
  name: 'cursor',
  executables: ['cursor', 'cursor-agent'],
  parse: parseCursor,
  render: renderCursor,
  ...userLevelInstall({
    name: 'cursor',
    label: 'Cursor',
    file: (ctx) => path.join(ctx.home, '.cursor', 'hooks.json'),
    groups: cursorHookGroups,
    options: { defaults: { version: 1 } },
    installNotes: [
      'Cursor: the push check is reliable; teammate notes at session start are best effort (Cursor often drops them)',
    ],
  }),
};
