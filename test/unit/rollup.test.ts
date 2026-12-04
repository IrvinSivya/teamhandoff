import { describe, expect, it } from 'vitest';
import {
  formatHistoryEntry,
  isoWeek,
  parseHistoryLine,
  rollupHistory,
  weekThursday,
} from '../../src/core/rollup.js';

/** n per-handoff lines, newest first, one per day ending at `end`. */
function handoffLines(n: number, end: string): string[] {
  const lines: string[] = [];
  const day = new Date(`${end}T00:00:00Z`);
  for (let i = 0; i < n; i++) {
    lines.push(`- ${day.toISOString().slice(0, 10)} abc${String(1000 + i)} | work ${i}`);
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return lines;
}

describe('ISO weeks', () => {
  it.each([
    ['2026-12-03', '2026-W49'],
    ['2026-01-01', '2026-W01'],
    ['2027-01-01', '2026-W53'],
    ['2024-12-30', '2025-W01'],
    ['2021-01-03', '2020-W53'],
  ])('isoWeek(%s) = %s', (date, week) => {
    expect(isoWeek(date)).toBe(week);
  });

  it('weekThursday inverts isoWeek', () => {
    for (const date of ['2026-12-03', '2027-01-01', '2024-12-30', '2026-06-15']) {
      expect(isoWeek(weekThursday(isoWeek(date)))).toBe(isoWeek(date));
    }
  });
});

describe('parseHistoryLine', () => {
  it('reads all line kinds', () => {
    expect(parseHistoryLine('- 2026-12-01 a1b2c3d | auth done')).toMatchObject({
      kind: 'handoff',
      sha: 'a1b2c3d',
      reversed: false,
    });
    expect(parseHistoryLine('- 2026-12-01 | no sha')).toMatchObject({ kind: 'handoff', sha: null });
    expect(parseHistoryLine('- 2026-11-29 3c4d5e6 | REVERSED: "Clerk" -> links')).toMatchObject({
      reversed: true,
    });
    expect(parseHistoryLine('- 2026-W47 | 4 handoffs: landing')).toMatchObject({
      kind: 'week',
      count: 4,
    });
    expect(parseHistoryLine('- 2026-10 | 9 handoffs: setup')).toMatchObject({
      kind: 'month',
      count: 9,
    });
    expect(parseHistoryLine('random text').kind).toBe('unknown');
  });

  it('formats lines back', () => {
    for (const line of [
      '- 2026-12-01 a1b2c3d | auth done',
      '- 2026-W47 | 4 handoffs: landing page',
      '- 2026-10 | 1 handoff: setup',
    ]) {
      expect(formatHistoryEntry(parseHistoryLine(line))).toBe(line);
    }
  });
});

describe('rollupHistory', () => {
  const today = '2026-12-03';

  it('keeps 10 per-handoff lines and rolls the rest into weeks', () => {
    const result = rollupHistory(handoffLines(14, today), today);
    const handoffs = result.filter((line) => /^- \d{4}-\d{2}-\d{2}/.test(line));
    expect(handoffs).toHaveLength(10);
    const weeks = result.filter((line) => /W\d{2}/.test(line));
    expect(weeks.join('\n')).toMatch(/4 handoffs|\d handoffs?/);
    const totalCount = weeks.reduce(
      (sum, line) => sum + Number(/(\d+) handoffs?/.exec(line)?.[1]),
      0,
    );
    expect(totalCount).toBe(4);
  });

  it('is idempotent', () => {
    const once = rollupHistory(handoffLines(40, today), today);
    expect(rollupHistory(once, today)).toEqual(once);
  });

  it('rolls weeks older than 8 weeks into months', () => {
    const result = rollupHistory(
      [
        '- 2026-W30 | 3 handoffs: old stuff',
        '- 2026-W31 | 2 handoffs: more old',
        '- 2026-W48 | 1 handoff: recent',
      ],
      today,
    );
    expect(result).toEqual([
      '- 2026-W48 | 1 handoff: recent',
      '- 2026-07 | 5 handoffs: more old; old stuff',
    ]);
  });

  it('never rolls up REVERSED lines', () => {
    const lines = handoffLines(15, today);
    lines.splice(12, 0, '- 2026-11-20 deadbee | REVERSED: "use Clerk" -> magic links');
    const result = rollupHistory(lines, today);
    expect(result).toContain('- 2026-11-20 deadbee | REVERSED: "use Clerk" -> magic links');
  });

  it('keeps newest first ordering', () => {
    const result = rollupHistory(handoffLines(30, today), today);
    const firstWeek = result.findIndex((line) => line.includes('-W'));
    expect(firstWeek).toBeGreaterThanOrEqual(10);
    expect(result[0]).toContain(today);
  });

  it('truncates long joined summaries', () => {
    const lines = handoffLines(10, today).concat(
      Array.from(
        { length: 6 },
        (_, i) => `- 2026-11-${String(10 + i)} | ${'word '.repeat(20)}${i}`,
      ),
    );
    const week = rollupHistory(lines, today).find((line) => line.includes('-W'));
    expect(week?.length).toBeLessThan(180);
    expect(week).toMatch(/\.\.\.$/);
  });

  it('caps history at 100 lines', () => {
    const many = Array.from(
      { length: 130 },
      (_, i) =>
        `- ${String(2000 + Math.floor(i / 12))}-${String((i % 12) + 1).padStart(2, '0')} | ${i}`,
    );
    const result = rollupHistory(many, today);
    expect(result).toHaveLength(100);
    expect(result.at(-1)).toContain('2002-07'); // oldest 30 months dropped
  });

  it('keeps unknown lines at the end for lint to flag', () => {
    expect(rollupHistory(['weird', '- 2026-12-01 | a'], today)).toEqual([
      '- 2026-12-01 | a',
      'weird',
    ]);
  });
});
