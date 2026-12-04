/**
 * Work out which agent sent a hook payload (SPEC change 9).
 *
 * Cursor and Copilot also run hooks found in `.claude/settings*.json`, so a hook we
 * registered for Claude may be called by them with their own payload shape. We
 * trust the payload over the `--agent` flag, and answer in the caller's format.
 */
import type { AgentName } from './types.js';

export function detectAgent(claimed: AgentName, payload: Record<string, unknown>): AgentName {
  if ('conversation_id' in payload || 'cursor_version' in payload) return 'cursor';
  if ('toolName' in payload || 'toolArgs' in payload || 'sessionId' in payload) return 'copilot';
  const eventName = payload.hook_event_name;
  if (eventName === 'BeforeTool' || eventName === 'AfterAgent') return 'gemini';
  if (claimed === 'gemini' && typeof eventName === 'string') return 'gemini';
  if ('turn_id' in payload && claimed !== 'claude') return 'codex';
  return claimed;
}
