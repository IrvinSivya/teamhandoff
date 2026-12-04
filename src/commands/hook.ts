/**
 * `teamhandoff hook <event> [args] [--agent NAME]`: internal entry point for git hooks
 * and agent hooks. Never fails a git operation because of a teamhandoff bug.
 */
import { dispatchAgentEvent } from '../hooks/agent-dispatch.js';
import { autoWriteOnPush } from '../hooks/auto-write.js';
import { failOpen, handleMergeDriver, handlePrePush, handlePull } from '../hooks/git-events.js';
import { type Command } from './types.js';

export const hookCommand: Command = {
  name: 'hook',
  summary: 'Internal: entry point for git and agent hooks',
  help: `Usage: teamhandoff hook <event> [args...] [--agent NAME]

Internal entry point; init wires it up. Git events: pre-push, post-merge,
post-rewrite, merge-driver. Agent events: session-start, pre-tool, stop.
`,
  async run(args, ctx) {
    const [event = '', ...rest] = args;
    switch (event) {
      case 'post-merge':
      case 'post-rewrite':
        return failOpen(ctx, event, () => handlePull(ctx, event, rest));
      case 'pre-push': {
        const stdin = await ctx.readStdin();
        return failOpen(ctx, event, () => handlePrePush(ctx, stdin, autoWriteOnPush));
      }
      case 'merge-driver':
        return handleMergeDriver(ctx, rest);
      case 'session-start':
      case 'pre-tool':
      case 'stop': {
        const agentIndex = rest.indexOf('--agent');
        const agent = agentIndex >= 0 ? (rest[agentIndex + 1] ?? 'claude') : 'claude';
        return dispatchAgentEvent(ctx, event, agent);
      }
      default:
        return 0; // unknown events are ignored so newer hook configs never break older runtimes
    }
  },
};
