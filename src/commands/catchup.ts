/** `teamhandoff catchup`: print teammates' new messages (same output as after a pull). */
import { tamperWarnings } from '../core/tamper.js';
import { collectNotes, folderWarnings, formatCatchup } from '../core/catchup.js';
import { readState, updateState } from '../core/state.js';
import { changedTeammates, commitExists, teammatesInWorkTree } from '../core/teammates.js';
import { fullHead, openWorkspace } from '../core/workspace.js';
import { parse } from './args.js';
import { type Command } from './types.js';

export const catchupCommand: Command = {
  name: 'catchup',
  summary: "Print teammates' new handoff messages",
  help: `Usage: teamhandoff catchup [--all]

Prints the casual message from each teammate whose handoff changed since you
last saw it. --all prints every teammate's current message.

Examples:
  teamhandoff catchup
  teamhandoff catchup --all
`,
  run(args, ctx) {
    const { values } = parse(args, { all: { type: 'boolean' } });
    const workspace = openWorkspace(ctx.cwd);
    const root = workspace.repo.root;
    const head = fullHead(root);
    if (!head) return Promise.resolve(0);
    const state = readState(workspace.repo.stateDir);
    const since =
      !values.all && state.terminalSeen && commitExists(root, state.terminalSeen)
        ? state.terminalSeen
        : null;
    const authors = since
      ? changedTeammates(root, since, head, workspace.user.slug)
      : teammatesInWorkTree(root, workspace.user.slug);
    const warn = (author: string) => tamperWarnings(root, author, head, since);
    for (const warning of folderWarnings(root, workspace.user.slug, head, since)) {
      ctx.stdout(`WARNING: ${warning}\n`);
    }
    const output = formatCatchup(collectNotes(root, authors, head, warn), Number.POSITIVE_INFINITY);
    ctx.stdout(output || 'No new teammate handoffs.\n');
    updateState(workspace.repo.stateDir, (s) => ({ ...s, terminalSeen: head }));
    return Promise.resolve(0);
  },
};
