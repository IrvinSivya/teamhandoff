/**
 * The "no opinion" output for each agent and event, used when teamhandoff can't or
 * shouldn't answer (no adapter yet, an internal error). hooks/launch.mjs carries
 * the same table in plain JavaScript; a test keeps the two in step.
 * - Cursor treats empty output on pre-tool as malformed and wants an explicit allow.
 * - Codex requires JSON on stop.
 * - Claude and Codex accept `{}` on stop and empty output elsewhere.
 */
import type { AgentName, HookEvent, RenderedOutput } from './types.js';

export function noopOutput(agent: AgentName, event: HookEvent): RenderedOutput {
  if (agent === 'cursor' && event === 'pre-tool') {
    return { stdout: '{"permission":"allow"}\n', exitCode: 0 };
  }
  if ((agent === 'codex' || agent === 'claude') && event === 'stop') {
    return { stdout: '{}\n', exitCode: 0 };
  }
  return { stdout: '', exitCode: 0 };
}
