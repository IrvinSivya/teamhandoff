/**
 * Builds llms.txt and llms-full.txt (llmstxt.org format) from the docs pages,
 * at the repo root and in docs/public/ (copied to the docs site root).
 * Run `npm run docs:llms` after editing docs; a test fails when they are stale.
 */
import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://irvinsivya.github.io/teamhandoff/';

/** Docs pages in reading order. Each must have `title` and `description` frontmatter. */
export const PAGES = [
  'getting-started.md',
  'how-it-works.md',
  'handoff-file.md',
  'agents.md',
  'cli.md',
  'benchmark.md',
  'security.md',
  'compare.md',
  'faq.md',
] as const;

/** Files this script writes, relative to the repo root. */
export const OUTPUTS = [
  'llms.txt',
  'llms-full.txt',
  'docs/public/llms.txt',
  'docs/public/llms-full.txt',
];

interface Page {
  file: string;
  title: string;
  description: string;
  body: string;
}

/** Split simple `key: value` frontmatter from a page. Quotes around values are dropped. */
export function readPage(root: string, file: string): Page {
  const text = fs.readFileSync(path.join(root, 'docs', file), 'utf8');
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match?.[1]) throw new Error(`${file}: missing frontmatter`);
  const meta = new Map<string, string>();
  for (const line of match[1].split('\n')) {
    const pair = /^(\w+):\s*(.*)$/.exec(line);
    if (pair?.[1] && pair[2] !== undefined) meta.set(pair[1], pair[2].replace(/^'(.*)'$/, '$1'));
  }
  const title = meta.get('title');
  const description = meta.get('description');
  if (!title || !description) throw new Error(`${file}: needs title and description`);
  return { file, title, description, body: text.slice(match[0].length).trim() };
}

/** The text of llms.txt and llms-full.txt. */
export function buildLlms(root: string): { index: string; full: string } {
  const pages = PAGES.map((file) => readPage(root, file));
  const intro = [
    '# teamhandoff',
    '',
    "> Pull. Know what your teammate did. Each person's AI coding agent (Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot) keeps `.teamhandoff/<name>.md` up to date, and teammates' agents read it on pull. Git only: no server, account or background process, and no AI tokens on pull. Tested with Claude Code; the Codex, Cursor, Gemini CLI and Copilot hooks are not yet tested with the real agents.",
    '',
    'Install in each clone with `npx teamhandoff init` (Node.js 22 or newer). MIT license.',
  ];
  const links = pages.map((page) => `- [${page.title}](${SITE}${page.file}): ${page.description}`);
  const index = [...intro, '', '## Docs', '', ...links, ''].join('\n');
  const full = [
    ...intro,
    '',
    ...pages.flatMap((page) => [`<!-- ${SITE}${page.file} -->`, '', page.body, '']),
  ].join('\n');
  return { index, full };
}

/** Write every output file; returns the paths written. */
export function writeLlms(root: string): string[] {
  const { index, full } = buildLlms(root);
  for (const out of OUTPUTS) {
    fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
    fs.writeFileSync(path.join(root, out), out.endsWith('full.txt') ? full : index);
  }
  return OUTPUTS;
}

// Run only when started directly; compare real paths so symlinked folders still match.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  for (const out of writeLlms(path.resolve(import.meta.dirname, '..'))) console.log(`wrote ${out}`);
}
