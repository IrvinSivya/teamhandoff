/**
 * History lines and deterministic rollup (SPEC section 5 and change 12).
 *
 * History is newest first. The last 10 handoffs keep one line each
 * (`- YYYY-MM-DD sha | summary`). Older handoffs roll up into one line per ISO week
 * (`- YYYY-Www | N handoffs: ...`), and weeks older than 8 weeks roll up into one
 * line per month (`- YYYY-MM | N handoffs: ...`). Lines whose summary starts with
 * `REVERSED:` are never rolled up, because a reversal is exactly what a teammate's
 * agent needs to see to avoid redoing dropped work.
 *
 * Rollup is plain code (no LLM): summaries are joined and truncated.
 */

export const MAX_HANDOFF_LINES = 10;
export const MAX_HISTORY_LINES = 100;
export const WEEKS_BEFORE_MONTH_ROLLUP = 8;
const MAX_SUMMARY_CHARS = 140;

export type HistoryEntry =
  | { kind: 'handoff'; date: string; sha: string | null; summary: string; reversed: boolean }
  | { kind: 'week'; week: string; count: number; summary: string }
  | { kind: 'month'; month: string; count: number; summary: string }
  | { kind: 'unknown'; raw: string };

const HANDOFF_RE = /^- (\d{4}-\d{2}-\d{2})(?: ([0-9a-f]{4,64}))? \| (.+)$/;
const WEEK_RE = /^- (\d{4}-W\d{2}) \| (?:(\d+) handoffs?: )?(.*)$/;
const MONTH_RE = /^- (\d{4}-\d{2}) \| (?:(\d+) handoffs?: )?(.*)$/;

/** True for a real calendar date in YYYY-MM-DD form (rejects 2026-02-30, 2026-13-01). */
export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

/** True for an ISO week label that exists, e.g. 2026-W53 exists, 2025-W53 doesn't. */
function isValidWeek(week: string): boolean {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) return false;
  const n = Number(match[2]);
  return n >= 1 && n <= 53 && isoWeek(weekThursday(week)) === week;
}

function isValidMonth(month: string): boolean {
  const n = Number(month.slice(5, 7));
  return /^\d{4}-\d{2}$/.test(month) && n >= 1 && n <= 12;
}

/** Parse one History bullet. Lines with impossible dates count as unknown. */
export function parseHistoryLine(line: string): HistoryEntry {
  const trimmed = line.trim();
  const handoff = HANDOFF_RE.exec(trimmed);
  if (handoff?.[1] && handoff[3] !== undefined && isValidDate(handoff[1])) {
    const summary = handoff[3].trim();
    return {
      kind: 'handoff',
      date: handoff[1],
      sha: handoff[2] ?? null,
      summary,
      reversed: /^reversed:/i.test(summary),
    };
  }
  const week = WEEK_RE.exec(trimmed);
  if (week?.[1] && isValidWeek(week[1])) {
    return { kind: 'week', week: week[1], count: Number(week[2] ?? 1), summary: week[3] ?? '' };
  }
  const month = MONTH_RE.exec(trimmed);
  if (month?.[1] && isValidMonth(month[1])) {
    return {
      kind: 'month',
      month: month[1],
      count: Number(month[2] ?? 1),
      summary: month[3] ?? '',
    };
  }
  return { kind: 'unknown', raw: line };
}

/** Render a History entry back to a bullet line. */
export function formatHistoryEntry(entry: HistoryEntry): string {
  switch (entry.kind) {
    case 'handoff':
      return `- ${entry.date}${entry.sha ? ` ${entry.sha}` : ''} | ${entry.summary}`;
    case 'week':
      return `- ${entry.week} | ${countLabel(entry.count)}: ${entry.summary}`;
    case 'month':
      return `- ${entry.month} | ${countLabel(entry.count)}: ${entry.summary}`;
    case 'unknown':
      return entry.raw;
  }
}

/** ISO 8601 week label for a YYYY-MM-DD date, e.g. "2026-W48". */
export function isoWeek(date: string): string {
  const d = utcDate(date);
  const day = d.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  d.setUTCDate(d.getUTCDate() + 4 - day); // the Thursday of this week decides the year
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** The Thursday (as YYYY-MM-DD) of an ISO week label; it fixes the week's month and year. */
export function weekThursday(week: string): string {
  const match = /^(\d{4})-W(\d{2})$/.exec(week);
  if (!match) return '0000-01-01';
  const year = Number(match[1]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const thursday = new Date(jan4);
  thursday.setUTCDate(jan4.getUTCDate() - jan4Day + 4 + (Number(match[2]) - 1) * 7);
  return thursday.toISOString().slice(0, 10);
}

/** How many history lines describe individual (non-REVERSED) handoffs. */
export function countHandoffLines(entries: readonly HistoryEntry[]): number {
  return entries.filter((e) => e.kind === 'handoff' && !e.reversed).length;
}

/** Week lines whose Thursday is more than 8 weeks before `today`. */
export function countOldWeekLines(entries: readonly HistoryEntry[], today: string): number {
  return entries.filter((e) => e.kind === 'week' && isOlderThanWeeks(e.week, today)).length;
}

/**
 * Roll History up. Pure function of the lines and `today` (YYYY-MM-DD).
 * Idempotent: rolling up an already rolled-up history changes nothing.
 */
export function rollupHistory(lines: readonly string[], today: string): string[] {
  const entries = lines.map(parseHistoryLine);
  const kept: HistoryEntry[] = [];
  const weeks = new Map<string, { count: number; summaries: string[] }>();
  const months = new Map<string, { count: number; summaries: string[] }>();
  const unknown: HistoryEntry[] = [];

  // "The last 10 handoffs" means the 10 newest by date, even if the file is out of order.
  const byDate = sortNewestFirst(entries.filter((e) => e.kind !== 'unknown'));
  let handoffsSeen = 0;
  for (const entry of [...byDate, ...entries.filter((e) => e.kind === 'unknown')]) {
    if (entry.kind === 'handoff' && entry.reversed) {
      kept.push(entry);
    } else if (entry.kind === 'handoff') {
      handoffsSeen++;
      if (handoffsSeen <= MAX_HANDOFF_LINES) kept.push(entry);
      else addTo(weeks, isoWeek(entry.date), 1, entry.summary);
    } else if (entry.kind === 'week') {
      addTo(weeks, entry.week, entry.count, entry.summary);
    } else if (entry.kind === 'month') {
      addTo(months, entry.month, entry.count, entry.summary);
    } else {
      unknown.push(entry);
    }
  }

  for (const [week, group] of weeks) {
    if (isOlderThanWeeks(week, today)) {
      addTo(months, weekThursday(week).slice(0, 7), group.count, group.summaries.join('; '));
    } else {
      kept.push({
        kind: 'week',
        week,
        count: group.count,
        summary: joinSummaries(group.summaries),
      });
    }
  }
  for (const [month, group] of months) {
    kept.push({
      kind: 'month',
      month,
      count: group.count,
      summary: joinSummaries(group.summaries),
    });
  }

  const sorted = sortNewestFirst(kept);
  const result = [...sorted, ...unknown].map(formatHistoryEntry);
  return capHistory(result);
}

/**
 * Drop the oldest rolled-up or per-handoff lines until History fits its 100-line
 * cap. REVERSED lines and unrecognized lines are never dropped: unrecognized lines
 * are for the author to fix (lint reports them), not for us to delete.
 */
function capHistory(lines: string[]): string[] {
  const result = [...lines];
  for (let i = result.length - 1; result.length > MAX_HISTORY_LINES && i >= 0; i--) {
    const entry = parseHistoryLine(result[i] ?? '');
    const protectedLine = entry.kind === 'unknown' || (entry.kind === 'handoff' && entry.reversed);
    if (!protectedLine) result.splice(i, 1);
  }
  return result;
}

/**
 * Sort key: the first day an entry covers. Rolled-up entries only hold handoffs
 * older than every kept per-handoff line, so sorting by start keeps them below.
 */
function entrySortDate(entry: HistoryEntry): string {
  switch (entry.kind) {
    case 'handoff':
      return entry.date;
    case 'week': {
      const monday = utcDate(weekThursday(entry.week));
      monday.setUTCDate(monday.getUTCDate() - 3);
      return monday.toISOString().slice(0, 10);
    }
    case 'month':
      return `${entry.month}-01`;
    case 'unknown':
      return '0000-00-00';
  }
}

function sortNewestFirst(entries: HistoryEntry[]): HistoryEntry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const byDate = entrySortDate(b.entry).localeCompare(entrySortDate(a.entry));
      return byDate !== 0 ? byDate : a.index - b.index; // stable for equal dates
    })
    .map(({ entry }) => entry);
}

function addTo(
  groups: Map<string, { count: number; summaries: string[] }>,
  key: string,
  count: number,
  summary: string,
): void {
  const group = groups.get(key) ?? { count: 0, summaries: [] };
  group.count += count;
  if (summary.trim()) group.summaries.push(summary.trim());
  groups.set(key, group);
}

/** Join summaries with "; " and cut at a word boundary so lines stay short. */
function joinSummaries(summaries: readonly string[]): string {
  const joined = summaries.join('; ');
  if (joined.length <= MAX_SUMMARY_CHARS) return joined;
  const cut = joined.slice(0, MAX_SUMMARY_CHARS - 3);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[;,\s]+$/, '')}...`;
}

function countLabel(count: number): string {
  return `${count} handoff${count === 1 ? '' : 's'}`;
}

function isOlderThanWeeks(week: string, today: string): boolean {
  const ageMs = utcDate(today).getTime() - utcDate(weekThursday(week)).getTime();
  return ageMs > WEEKS_BEFORE_MONTH_ROLLUP * 7 * 86_400_000;
}

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}
