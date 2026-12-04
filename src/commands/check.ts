/** `teamhandoff check --staleness`: exit 0 when your handoff covers your commits, 3 when stale. */
import { checkHead } from '../core/staleness.js';
import { openWorkspace } from '../core/workspace.js';
import { parse } from './args.js';
import { printJson, UsageError, type Command } from './types.js';

export const STALE_EXIT_CODE = 3;

export const checkCommand: Command = {
  name: 'check',
  summary: 'Check whether your handoff covers your unpushed commits (exit 3 if stale)',
  help: `Usage: teamhandoff check --staleness [--json]

Stale means one of your unpushed commits changes code and is newer than the last
commit to your handoff file. Exit codes: 0 fresh, 3 stale.

Examples:
  teamhandoff check --staleness
`,
  run(args, ctx) {
    const { values } = parse(args, { staleness: { type: 'boolean' }, json: { type: 'boolean' } });
    if (!values.staleness) throw new UsageError('Pass --staleness (the only check so far).');
    const workspace = openWorkspace(ctx.cwd);
    const result = checkHead(workspace.repo.root, workspace.handoffRel, workspace.user.email);
    if (values.json) printJson(ctx, result);
    else ctx.stdout(result.stale ? `stale: ${result.uncovered.join(' ')}\n` : 'fresh\n');
    return Promise.resolve(result.stale ? STALE_EXIT_CODE : 0);
  },
};
