/**
 * Three-way merge of one handoff file (SPEC change 3).
 *
 * Only the author edits their own file, so conflicts come from one person's
 * parallel branches. Rules:
 * - message, Now, Next for you: take the side with the newer History entry
 *   (ours on a tie). These sections are "replaced every handoff" by design.
 * - Decisions in force: union of both sides, minus lines either side retired
 *   relative to the base.
 * - History: union of both sides, then the normal deterministic rollup.
 * - Footer: ours.
 */
import {
  getItems,
  getMessage,
  parseHandoff,
  serializeHandoff,
  withItems,
  withMessage,
  type Handoff,
} from './format.js';
import { parseHistoryLine, rollupHistory } from './rollup.js';

/** Merge base/ours/theirs texts. `today` (YYYY-MM-DD) drives the rollup. */
export function mergeHandoffs(base: string, ours: string, theirs: string, today: string): string {
  const b = parseHandoff(base);
  const o = parseHandoff(ours);
  const t = parseHandoff(theirs);
  const newer = latestDate(t) > latestDate(o) ? t : o;

  let result: Handoff = withMessage(o, getMessage(newer));
  result = withItems(result, 'now', getItems(newer, 'now'));
  result = withItems(result, 'next', getItems(newer, 'next'));
  result = withItems(result, 'decisions', mergeDecisions(b, o, t));
  result = withItems(
    result,
    'history',
    rollupHistory(union(getItems(o, 'history'), getItems(t, 'history')), today),
  );
  return serializeHandoff(result);
}

function mergeDecisions(base: Handoff, ours: Handoff, theirs: Handoff): string[] {
  const baseItems = new Set(getItems(base, 'decisions'));
  const ourItems = getItems(ours, 'decisions');
  const theirItems = getItems(theirs, 'decisions');
  const retired = new Set(
    [...baseItems].filter((item) => !ourItems.includes(item) || !theirItems.includes(item)),
  );
  return union(ourItems, theirItems).filter((item) => !retired.has(item));
}

/** Newest date mentioned by a History handoff line, or '' if none. */
function latestDate(doc: Handoff): string {
  let latest = '';
  for (const line of getItems(doc, 'history')) {
    const entry = parseHistoryLine(line);
    if (entry.kind === 'handoff' && entry.date > latest) latest = entry.date;
  }
  return latest;
}

/** Items of `a`, then items of `b` not already present, keeping order. */
function union(a: readonly string[], b: readonly string[]): string[] {
  const seen = new Set(a);
  return [...a, ...b.filter((item) => !seen.has(item))];
}
