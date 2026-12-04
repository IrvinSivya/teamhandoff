/** `teamhandoff status`: who has handoffs, when they last changed, tamper warnings, and your staleness. */
import { checkHead } from '../core/staleness.js';
import { tamperWarnings } from '../core/tamper.js';
import { readState } from '../core/state.js';
import { teammatesInWorkTree } from '../core/teammates.js';
import { tryGit } from '../core/git.js';
import { handoffRelPath } from '../core/paths.js';
import { openWorkspace } from '../core/workspace.js';
import { parse } from './args.js';
import { printJson, type Command } from './types.js';

export const statusCommand: Command = {
  name: 'status',
  summary: 'Show who has handoffs, when they changed, and whether yours is stale',
  help: `Usage: teamhandoff status [--json]

Examples:
  teamhandoff status
`,
  run(args, ctx) {
    const { values } = parse(args, { json: { type: 'boolean' } });
    const workspace = openWorkspace(ctx.cwd);
    const root = workspace.repo.root;
    const state = readState(workspace.repo.stateDir);
    const authors = teammatesInWorkTree(root, null);
    const rows = authors.map((author) => {
      const last = tryGit(['log', '-1', '--format=%h|%cr', '--', handoffRelPath(author)], {
        cwd: root,
      });
      const [sha, when] = last ? last.split('|') : [null, null];
      return {
        author,
        you: author === workspace.user.slug,
        sha: sha ?? null,
        updated: when ?? 'not committed',
        pendingForAgent: state.pending.includes(author),
        warnings: tamperWarnings(root, author, 'HEAD'),
      };
    });
    const staleness = checkHead(root, workspace.handoffRel, workspace.user.email);
    if (values.json) {
      printJson(ctx, {
        user: workspace.user.slug,
        handoffs: rows,
        stale: staleness.stale,
        installed: state.install !== null,
      });
      return Promise.resolve(0);
    }
    if (!state.install)
      ctx.stdout('teamhandoff is not set up in this clone. Run: npx teamhandoff init\n');
    for (const row of rows) {
      const flags = [row.you ? 'you' : '', row.pendingForAgent ? 'new for your agent' : '']
        .filter(Boolean)
        .join(', ');
      ctx.stdout(
        `${row.author.padEnd(20)} ${row.updated}${row.sha ? ` (${row.sha})` : ''}${flags ? `  [${flags}]` : ''}\n`,
      );
      for (const warning of row.warnings) ctx.stdout(`  ! ${warning}\n`);
    }
    if (rows.length === 0) ctx.stdout('No handoff files yet.\n');
    ctx.stdout(
      staleness.stale
        ? `Your handoff is stale: ${staleness.uncovered.length} commit(s) not described yet.\n`
        : 'Your handoff is up to date.\n',
    );
    return Promise.resolve(0);
  },
};
