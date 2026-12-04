/** `teamhandoff init`: set up this clone (SPEC section 11). */
import { agentInstallStep, agentPreflight, parseAgentList } from '../install/agents.js';
import { runInit } from '../install/init.js';
import { parse } from './args.js';
import { printJson, type Command } from './types.js';

export const initCommand: Command = {
  name: 'init',
  summary: 'Set up teamhandoff in this clone (safe to re-run)',
  help: `Usage: teamhandoff init [--user NAME] [--agents claude,codex,...] [--json]

Creates .teamhandoff/<you>.md, adds a short block to AGENTS.md, makes CLAUDE.md
import AGENTS.md, and installs local git hooks and agent hooks. Re-running it
changes nothing. Run it once per clone: hooks don't travel with git clone.

Options:
  --user NAME        Use NAME for your handoff file (default: your git user.name)
  --agents LIST      Agents to configure: claude,codex,gemini,cursor,copilot or none
                     (default: the ones found on this machine)
  --legacy-hooks     Install hook files instead of git config hooks (for testing)

Examples:
  npx teamhandoff init
  npx teamhandoff init --user alex --agents claude
`,
  run(args, ctx) {
    const { values } = parse(args, {
      user: { type: 'string' },
      agents: { type: 'string' },
      'legacy-hooks': { type: 'boolean' },
      json: { type: 'boolean' },
    });
    const agentOptions = {
      agents: values.agents === undefined ? null : parseAgentList(values.agents),
      env: ctx.env,
    };
    const result = runInit({
      cwd: ctx.cwd,
      now: ctx.now,
      user: values.user,
      forceLegacyHooks: values['legacy-hooks'],
      preflight: [agentPreflight(agentOptions)],
      extraSteps: [agentInstallStep(agentOptions)],
    });
    if (values.json) printJson(ctx, result);
    else ctx.stdout(`${result.notes.map((note) => `teamhandoff: ${note}`).join('\n')}\n`);
    return Promise.resolve(0);
  },
};
