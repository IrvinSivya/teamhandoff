/** `teamhandoff lint`: deterministic checks on a handoff file; `--fix` does History rollup. */
import fs from 'node:fs';
import path from 'node:path';
import { localDate } from '../core/edit.js';
import { fixHandoff, formatIssue, hasBlockingIssues, lintHandoff } from '../core/lint.js';
import { openWorkspace } from '../core/workspace.js';
import { parse } from './args.js';
import { printJson, UsageError, type Command } from './types.js';

export const lintCommand: Command = {
  name: 'lint',
  summary: 'Check a handoff file (section order, caps, formats); --fix rolls up History',
  help: `Usage: teamhandoff lint [file] [--fix] [--json]

Checks your handoff file (default: .teamhandoff/<you>.md). Exits 1 on errors and
on signals such as ROLLUP_NEEDED; warnings (like a possible secret) don't fail.
--fix rolls up History in code (no LLM) and re-checks.

Examples:
  teamhandoff lint
  teamhandoff lint --fix
  teamhandoff lint .teamhandoff/alex.md --json
`,
  run(args, ctx) {
    const { values, positionals } = parse(
      args,
      { fix: { type: 'boolean' }, json: { type: 'boolean' } },
      true,
    );
    if (positionals.length > 1) throw new UsageError('lint takes at most one file');
    const file = positionals[0]
      ? path.resolve(ctx.cwd, positionals[0])
      : openWorkspace(ctx.cwd).handoffFile;
    if (!fs.existsSync(file)) {
      throw new UsageError(`No handoff file at ${file}. Run \`teamhandoff init\` first.`);
    }
    const today = localDate(ctx.now);
    let text = fs.readFileSync(file, 'utf8');
    if (values.fix) {
      const fixed = fixHandoff(text, { today });
      if (fixed !== text) {
        fs.writeFileSync(file, fixed);
        text = fixed;
        if (!values.json) ctx.stdout(`fixed: rolled up History in ${path.basename(file)}\n`);
      }
    }
    const issues = lintHandoff(text, { today });
    const failed = hasBlockingIssues(issues);
    if (values.json) {
      printJson(ctx, { file, ok: !failed, issues });
    } else {
      for (const issue of issues) ctx.stdout(`${formatIssue(issue)}\n`);
      if (issues.length === 0) ctx.stdout('ok\n');
    }
    return Promise.resolve(failed ? 1 : 0);
  },
};
