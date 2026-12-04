/** `teamhandoff uninstall`: undo init for this clone. */
import { agentUninstallStep } from '../install/agents.js';
import { runUninstall } from '../install/uninstall.js';
import { parse } from './args.js';
import { type Command } from './types.js';

export const uninstallCommand: Command = {
  name: 'uninstall',
  summary: 'Remove teamhandoff from this clone (keeps .teamhandoff/ unless --purge)',
  help: `Usage: teamhandoff uninstall [--keep-files] [--purge]

Removes the AGENTS.md block and the CLAUDE.md line (only if init added them),
git hooks, the merge driver, agent hooks, local config and state.

Options:
  --keep-files   Leave AGENTS.md and CLAUDE.md untouched (shared, committed files)
  --purge        Also delete your own .teamhandoff/<you>.md (never teammates' files)

Examples:
  teamhandoff uninstall
  teamhandoff uninstall --keep-files
`,
  run(args, ctx) {
    const { values } = parse(args, {
      'keep-files': { type: 'boolean' },
      purge: { type: 'boolean' },
    });
    const notes = runUninstall({
      cwd: ctx.cwd,
      keepFiles: values['keep-files'],
      purge: values.purge,
      extraSteps: [agentUninstallStep(ctx.env)],
    });
    ctx.stdout(`${notes.map((note) => `teamhandoff: ${note}`).join('\n')}\n`);
    return Promise.resolve(0);
  },
};
