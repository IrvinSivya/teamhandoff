/**
 * GitHub Copilot CLI adapter (SPEC 8.6; details in docs/research/cheap-and-effective.md §6).
 *
 * - sessionStart -> top-level `{"additionalContext"}`.
 * - preToolUse on `bash|powershell` -> top-level
 *   `{"permissionDecision":"deny","permissionDecisionReason"}`. Any non-zero exit
 *   also denies here, so the launcher always exits 0.
 * - agentStop -> `{"decision":"block","reason"}`; respect `stop_hook_active`
 *   (Copilot gives up after 8 blocks in a row). There is no plain message at stop,
 *   so `teamhandoff.stopNudge=message` shows nothing here.
 * - `toolArgs` may arrive as an object or as a JSON string.
 * - Hooks go in their own file, `~/.copilot/hooks/teamhandoff.json`, with both
 *   `bash` and `powershell` commands (the same shell-form command works in both).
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

export function copilotHookGroups(
  command: (event: HookEvent) => string,
): Record<string, unknown[]> {
  const handler = (event: HookEvent, extra: Record<string, unknown> = {}) => ({
    type: 'command',
    ...extra,
    bash: command(event),
    powershell: command(event),
    timeoutSec: HOOK_TIMEOUT_SECONDS,
  });
  return {
    sessionStart: [handler('session-start')],
    preToolUse: [handler('pre-tool', { matcher: 'bash|powershell' })],
    agentStop: [handler('stop')],
  };
}

/** The shell command from `toolArgs`, which may be an object or a JSON string. */
function toolCommand(toolArgs: unknown): string | null {
  let args = toolArgs;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args);
    } catch {
      return null;
    }
  }
  if (typeof args !== 'object' || args === null) return null;
  const command = (args as Record<string, unknown>).command;
  return typeof command === 'string' ? command : null;
}

export function parseCopilot(event: HookEvent, payload: Record<string, unknown>): ParsedEvent {
  return {
    event,
    sessionId: str(payload, 'sessionId') ?? str(payload, 'session_id'),
    cwd: str(payload, 'cwd'),
    source: str(payload, 'source'),
    command: toolCommand(payload.toolArgs),
    stopHookActive: payload.stop_hook_active === true || payload.stopHookActive === true,
  };
}

export function renderCopilot(event: HookEvent, decision: HookDecision): RenderedOutput {
  const json = (value: unknown): RenderedOutput => ({
    stdout: `${JSON.stringify(value)}\n`,
    exitCode: 0,
  });
  switch (decision.kind) {
    case 'context':
      return json({ additionalContext: decision.text });
    case 'deny':
      return json({ permissionDecision: 'deny', permissionDecisionReason: decision.reason });
    case 'block-stop':
      return json({ decision: 'block', reason: decision.reason });
    case 'notify':
    case 'none':
      return { stdout: '', exitCode: 0 };
  }
}

export const copilotAdapter: AgentAdapter = {
  name: 'copilot',
  executables: ['copilot'],
  parse: parseCopilot,
  render: renderCopilot,
  ...userLevelInstall({
    name: 'copilot',
    label: 'Copilot CLI',
    file: (ctx) => path.join(ctx.home, '.copilot', 'hooks', 'teamhandoff.json'),
    groups: copilotHookGroups,
    options: { defaults: { version: 1 } },
  }),
};
