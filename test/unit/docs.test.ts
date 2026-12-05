/**
 * Docs checks (PLAN M8): no em dashes anywhere, every relative link and anchor in
 * the docs resolves, every benchmark number traces to a file in bench/results,
 * and llms.txt / llms-full.txt match the docs pages.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDemo } from '../../scripts/demo.ts';
import { buildLlms, PAGES } from '../../scripts/llms.ts';
import { lintHandoff } from '../../src/core/lint.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', 'cache', '.work']);
const TEXT = /\.(ts|mts|js|mjs|md|json|yml|yaml|txt|svg|html)$/;
/** U+2014, built from its code so this file doesn't contain one. */
const EM_DASH = String.fromCharCode(0x2014);
const OWNER_BLOB = 'https://github.com/IrvinSivya/teamhandoff/blob/main/';

function* walk(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (TEXT.test(entry.name) && entry.name !== 'package-lock.json') yield full;
  }
}

/** Markdown files people read: root docs, the docs site pages and launch drafts. */
function docFiles(): string[] {
  const root = fs
    .readdirSync(ROOT)
    .filter((name) => name.endsWith('.md'))
    .map((name) => path.join(ROOT, name));
  const docs = [...walk(path.join(ROOT, 'docs'))].filter(
    (file) => file.endsWith('.md') && !file.includes(`${path.sep}research${path.sep}`),
  );
  return [...root, ...docs];
}

/** Docs site pages (docs/*.md), where percentages may only appear in benchmark blocks. */
function sitePages(): string[] {
  return fs
    .readdirSync(path.join(ROOT, 'docs'))
    .filter((name) => name.endsWith('.md'))
    .map((name) => path.join(ROOT, 'docs', name));
}

const withoutCode = (text: string) => text.replace(/^```[\s\S]*?^```/gm, '');

/** GitHub-style heading anchor (VitePress makes the same ones for plain headings). */
function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[`*_]/g, '')
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}

function anchorsOf(file: string): Set<string> {
  const text = withoutCode(fs.readFileSync(file, 'utf8'));
  return new Set([...text.matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1] ?? '')));
}

/** Resolve a link target to a file: `./faq.md`, `/faq` (site root) or `../README.md`. */
function resolveTarget(from: string, target: string): string {
  if (target.startsWith(OWNER_BLOB)) return path.join(ROOT, target.slice(OWNER_BLOB.length));
  if (target.startsWith('/')) return path.join(ROOT, 'docs', `${target}.md`);
  return path.resolve(path.dirname(from), target);
}

const numbersIn = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? [];

/** The results file without its per-fixture and per-question tables. */
function summaryText(results: string): string {
  const cut = results.indexOf('## Per fixture');
  const notes = results.indexOf('Session-start hook ran');
  return results.slice(0, cut) + (notes >= 0 ? results.slice(notes) : '');
}

/** Condition name -> numbers in its row of the results summary table. */
function summaryRows(results: string): Map<string, Set<string>> {
  const rows = new Map<string, Set<string>>();
  for (const line of summaryText(results).split('\n')) {
    const name = /^\| (With[^|]+?) +\|/.exec(line)?.[1];
    if (name) rows.set(name, new Set(numbersIn(line)));
  }
  return rows;
}

/**
 * Commit style ("Terse" or "Detailed") -> the numbers a comparison row may quote:
 * both conditions' numbers, plus "with versus without" figures worked out here
 * (right answers: percent more and points up; input tokens: percent fewer).
 */
function comparisonRows(results: string): Map<string, { pool: Set<string>; sameScore: boolean }> {
  const cells = new Map<string, string[]>();
  for (const line of summaryText(results).split('\n')) {
    const name = /^\| (With[^|]+?) +\|/.exec(line)?.[1];
    if (name)
      cells.set(
        name,
        line.split('|').map((cell) => cell.trim()),
      );
  }
  const out = new Map<string, { pool: Set<string>; sameScore: boolean }>();
  for (const style of ['Terse', 'Detailed']) {
    const withRow = cells.get(`With teamhandoff, ${style.toLowerCase()} commits`);
    const withoutRow = cells.get(`Without teamhandoff, ${style.toLowerCase()} commits`);
    if (!withRow || !withoutRow) continue;
    const score = (row: string[]) => Number.parseFloat(row[2] ?? '');
    const tokensIn = (row: string[]) =>
      Number((/^([\d,]+) in/.exec(row[7] ?? '')?.[1] ?? '').replace(/,/g, ''));
    const [sWith, sWithout] = [score(withRow), score(withoutRow)];
    const [tWith, tWithout] = [tokensIn(withRow), tokensIn(withoutRow)];
    // Only the score (mean, min, max) and token columns: "13 s" in the time column
    // must not let a wrong "13% fewer" through.
    const quotable = (row: string[]) => numbersIn([2, 3, 4, 7].map((i) => row[i]).join('|'));
    const pool = new Set([...quotable(withRow), ...quotable(withoutRow)]);
    pool.add(String(Math.round((sWith / sWithout - 1) * 100)));
    pool.add((sWith - sWithout).toFixed(1));
    pool.add(String(Math.round((1 - tWith / tWithout) * 100)));
    out.set(style, { pool, sameScore: sWith === sWithout });
  }
  return out;
}

describe('docs', () => {
  it('have no em dashes anywhere in the repo', () => {
    const offenders = [...walk(ROOT)].filter((file) =>
      fs.readFileSync(file, 'utf8').includes(EM_DASH),
    );
    expect(offenders.map((file) => path.relative(ROOT, file))).toEqual([]);
  });

  it('link only to files and headings that exist', () => {
    const broken: string[] = [];
    for (const file of docFiles()) {
      const text = withoutCode(fs.readFileSync(file, 'utf8'));
      for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const link = match[1] ?? '';
        if (/^(https?:|mailto:)/.test(link) && !link.startsWith(OWNER_BLOB)) continue;
        const [target = '', anchor] = link.split('#');
        const resolved = target === '' ? file : resolveTarget(file, target);
        const where = `${path.relative(ROOT, file)} -> ${link}`;
        if (!fs.existsSync(resolved)) broken.push(where);
        else if (anchor && resolved.endsWith('.md') && !anchorsOf(resolved).has(anchor))
          broken.push(`${where} (no such heading)`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('quote benchmark numbers only from bench/results, with date, agent, model and N', () => {
    let blocks = 0;
    for (const file of docFiles()) {
      const rel = path.relative(ROOT, file);
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(
        /<!-- bench:start (\S+) -->([\s\S]*?)<!-- bench:end -->/g,
      )) {
        blocks++;
        const results = fs.readFileSync(path.join(ROOT, 'bench/results', match[1] ?? ''), 'utf8');
        const block = match[2] ?? '';
        const [, version = 'missing', agent = 'missing'] =
          /Agent: \S+ (\S+) \(([^)]+)\)/.exec(results) ?? [];
        expect(block, rel).toContain(`${agent} ${version}`);
        expect(block, rel).toContain(/Model: (\S+)/.exec(results)?.[1] ?? 'missing');
        expect(block, rel).toContain(/, (\d{4}-\d{2}-\d{2})/.exec(results)?.[1] ?? 'missing');
        expect(block, rel).toMatch(/N = \d+/);

        const rows = summaryRows(results);
        const comparisons = comparisonRows(results);
        expect(comparisons.size, `${rel}: results table`).toBe(2);
        // Prose may quote any summary number or any worked-out comparison figure.
        const allowed = new Set(numbersIn(summaryText(results)));
        for (const { pool } of comparisons.values()) for (const n of pool) allowed.add(n);
        for (const line of block.split('\n')) {
          const condition = /^\| ([^|]+?) +\|/.exec(line)?.[1];
          const style = /^(Terse|Detailed)\b/.exec(condition ?? '')?.[1];
          const comparison = style ? comparisons.get(style) : undefined;
          if (comparison && line.includes('No change'))
            expect(comparison.sameScore, `${rel}: "No change" for ${style ?? ''}`).toBe(true);
          // A table row must match the same condition's (or commit style's) rows in the results file.
          const pool = rows.get(condition ?? '') ?? comparison?.pool ?? allowed;
          const unknown = numbersIn(line).filter((n) => !pool.has(n));
          expect(unknown, `${rel}: "${line.trim()}" vs ${match[1] ?? ''}`).toEqual([]);
        }
      }
    }
    expect(blocks).toBeGreaterThanOrEqual(2); // README and docs/benchmark.md
  });

  it('show percentages only inside benchmark blocks', () => {
    const files = [path.join(ROOT, 'README.md'), ...sitePages()];
    const offenders = files.filter((file) => {
      const text = fs.readFileSync(file, 'utf8');
      const outside = text.replace(/<!-- bench:start[\s\S]*?<!-- bench:end -->/g, '');
      return /\d%/.test(outside);
    });
    expect(offenders.map((file) => path.relative(ROOT, file))).toEqual([]);
  });

  it('show the README demo, and the demo file is up to date', () => {
    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    // The demo is the first thing under the title and subtitle.
    expect(readme.split('\n')[4]).toMatch(/^!\[[^\]]+\]\(docs\/public\/demo\.svg\)$/);
    expect(
      fs.readFileSync(path.join(ROOT, 'docs/public/demo.svg'), 'utf8'),
      'run npm run docs:demo',
    ).toBe(buildDemo());
  });

  it('list every docs page in llms.txt, and the llms files are up to date', () => {
    const pages = fs
      .readdirSync(path.join(ROOT, 'docs'))
      .filter((name) => name.endsWith('.md') && name !== 'index.md');
    expect([...PAGES].sort()).toEqual(pages.sort());
    const { index, full } = buildLlms(ROOT);
    for (const [file, want] of [
      ['llms.txt', index],
      ['llms-full.txt', full],
      ['docs/public/llms.txt', index],
      ['docs/public/llms-full.txt', full],
    ] as const) {
      expect(fs.readFileSync(path.join(ROOT, file), 'utf8'), `${file}: run npm run docs:llms`).toBe(
        want,
      );
    }
  });

  it('show example handoff files that pass lint', () => {
    let examples = 0;
    for (const file of docFiles()) {
      const text = fs.readFileSync(file, 'utf8');
      for (const match of text.matchAll(/^```markdown\n([\s\S]*?)^```/gm)) {
        const example = match[1] ?? '';
        if (!example.includes('<!-- teamhandoff v1')) continue;
        examples++;
        const errors = lintHandoff(example, { today: '2026-12-04' }).filter(
          (issue) => issue.severity !== 'warning',
        );
        expect(errors, path.relative(ROOT, file)).toEqual([]);
      }
    }
    expect(examples).toBeGreaterThanOrEqual(2);
  });
});
