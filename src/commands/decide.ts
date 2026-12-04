/** `teamhandoff decide`: append one line to "Decisions in force" (SPEC section 6). */
import fs from 'node:fs';
import { appendDecision, localDate } from '../core/edit.js';
import { openWorkspace, shortHead } from '../core/workspace.js';
import { parse } from './args.js';
import { printJson, UsageError, type Command } from './types.js';

export const decideCommand: Command = {
  name: 'decide',
  summary: 'Record a decision a teammate might otherwise undo',
  help: `Usage: teamhandoff decide "<decision>" --why "<reason>" [--json]

Appends "- YYYY-MM-DD | decision | reason | short-sha" to Decisions in force in
your handoff file, using today's date and HEAD. Record choices a teammate would
otherwise make differently or undo: libraries, data model, API contracts,
dropped features, new constraints, reversals.

Examples:
  teamhandoff decide "Drizzle instead of Prisma" --why "Prisma fails on edge runtime"
  teamhandoff decide "Don't rename columns in src/db/schema.ts" --why "mobile app reads them"
`,
  run(args, ctx) {
    const { values, positionals } = parse(
      args,
      { why: { type: 'string' }, json: { type: 'boolean' } },
      true,
    );
    const decision = positionals.join(' ').trim();
    if (!decision)
      throw new UsageError('Give the decision text, e.g. teamhandoff decide "Use X" --why "Y"');
    if (!values.why?.trim()) throw new UsageError('Add the reason with --why "<reason>"');
    const workspace = openWorkspace(ctx.cwd);
    if (!fs.existsSync(workspace.handoffFile)) {
      throw new UsageError(
        `No handoff file at ${workspace.handoffRel}. Run \`teamhandoff init\` first.`,
      );
    }
    const input = {
      date: localDate(ctx.now),
      decision,
      reason: values.why,
      sha: shortHead(workspace.repo.root),
    };
    const updated = appendDecision(fs.readFileSync(workspace.handoffFile, 'utf8'), input);
    fs.writeFileSync(workspace.handoffFile, updated);
    if (values.json) printJson(ctx, { file: workspace.handoffRel, ...input });
    else ctx.stdout(`recorded in ${workspace.handoffRel}\n`);
    return Promise.resolve(0);
  },
};
