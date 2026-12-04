/** `teamhandoff write`: update your handoff from your recent commits, like pre-push does. */
import { HEADLESS_AGENTS, type HeadlessAgent } from '../agents/headless.js';
import { checkHead } from '../core/staleness.js';
import { openWorkspace } from '../core/workspace.js';
import { describeWrite, writeHandoff } from '../hooks/auto-write.js';
import { parse } from './args.js';
import { printJson, UsageError, type Command } from './types.js';

export const writeCommand: Command = {
  name: 'write',
  summary: 'Update your handoff from recent commits using your agent CLI',
  help: `Usage: teamhandoff write [--agent claude|codex|gemini|none] [--no-commit] [--json]

Describes your commits that your handoff doesn't cover yet: asks the first
installed agent CLI (teamhandoff.writeAgents, default claude,codex,gemini),
headless and without tools, then lints the answer and commits the file.
Without an agent, or if it fails, writes a short automatic update instead.

Options:
  --agent NAME   Use this agent, or "none" for the automatic update only
  --no-commit    Write the file but don't commit it
  --json         Print the result as JSON

Examples:
  teamhandoff write
  teamhandoff write --agent none --no-commit
`,
  async run(args, ctx) {
    const { values } = parse(args, {
      agent: { type: 'string' },
      'no-commit': { type: 'boolean' },
      json: { type: 'boolean' },
    });
    const agent = parseAgent(values.agent);
    const workspace = openWorkspace(ctx.cwd);
    const { uncovered } = checkHead(
      workspace.repo.root,
      workspace.handoffRel,
      workspace.user.email,
    );
    if (uncovered.length === 0) {
      if (values.json) printJson(ctx, { ok: true, upToDate: true });
      else ctx.stdout('Your handoff already covers your commits. Nothing to write.\n');
      return 0;
    }
    const result = await writeHandoff(workspace, {
      cwd: ctx.cwd,
      env: ctx.env,
      now: ctx.now,
      uncovered,
      agent,
      commit: !values['no-commit'],
    });
    if (values.json) printJson(ctx, result);
    else if (!result.ok) ctx.stderr(`teamhandoff: ${result.reason}\n`);
    else {
      const lines = describeWrite(workspace, result).filter((line) => !line.includes('Push again'));
      if (result.commitSha) lines.push(`committed as ${result.commitSha}`);
      ctx.stdout(`${lines.map((line) => `teamhandoff: ${line}`).join('\n')}\n`);
    }
    return result.ok ? 0 : 1;
  },
};

function parseAgent(value: string | undefined): HeadlessAgent | 'none' | undefined {
  if (value === undefined || value === 'none') return value;
  if ((HEADLESS_AGENTS as readonly string[]).includes(value)) return value as HeadlessAgent;
  throw new UsageError(`--agent must be one of ${HEADLESS_AGENTS.join(', ')} or none`);
}
