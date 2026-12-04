// Stub agent CLI for the benchmark tests, answering like `claude -p --output-format json`.
// With a teammate's handoff in the repo it answers every question with that file's
// text; without one it answers "I don't know". `--version` prints a version.
import fs from 'node:fs';
import path from 'node:path';

if (process.argv.includes('--version')) {
  process.stdout.write('9.9.9 (Stub Agent)\n');
  process.exit(0);
}
// STUB_RECORD: append where the agent ran and what was next to it, for isolation tests.
if (process.env.STUB_RECORD) {
  const siblings = fs.readdirSync(path.dirname(process.cwd())).sort();
  fs.appendFileSync(process.env.STUB_RECORD, `${JSON.stringify({ cwd: process.cwd(), siblings })}\n`);
}
const prompt = process.argv[process.argv.indexOf('-p') + 1] ?? '';
const count = Number(/through "A(\d+):/.exec(prompt)?.[1] ?? '0');
const dir = path.join(process.cwd(), '.teamhandoff');
const notes = fs.existsSync(dir)
  ? fs
      .readdirSync(dir)
      .map((name) => fs.readFileSync(path.join(dir, name), 'utf8'))
      .join(' ')
      .replace(/\s+/g, ' ')
  : '';
const lines = Array.from({ length: count }, (_, i) => `A${String(i + 1)}: ${notes || "I don't know"}`);
process.stdout.write(
  JSON.stringify({
    type: 'result',
    result: `${lines.join('\n')}\nSee ${process.cwd()}/README.md`,
    total_cost_usd: 0.01,
    usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 1000, cache_creation_input_tokens: 10 },
    modelUsage: { 'stub-model': {} },
  }),
);
