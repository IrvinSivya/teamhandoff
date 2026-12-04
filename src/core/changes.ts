/**
 * Section-level summary of what changed in a teammate's handoff file (SPEC change 11).
 *
 * Instead of a unified diff (headers and context lines cost tokens and say little),
 * an agent gets: the new human message, Now and Next items that were added or
 * changed, decisions added or retired, and new REVERSED history lines.
 */
import { getItems, getMessage, type Handoff, type SectionKey } from './format.js';
import { parseHistoryLine } from './rollup.js';

export interface HandoffChanges {
  /** True when there was no previous version (first time this reader sees the file). */
  isNew: boolean;
  messageChanged: boolean;
  message: string[];
  nowAdded: string[];
  nextAdded: string[];
  decisionsAdded: string[];
  decisionsRemoved: string[];
  reversals: string[];
  /** History lines added since the previous version (excluding REVERSED, listed above). */
  historyAdded: string[];
}

/** Compare two parsed versions of one author's file. `before` is null for a new file. */
export function diffHandoffs(before: Handoff | null, after: Handoff): HandoffChanges {
  const added = (key: SectionKey): string[] => {
    const previous = new Set(before ? getItems(before, key).map(normalize) : []);
    return getItems(after, key).filter((item) => !previous.has(normalize(item)));
  };
  const removed = (key: SectionKey): string[] => {
    if (!before) return [];
    const current = new Set(getItems(after, key).map(normalize));
    return getItems(before, key).filter((item) => !current.has(normalize(item)));
  };
  const message = getMessage(after);
  const historyAdded = added('history');
  return {
    isNew: before === null,
    messageChanged: !before || getMessage(before).join('\n') !== message.join('\n'),
    message,
    nowAdded: added('now'),
    nextAdded: added('next'),
    decisionsAdded: added('decisions'),
    decisionsRemoved: removed('decisions'),
    reversals: historyAdded.filter((line) => isReversal(line)),
    historyAdded: historyAdded.filter((line) => !isReversal(line)),
  };
}

/** True when nothing a reader cares about changed (e.g. only a rollup happened). */
export function isEmptyChange(changes: HandoffChanges): boolean {
  return (
    !changes.messageChanged &&
    changes.nowAdded.length === 0 &&
    changes.nextAdded.length === 0 &&
    changes.decisionsAdded.length === 0 &&
    changes.decisionsRemoved.length === 0 &&
    changes.reversals.length === 0
  );
}

function isReversal(line: string): boolean {
  const entry = parseHistoryLine(line);
  return entry.kind === 'handoff' && entry.reversed;
}

/** Compare items ignoring whitespace and checkbox state, so ticking a box isn't "new". */
function normalize(item: string): string {
  return item
    .replace(/^- \[[ xX]\] /, '- ')
    .replace(/\s+/g, ' ')
    .trim();
}
