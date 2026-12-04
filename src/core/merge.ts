/**
 * Three-way merge of one handoff file (SPEC change 3).
 *
 * Only the author edits their own file, so conflicts come from one person's
 * parallel branches. Rules:
 * - message, Now, Next for you: take the side with the newer History entry.
 *   These sections are "replaced every handoff" by design. On a same-day tie
 *   where they differ we can't tell which is current, so we give up (see below).
 * - Decisions in force: union of both sides, minus lines either side retired
 *   relative to the base.
 * - History: union of both sides, then the normal deterministic rollup.
 * - Footer: ours.
 * Throws CannotMergeError when the result would drop content silently (a side
 * without a teamhandoff footer, or a tie with different messages); the merge driver
 * then falls back to git's line merge so the user sees both sides.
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

export class CannotMergeError extends Error {
  override name = 'CannotMergeError';
}

/** Merge base/ours/theirs texts. `today` (YYYY-MM-DD) drives the rollup. */
export function mergeHandoffs(base: string, ours: string, theirs: string, today: string): string {
  const b = parseHandoff(base);
  const o = parseHandoff(ours);
  const t = parseHandoff(theirs);
  if (!o.footer || !t.footer) throw new CannotMergeError('not a teamhandoff file on both sides');
  const newer = pickNewer(b, o, t);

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

/**
 * The side whose replaced-every-handoff sections are current: the one whose newest
 * History line added since the base is later. Lines both sides inherited from the
 * base don't count, or every merge would tie on the last shared entry.
 */
function pickNewer(base: Handoff, ours: Handoff, theirs: Handoff): Handoff {
  const inherited = new Set(getItems(base, 'history'));
  const [o, t] = [latestDate(ours, inherited), latestDate(theirs, inherited)];
  if (o !== t) return t > o ? theirs : ours;
  if (replacedSections(ours) === replacedSections(theirs)) return ours;
  throw new CannotMergeError('both sides changed the message, Now or Next on the same day');
}

function replacedSections(doc: Handoff): string {
  return JSON.stringify([getMessage(doc), getItems(doc, 'now'), getItems(doc, 'next')]);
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

/** Newest date of a History handoff line not in `skip`, or '' if none. */
function latestDate(doc: Handoff, skip: ReadonlySet<string>): string {
  let latest = '';
  for (const line of getItems(doc, 'history')) {
    if (skip.has(line)) continue;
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
