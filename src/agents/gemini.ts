/**
 * Gemini CLI adapter (SPEC 8.6; details in docs/research/cheap-and-effective.md §4).
 *
 * - SessionStart -> `hookSpecificOutput.additionalContext`. Gemini doesn't read
 *   AGENTS.md by default, so the AGENTS.md block's text goes in front of it (the
 *   dispatcher adds it; see geminiSessionPrefix).
 * - BeforeTool on `run_shell_command` -> top-level `{"decision":"deny","reason"}`.
 * - AfterAgent is the stop event: `{"decision":"deny","reason"}` re-prompts the
 *   agent, so `stop_hook_active` must be respected (Gemini's only cap is 100 turns).
 * - Hooks go in `~/.gemini/settings.json`: Gemini has no git-ignored project file.
 *   Gemini skips user hooks in folders it doesn't trust.
 * - Timeouts are milliseconds. Exit codes above 2 count as deny, so we only use 0.
 */
import path from 'node:path';
import { AGENTS_BLOCK, BLOCK_END, BLOCK_START } from '../install/blocks.js';
import { parseClaudeLike } from './claude.js';
import type { AgentAdapter, HookDecision, HookEvent, RenderedOutput } from './types.js';
import { userLevelInstall } from './user-level.js';

const HOOK_TIMEOUT_MS = 15_000;

export function geminiHookGroups(command: (event: HookEvent) => string): Record<string, unknown[]> {
  const handler = (event: HookEvent) => ({
    type: 'command',
    name: `teamhandoff-${event}`,
    command: command(event),
    timeout: HOOK_TIMEOUT_MS,
  });
  return {
    SessionStart: [{ hooks: [handler('session-start')] }],
    BeforeTool: [{ matcher: '^run_shell_command$', hooks: [handler('pre-tool')] }],
    AfterAgent: [{ hooks: [handler('stop')] }],
  };
}

export function renderGemini(event: HookEvent, decision: HookDecision): RenderedOutput {
  const json = (value: unknown): RenderedOutput => ({
    stdout: `${JSON.stringify(value)}\n`,
    exitCode: 0,
  });
  switch (decision.kind) {
    case 'context':
      return json({
        hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: decision.text },
      });
    case 'deny':
    case 'block-stop':
      return json({ decision: 'deny', reason: 'reason' in decision ? decision.reason : '' });
    case 'notify':
      return json({ systemMessage: decision.text });
    case 'none':
      return { stdout: '', exitCode: 0 };
  }
}

/** The AGENTS.md block without its markers, for Gemini's session start. */
export function geminiSessionPrefix(): string {
  return AGENTS_BLOCK.replace(BLOCK_START, '').replace(BLOCK_END, '').trim();
}

export const geminiAdapter: AgentAdapter = {
  name: 'gemini',
  executables: ['gemini'],
  parse: parseClaudeLike,
  render: renderGemini,
  ...userLevelInstall({
    name: 'gemini',
    label: 'Gemini CLI',
    file: (ctx) => path.join(ctx.home, '.gemini', 'settings.json'),
    groups: geminiHookGroups,
    installNotes: [
      'Gemini CLI: hooks only run in folders Gemini trusts; trust this repo when Gemini asks',
    ],
  }),
};
