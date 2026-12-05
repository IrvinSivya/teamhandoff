/**
 * Builds docs/public/demo.svg, the looping terminal demo at the top of the README.
 *
 * Every line below is real output, captured on 2026-12-04 from a fresh two-person
 * repo using the published package (npx teamhandoff@0.1.0, init --agents claude):
 * Sam's `git pull` after Alex pushed, then a headless Claude Code session
 * (claude-haiku-5-5, no tools) in Sam's clone. The only lines left out are git's
 * "From <path>" lines, which showed a temp folder. The real call also passed
 * --tools "" and a one-line system prompt telling the model it had no tools.
 *
 * It is an animated SVG rather than a GIF: GitHub plays it the same way, the text
 * stays sharp at any size, and the file is a few kilobytes.
 *
 * Usage: npm run docs:demo
 */
import fs from 'node:fs';
import path from 'node:path';

const PULL_COMMAND = 'git pull';
const GIT_OUTPUT = [
  'Updating 074a23f..09c8877',
  'Fast-forward',
  ' .teamhandoff/alex-kim.md | 4 +++-',
  ' src/db/schema.ts         | 1 +',
  ' 2 files changed, 4 insertions(+), 1 deletion(-)',
];
const TEAMHANDOFF_OUTPUT = [
  'alex-kim (09c8877):',
  '  swapped prisma for drizzle, prisma kept breaking on the edge runtime.',
  '  can you do the settings page next? form is half done in src/components/SettingsForm.tsx.',
  "  don't rename the columns in src/db/schema.ts, the mobile app reads them",
  'Your agent gets the details next session. Full notes: .teamhandoff/',
];
const CLAUDE_COMMAND = 'claude -p "What did Alex ask me to do next, and what must I not touch?"';
const CLAUDE_ANSWER =
  'Alex asked you to build the settings page next, finishing the half-done form in ' +
  '`src/components/SettingsForm.tsx`. You must not rename the columns in ' +
  '`src/db/schema.ts`, because the mobile app reads them.';

const WIDTH = 960;
const LINE = 22;
const TOP = 74; // first text baseline, below the title bar
const LEFT = 24;
const CHAR = 9.05; // approximate advance of a 15px monospace character
const LOOP = 17; // seconds per loop
const FADE_OUT = 0.965; // fraction of the loop where everything fades away

const COLORS = {
  bg: '#0f172a',
  bar: '#1e293b',
  prompt: '#64748b',
  command: '#f8fafc',
  git: '#94a3b8',
  teamhandoff: '#93c5fd',
  answer: '#e2e8f0',
  caption: '#cbd5e1',
};

/** Wrap text at word boundaries to at most `max` characters per line. */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(' ')) {
    if (current && current.length + 1 + word.length > max) {
      lines.push(current);
      current = word;
    } else current = current ? `${current} ${word}` : word;
  }
  if (current) lines.push(current);
  return lines;
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const pct = (seconds: number) => `${((seconds / LOOP) * 100).toFixed(2)}%`;

type Item =
  | { kind: 'line'; text: string; color: string; at: number }
  | { kind: 'typed'; text: string; at: number; duration: number }
  | { kind: 'caption'; text: string; from: number; to: number };

/** The script: what appears, and when (seconds from the start of the loop). */
function timeline(): Item[] {
  const items: Item[] = [{ kind: 'caption', text: "Sam pulls Alex's work", from: 0, to: 7.2 }];
  let t = 0.6;
  items.push({ kind: 'typed', text: PULL_COMMAND, at: t, duration: 0.7 });
  t += 1.2;
  for (const text of GIT_OUTPUT) items.push({ kind: 'line', text, color: COLORS.git, at: t });
  t += 0.7;
  for (const text of TEAMHANDOFF_OUTPUT) {
    items.push({ kind: 'line', text, color: COLORS.teamhandoff, at: t });
    t += 0.35;
  }
  t = 7.2;
  items.push({
    kind: 'caption',
    text: 'Sam asks Claude Code. It already knows.',
    from: t,
    to: LOOP,
  });
  items.push({ kind: 'typed', text: CLAUDE_COMMAND, at: t + 0.3, duration: 2.0 });
  t += 3.4;
  for (const text of wrap(CLAUDE_ANSWER, 96))
    items.push({ kind: 'line', text, color: COLORS.answer, at: t });
  return items;
}

/** Keyframes that keep an element hidden until `at`, then shown until the loop fades. */
function showFrom(name: string, at: number): string {
  return `@keyframes ${name}{0%,${pct(at)}{opacity:0}${pct(at + 0.15)},${(FADE_OUT * 100).toFixed(2)}%{opacity:1}100%{opacity:0}}`;
}

export function buildDemo(): string {
  const css: string[] = [];
  const body: string[] = [];
  let row = 0;
  let n = 0;
  const y = () => TOP + row * LINE;
  for (const item of timeline()) {
    const id = `a${String(n++)}`;
    if (item.kind === 'caption') {
      css.push(
        `@keyframes ${id}{0%,${pct(item.from)}{opacity:0}${pct(item.from + 0.2)},${pct(item.to - 0.2)}{opacity:1}${pct(item.to)},100%{opacity:0}}`,
        `#${id}{animation:${id} ${String(LOOP)}s linear infinite}`,
      );
      body.push(
        `<text id="${id}" x="${String(WIDTH / 2)}" y="25" text-anchor="middle" class="ui" fill="${COLORS.caption}">${escape(item.text)}</text>`,
      );
      continue;
    }
    if (item.kind === 'typed') {
      if (row > 0) row++; // blank line before each command
      const width = Math.ceil((item.text.length + 2) * CHAR) + 12;
      const cover = `${id}c`;
      // The line appears, then a cover the color of the background slides right one
      // character at a time, which reads as typing.
      css.push(
        showFrom(id, item.at - 0.15),
        `#${id}{animation:${id} ${String(LOOP)}s linear infinite}`,
        `@keyframes ${cover}{0%,${pct(item.at)}{transform:translateX(${String(2 * CHAR)}px);animation-timing-function:steps(${String(item.text.length)},end)}${pct(item.at + item.duration)},100%{transform:translateX(${String(width)}px)}}`,
        `#${cover}{animation:${cover} ${String(LOOP)}s linear infinite}`,
      );
      body.push(
        `<g id="${id}"><text x="${String(LEFT)}" y="${String(y())}" class="mono"><tspan fill="${COLORS.prompt}">$ </tspan><tspan fill="${COLORS.command}">${escape(item.text)}</tspan></text>` +
          `<rect id="${cover}" x="${String(LEFT)}" y="${String(y() - 16)}" width="${String(width)}" height="${String(LINE)}" fill="${COLORS.bg}"/></g>`,
      );
      row++;
      continue;
    }
    css.push(showFrom(id, item.at), `#${id}{animation:${id} ${String(LOOP)}s linear infinite}`);
    body.push(
      `<text id="${id}" x="${String(LEFT)}" y="${String(y())}" class="mono" fill="${item.color}" xml:space="preserve">${escape(item.text)}</text>`,
    );
    row++;
  }
  const height = TOP + row * LINE + 12;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH)}" height="${String(height)}" viewBox="0 0 ${String(WIDTH)} ${String(height)}" role="img" aria-label="Sam runs git pull and sees Alex's handoff message; then Claude Code answers what Alex asked Sam to do next and which file not to touch.">`,
    `<!-- Generated by scripts/demo.ts from real output (teamhandoff 0.1.0, 2026-12-04). Do not edit by hand. -->`,
    `<style>.mono{font:15px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}.ui{font:600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}${css.join('')}</style>`,
    `<rect width="${String(WIDTH)}" height="${String(height)}" rx="10" fill="${COLORS.bg}"/>`,
    `<path d="M0 10a10 10 0 0 1 10-10h${String(WIDTH - 20)}a10 10 0 0 1 10 10v28h-${String(WIDTH)}z" fill="${COLORS.bar}"/>`,
    `<circle cx="20" cy="19" r="6" fill="#f87171"/><circle cx="40" cy="19" r="6" fill="#fbbf24"/><circle cx="60" cy="19" r="6" fill="#4ade80"/>`,
    ...body,
    '</svg>',
    '',
  ].join('\n');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  const out = path.resolve(import.meta.dirname, '../docs/public/demo.svg');
  fs.writeFileSync(out, buildDemo());
  console.log(`wrote ${path.relative(process.cwd(), out)}`);
}
