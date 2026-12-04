/** All agent adapters, by name. */
import { claudeAdapter } from './claude.js';
import type { AgentAdapter, AgentName } from './types.js';

export const ADAPTERS: Partial<Record<AgentName, AgentAdapter>> = {
  claude: claudeAdapter,
};

export function adapterFor(name: AgentName): AgentAdapter | undefined {
  return ADAPTERS[name];
}
