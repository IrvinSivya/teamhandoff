/** `teamhandoff whoami`: print the name used for your handoff file. */
import { openWorkspace } from '../core/workspace.js';
import { parse } from './args.js';
import { printJson, type Command } from './types.js';

export const whoamiCommand: Command = {
  name: 'whoami',
  summary: 'Print the name of your handoff file',
  help: `Usage: teamhandoff whoami [--json]

Prints the slug that names your file in .teamhandoff/<name>.md. It comes from
git config teamhandoff.user, then your git user.name, then your email.

Examples:
  teamhandoff whoami
  git config teamhandoff.user alex   # pick a different name
`,
  run(args, ctx) {
    const { values } = parse(args, { json: { type: 'boolean' } });
    const workspace = openWorkspace(ctx.cwd);
    if (values.json) {
      printJson(ctx, {
        user: workspace.user.slug,
        source: workspace.user.source,
        file: workspace.handoffRel,
      });
    } else {
      ctx.stdout(`${workspace.user.slug}\n`);
    }
    return Promise.resolve(0);
  },
};
