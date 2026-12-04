/** `teamhandoff init`: set up this clone (SPEC section 11). */
import { agentInstallStep, agentPreflight, parseAgentList } from '../install/agents.js';
import { runInit } from '../install/init.js';
import { strictInstallStep, strictPreflight } from '../install/strict.js';
import { parse } from './args.js';
import { printJson, UsageError, type Command } from './types.js';

export const initCommand: Command = {
  name: 'init',
  summary: 'Set up teamhandoff in this clone (safe to re-run)',
  help: `Usage: teamhandoff init [--user NAME] [--agents claude,codex,...] [--strict --github LOGIN] [--json]

Creates .teamhandoff/<you>.md, adds a short block to AGENTS.md, makes CLAUDE.md
import AGENTS.md, and installs local git hooks and agent hooks. Re-running it
changes nothing. Run it once per clone: hooks don't travel with git clone.

Options:
  --user NAME        Use NAME for your handoff file (default: your git user.name)
  --agents LIST      Agents to configure: claude,codex,gemini,cursor,copilot or none
                     (default: the ones found on this machine)
  --strict           Add a GitHub Action that fails when a handoff file changes in
                     a commit not signed by its owner's GitHub account
  --github LOGIN     Your GitHub login, for --strict (saved in git config)
  --legacy-hooks     Install hook files instead of git config hooks (for testing)

Examples:
  npx teamhandoff init
  npx teamhandoff init --user alex --agents claude
  npx teamhandoff init --strict --github alex-dev
`,
  run(args, ctx) {
    const { values } = parse(args, {
      user: { type: 'string' },
      agents: { type: 'string' },
      strict: { type: 'boolean' },
      github: { type: 'string' },
      'legacy-hooks': { type: 'boolean' },
      json: { type: 'boolean' },
    });
    const agentOptions = {
      agents: values.agents === undefined ? null : parseAgentList(values.agents),
      env: ctx.env,
    };
    if (values.github !== undefined && !values.strict) {
      throw new UsageError('--github goes with --strict');
    }
    const strictOptions = { github: values.github };
    const result = runInit({
      cwd: ctx.cwd,
      now: ctx.now,
      user: values.user,
      forceLegacyHooks: values['legacy-hooks'],
      preflight: [
        agentPreflight(agentOptions),
        ...(values.strict ? [strictPreflight(strictOptions)] : []),
      ],
      extraSteps: [
        agentInstallStep(agentOptions),
        ...(values.strict ? [strictInstallStep(strictOptions)] : []),
      ],
    });
    if (values.json) printJson(ctx, result);
    else ctx.stdout(`${result.notes.map((note) => `teamhandoff: ${note}`).join('\n')}\n`);
    return Promise.resolve(0);
  },
};
