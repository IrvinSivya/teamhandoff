/**
 * `teamhandoff context`: print the text an agent gets at session start, for agents
 * without hooks and for debugging. Read-only: it marks nothing as seen.
 */
import { UserError } from '../core/errors.js';
import { tryGit } from '../core/git.js';
import { readState } from '../core/state.js';
import { commitExists } from '../core/teammates.js';
import { fullHead, openWorkspace } from '../core/workspace.js';
import { sessionPayload } from '../hooks/agent-events.js';
import { parse } from './args.js';
import { printJson, type Command } from './types.js';

export const contextCommand: Command = {
  name: 'context',
  summary: 'Print what your agent gets at session start (for agents without hooks)',
  help: `Usage: teamhandoff context [--since <commit>] [--all] [--json]

Prints what changed in teammates' handoff files, in the same form an agent gets
at session start: wrapped and labeled as data. Teammates' notes are capped at
1,500 tokens, plus at most 5 short warnings. By default it starts from the
commit your agent last saw. It marks nothing as seen.

Options:
  --since COMMIT   Show changes since this commit
  --all            Show every teammate's whole file, as on a first session
  --json           Print {since, head, context} as JSON

Examples:
  teamhandoff context
  teamhandoff context --since HEAD~5
  teamhandoff context --all
`,
  run(args, ctx) {
    const { values } = parse(args, {
      since: { type: 'string' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
    });
    const workspace = openWorkspace(ctx.cwd);
    const root = workspace.repo.root;
    const head = fullHead(root);
    if (!head) {
      if (values.json) printJson(ctx, { since: null, head: null, context: '' });
      else ctx.stdout('No commits yet.\n');
      return Promise.resolve(0);
    }
    let since: string | null = null;
    if (values.since !== undefined) {
      // A leading dash would be read by git as an option.
      const sha = values.since.startsWith('-')
        ? null
        : tryGit(['rev-parse', '--verify', '--quiet', `${values.since}^{commit}`], { cwd: root });
      if (!sha) throw new UserError(`not a commit: ${values.since}`);
      since = sha;
    } else if (!values.all) {
      const seen = readState(workspace.repo.stateDir).agentSeen;
      since = seen && commitExists(root, seen) ? seen : null;
    }
    const text = sessionPayload(workspace, head, since);
    if (values.json) printJson(ctx, { since, head, context: text });
    else ctx.stdout(text ? `${text}\n` : 'No teammate handoff changes.\n');
    return Promise.resolve(0);
  },
};
