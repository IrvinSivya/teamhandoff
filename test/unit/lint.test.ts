import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fixHandoff, formatIssue, hasBlockingIssues, lintHandoff } from '../../src/core/lint.js';

const SPEC_EXAMPLE = readFileSync(new URL('../fixtures/spec-example.md', import.meta.url), 'utf8');
const today = '2026-12-03';
const FOOTER = '<!-- teamhandoff v1 | author: a <a@x.io> -->';

/** Build a file from parts so each test changes only what it checks. */
function file(parts: {
  message?: string;
  now?: string[];
  next?: string[];
  decisions?: string[];
  history?: string[];
  footer?: string;
}): string {
  const section = (title: string, items: string[] = []): string =>
    `## ${title}\n${items.map((i) => `${i}\n`).join('')}\n`;
  return (
    `${parts.message ?? 'hey'}\n\n` +
    section('Now', parts.now ?? ['- a']) +
    section('Next for you', parts.next) +
    section('Decisions in force', parts.decisions) +
    section('History', parts.history ?? ['- 2026-12-01 abcdef1 | did a']) +
    `${parts.footer ?? FOOTER}\n`
  );
}

const codes = (text: string): string[] => lintHandoff(text, { today }).map((issue) => issue.code);

describe('lintHandoff', () => {
  it('accepts the SPEC example', () => {
    expect(lintHandoff(SPEC_EXAMPLE, { today })).toEqual([]);
  });

  it('accepts a minimal valid file', () => {
    expect(codes(file({}))).toEqual([]);
  });

  it('requires the footer', () => {
    expect(codes(file({ footer: 'the end' }))).toContain('FOOTER_MISSING');
  });

  it('warns on a newer format version', () => {
    expect(codes(file({ footer: '<!-- teamhandoff v9 | author: a -->' }))).toContain(
      'FOOTER_VERSION',
    );
  });

  it('checks message length', () => {
    expect(codes(file({ message: '' }))).toContain('MESSAGE_LENGTH');
    expect(codes(file({ message: '1\n2\n3\n4\n5\n6' }))).toContain('MESSAGE_LENGTH');
    expect(codes(file({ message: '1\n2\n3\n4\n5' }))).not.toContain('MESSAGE_LENGTH');
  });

  it('checks section presence, order and duplicates', () => {
    expect(codes('hey\n\n## Now\n- a\n\n' + FOOTER + '\n')).toContain('SECTION_MISSING');
    const swapped = file({})
      .replace('## Now', '## TMP')
      .replace('## History', '## Now')
      .replace('## TMP', '## History');
    expect(codes(swapped)).toContain('SECTION_ORDER');
    expect(codes(file({}).replace('## Next for you', '## Now'))).toContain('SECTION_DUPLICATE');
  });

  it('rejects stray headings outside code fences only', () => {
    expect(codes(file({ now: ['- a', '### Details'] }))).toContain('UNKNOWN_HEADING');
    expect(codes(file({ now: ['```', '# comment', '```'] }))).not.toContain('UNKNOWN_HEADING');
  });

  it('enforces caps', () => {
    const items = (n: number, make: (i: number) => string): string[] =>
      Array.from({ length: n }, (_, i) => make(i));
    expect(codes(file({ now: items(11, (i) => `- ${i}`) }))).toContain('NOW_TOO_LONG');
    expect(codes(file({ next: items(11, (i) => `- [ ] ${i}`) }))).toContain('NEXT_TOO_LONG');
    expect(
      codes(file({ decisions: items(26, (i) => `- 2026-01-01 | d${i} | r | abcdef1`) })),
    ).toContain('DECISIONS_TOO_MANY');
    expect(codes(file({ now: items(10, (i) => `- ${i}`), message: 'x\n'.repeat(140) }))).toContain(
      'TOO_LONG',
    );
  });

  it('checks decision format', () => {
    expect(codes(file({ decisions: ['- Drizzle instead of Prisma'] }))).toContain(
      'DECISION_FORMAT',
    );
    expect(codes(file({ decisions: ['- 2026-12-01 | Drizzle | edge runtime | a1b2c3d'] }))).toEqual(
      [],
    );
    expect(codes(file({ decisions: ['- 2026-12-01 | Drizzle | edge runtime | -'] }))).toEqual([]);
    expect(codes(file({ decisions: ['- 2026-12-01 |  | edge | a1b2c3d'] }))).toContain(
      'DECISION_FORMAT',
    );
  });

  it('signals ROLLUP_NEEDED with the exact SPEC wording', () => {
    const history = Array.from(
      { length: 14 },
      (_, i) => `- 2026-11-${String(30 - i)} abcdef${i % 10} | w${i}`,
    );
    const issues = lintHandoff(file({ history }), { today });
    const rollup = issues.find((issue) => issue.code === 'ROLLUP_NEEDED');
    expect(rollup && formatIssue(rollup)).toMatch(
      /^ROLLUP_NEEDED: history has 14 per-handoff lines \(max 10\)/,
    );
    expect(hasBlockingIssues(issues)).toBe(true);
  });

  it('signals old week lines', () => {
    expect(codes(file({ history: ['- 2026-W30 | 2 handoffs: x'] }))).toContain('ROLLUP_NEEDED');
  });

  it('flags malformed and out-of-order history', () => {
    expect(codes(file({ history: ['did stuff'] }))).toContain('HISTORY_FORMAT');
    expect(codes(file({ history: ['- 2026-11-01 | a', '- 2026-12-01 | b'] }))).toContain(
      'HISTORY_ORDER',
    );
  });

  it('warns on secrets without blocking', () => {
    const issues = lintHandoff(file({ now: ['- key AKIAABCDEFGHIJKLMNOP'] }), { today });
    expect(issues.map((issue) => issue.code)).toEqual(['SECRET_SUSPECT']);
    expect(hasBlockingIssues(issues)).toBe(false);
    expect(issues[0]?.line).toBe(4);
  });

  it('reports line numbers', () => {
    const issue = lintHandoff(file({ decisions: ['- bad'] }), { today }).find(
      (i) => i.code === 'DECISION_FORMAT',
    );
    expect(issue?.line).toBe(9);
  });
});

describe('fixHandoff', () => {
  it('rolls up history and then lints clean', () => {
    const history = Array.from(
      { length: 14 },
      (_, i) => `- 2026-11-${String(30 - i)} abcdef${i % 10} | w${i}`,
    );
    const fixed = fixHandoff(file({ history }), { today });
    expect(lintHandoff(fixed, { today })).toEqual([]);
    expect(fixed).toContain('handoffs:');
  });

  it('returns the text unchanged when nothing needs fixing', () => {
    expect(fixHandoff(SPEC_EXAMPLE, { today })).toBe(SPEC_EXAMPLE);
    expect(fixHandoff('no sections', { today })).toBe('no sections');
  });
});
