/**
 * Entry point for agent hook events: parse stdin, detect the calling agent, run the
 * neutral handler, render the agent's exact output. Fails open: any error renders
 * the agent's no-op output with exit 0.
 */
import { detectAgent } from '../agents/detect.js';
import { geminiSessionPrefix } from '../agents/gemini.js';
import { adapterFor } from '../agents/registry.js';
import {
  AGENT_NAMES,
  type AgentName,
  type HookDecision,
  type HookEvent,
  type ParsedEvent,
} from '../agents/types.js';
import type { CommandContext } from '../commands/types.js';
import {
  handlePreTool,
  handleSessionStart,
  handleStop,
  type AgentHookContext,
} from './agent-events.js';

export async function dispatchAgentEvent(
  ctx: CommandContext,
  event: HookEvent,
  claimed: string,
  extra: Partial<AgentHookContext> = {},
): Promise<number> {
  const payload = parsePayload(await ctx.readStdin().catch(() => ''));
  const name = detectAgent(isAgentName(claimed) ? claimed : 'claude', payload);
  const adapter = adapterFor(name);
  // Gemini doesn't read AGENTS.md by default, so it gets the block at session start.
  const agentExtra =
    name === 'gemini' && event === 'session-start'
      ? { sessionPrefix: geminiSessionPrefix(), ...extra }
      : extra;
  const decision = decide(ctx, event, () => adapter.parse(event, payload), agentExtra);
  const output = adapter.render(event, decision);
  ctx.stdout(output.stdout);
  return output.exitCode;
}

/** Run the neutral handler for `event`; any error becomes "no opinion" (fail open). */
function decide(
  ctx: CommandContext,
  event: HookEvent,
  parse: () => ParsedEvent,
  extra: Partial<AgentHookContext>,
): HookDecision {
  try {
    const parsed = parse();
    const hookCtx: AgentHookContext = { cwd: ctx.cwd, env: ctx.env, now: ctx.now, ...extra };
    if (event === 'session-start') return handleSessionStart(hookCtx, parsed);
    if (event === 'pre-tool') return handlePreTool(hookCtx, parsed);
    return handleStop(hookCtx, parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    ctx.stderr(`teamhandoff: ${event} hook skipped: ${message}\n`);
    return { kind: 'none' };
  }
}

function parsePayload(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function isAgentName(value: string): value is AgentName {
  return (AGENT_NAMES as readonly string[]).includes(value);
}
