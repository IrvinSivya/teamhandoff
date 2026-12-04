/**
 * Edge cases found in review: merges that would drop content, a context budget
 * that cut through wrapper tags, and uninstall staying byte-identical after the
 * AGENTS.md block text changes between versions.
 */
import { describe, expect, it } from 'vitest';
import { buildContext, CONTEXT_CHAR_CAP } from '../../src/core/context.js';
import { templateHandoff } from '../../src/core/edit.js';
import { parseHandoff } from '../../src/core/format.js';
import { CannotMergeError, mergeHandoffs } from '../../src/core/merge.js';
import { AGENTS_BLOCK, removeAgentsBlock, upsertAgentsBlock } from '../../src/install/blocks.js';

const base = templateHandoff(
  { name: 'Alex', email: 'alex@example.com', includeLink: false },
  '2026-12-01',
  'abc1234',
);
const edit = (message: string, history: string): string =>
  base.replace(/^[^\n]*\n/, `${message}\n`).replace('## History\n', `## History\n- ${history}\n`);

describe('merge never drops a side silently', () => {
  it('gives up on a same-day tie with different messages', () => {
    const ours = edit('ours', '2026-12-02 | ours');
    const theirs = edit('theirs', '2026-12-02 | theirs');
    expect(() => mergeHandoffs(base, ours, theirs, '2026-12-03')).toThrow(CannotMergeError);
  });

  it('merges a same-day tie when the replaced sections agree', () => {
    const ours = edit('same', '2026-12-02 | one');
    const theirs = edit('same', '2026-12-02 | two');
    const merged = mergeHandoffs(base, ours, theirs, '2026-12-03');
    expect(merged).toContain('| one');
    expect(merged).toContain('| two');
  });

  it('ignores History lines both sides inherited when picking the newer side', () => {
    const shared = edit('shared', '2026-12-05 | shared');
    const ours = shared.replace('## History\n', '## History\n- 2026-12-01 | older\n');
    const theirs = shared
      .replace(/^[^\n]*\n/, 'newer msg\n')
      .replace('## History\n', '## History\n- 2026-12-02 | newer\n');
    expect(mergeHandoffs(shared, ours, theirs, '2026-12-03').startsWith('newer msg\n')).toBe(true);
  });

  it('refuses files without a teamhandoff footer', () => {
    expect(() => mergeHandoffs('a\n', 'b\n', 'c\n', '2026-12-03')).toThrow(CannotMergeError);
  });
});

describe('context budget with many teammates', () => {
  const updates = Array.from({ length: 60 }, (_, i) => ({
    author: `teammate-${String(i).padStart(2, '0')}`,
    sha: 'abc1234',
    before: null,
    after: parseHandoff(edit(`note ${String(i)} ${'x'.repeat(300)}`, '2026-12-02 | n')),
    warnings: [],
  }));
  const out = buildContext(updates);

  it('stays under the cap with every wrapper tag closed', () => {
    expect(out.length).toBeLessThanOrEqual(CONTEXT_CHAR_CAP);
    const opens = out.split('<teammate-handoff ').length - 1;
    const closes = out.split('</teammate-handoff>').length - 1;
    expect(opens).toBeGreaterThan(0);
    expect(opens).toBe(closes);
  });

  it('names the teammates it could not show', () => {
    const opens = out.split('<teammate-handoff ').length - 1;
    expect(out).toContain('Also updated, not shown here');
    expect(out).toContain(`.teamhandoff/teammate-${String(opens).padStart(2, '0')}.md`);
    const listed = Math.min(20, 60 - opens);
    expect(out).toContain(60 - opens > listed ? `and ${String(60 - opens - listed)} more` : '.');
  });
});

describe('AGENTS.md block across versions', () => {
  it('uninstall is byte-identical after a later init rewrote an older block', () => {
    const original = '# Agents\n\nBe kind.\n';
    const oldBlock = AGENTS_BLOCK.replace('.teamhandoff', '.teamhandoff ');
    const fresh = upsertAgentsBlock(original);
    const oldInserted = (fresh.inserted ?? '').replace(AGENTS_BLOCK, oldBlock);
    const installedByOldVersion = original + oldInserted;

    const upgraded = upsertAgentsBlock(installedByOldVersion, oldInserted);
    expect(upgraded.text).toBe(fresh.text);
    expect(removeAgentsBlock(upgraded.text, upgraded.inserted)).toBe(original);
  });
});

describe('AGENTS.md block formatting', () => {
  it('is already formatted the way Prettier formats Markdown', async () => {
    const prettier = await import('prettier');
    const formatted = await prettier.format(`# Agents\n\n${AGENTS_BLOCK}\n`, {
      parser: 'markdown',
    });
    expect(formatted).toBe(`# Agents\n\n${AGENTS_BLOCK}\n`);
  });
});
