// Stub agent CLI for tests. Behaviour comes from STUB_MODE:
//   ok       print an updated handoff (wrapped in a code fence, like models do)
//   invalid  print prose instead of a file
//   sleep    hang past the timeout
//   hang     like sleep, but ignore SIGTERM and write our pid to $STUB_PID
//   fail     exit 1
// Every call appends its argv and TEAMHANDOFF_NESTED to $STUB_LOG.
import fs from 'node:fs';

const mode = process.env.STUB_MODE ?? 'ok';
if (process.env.STUB_LOG) {
  fs.appendFileSync(
    process.env.STUB_LOG,
    `${JSON.stringify({ argv: process.argv.slice(2), nested: process.env.TEAMHANDOFF_NESTED ?? null })}\n`,
  );
}
const input = fs.readFileSync(0, 'utf8');
if (mode === 'fail') process.exit(1);
if (mode === 'sleep') {
  setTimeout(() => {}, 60_000);
} else if (mode === 'hang') {
  process.on('SIGTERM', () => {});
  if (process.env.STUB_PID) fs.writeFileSync(process.env.STUB_PID, String(process.pid));
  setTimeout(() => {}, 600_000);
} else if (mode === 'invalid') {
  process.stdout.write("Sure! Here's a summary of your work.\n");
} else {
  const fence = /^(~{4,})$/m.exec(input)?.[1] ?? '~~~~';
  const start = input.indexOf(`${fence}\n`) + fence.length + 1;
  const current = input.slice(start, input.indexOf(`\n${fence}`, start));
  const history = /add exactly one line at the top: "- (\S+) (\S+) \|/.exec(input);
  const line = `- ${history?.[1] ?? '2026-01-01'} ${history?.[2] ?? '-'} | stub summary`;
  const updated = current
    .replace(/^[^\n]*\n/, 'stub wrote this\n')
    .replace('## History\n', `## History\n${line}\n`);
  process.stdout.write(`\`\`\`markdown\n${updated}\n\`\`\`\n`);
}
