/**
 * Terminal output after a pull (SPEC 8.3): each changed teammate's casual message,
 * with tamper warnings above it, in about 15 lines total. Zero LLM tokens.
 */
import { getMessage } from './format.js';
import { handoffRelPath, oddHandoffPathWarning } from './paths.js';
import { sanitizeForDisplay } from './sanitize.js';
import { tamperWarnings } from './tamper.js';
import { handoffAt, lastCommitFor, oddHandoffPaths } from './teammates.js';

export const MAX_CATCHUP_LINES = 15;

export interface TeammateNote {
  author: string;
  sha: string | null;
  message: string[];
  /** Tamper warnings such as "edited by bob@x in abc1234". */
  warnings: string[];
}

/** Read the current message of each author at `rev`. Authors whose file is gone are skipped. */
export function collectNotes(
  root: string,
  authors: readonly string[],
  rev: string,
  warningsFor: (author: string) => string[] = () => [],
): TeammateNote[] {
  return authors.flatMap((author) => {
    const doc = handoffAt(root, rev, author);
    if (!doc) return [];
    // Sanitize the message as a whole, so a comment spanning lines is removed entirely.
    const message = sanitizeForDisplay(getMessage(doc).join('\n')).split('\n');
    return [
      { author, sha: lastCommitFor(root, author, rev), message, warnings: warningsFor(author) },
    ];
  });
}

/**
 * Warnings shown before teammates' notes (pull, catchup, session start): someone
 * else edited your own file in `from..head`, and odd file names in the folder.
 * Sanitized; callers add their own "WARNING:" prefix.
 */
export function folderWarnings(
  root: string,
  self: string,
  head: string,
  from: string | null,
): string[] {
  const lines = oddHandoffPaths(root).map((rel) => sanitizeForDisplay(oddHandoffPathWarning(rel)));
  const own = tamperWarnings(root, self, head, from);
  if (own.length > 0) {
    lines.unshift(
      sanitizeForDisplay(
        `someone else changed your handoff file ${handoffRelPath(self)}: ${own.join('; ')}`,
      ),
    );
  }
  return lines;
}

/** At most this many warnings go into an agent's context; `verify` lists them all. */
export const MAX_CONTEXT_WARNINGS = 5;
const MAX_WARNING_CHARS = 300;

/**
 * Keep warnings short enough for an agent's context: a teammate could commit
 * hundreds of odd file names, and every warning costs tokens at session start.
 */
export function capWarnings(lines: readonly string[], max = MAX_CONTEXT_WARNINGS): string[] {
  const kept = lines
    .slice(0, max)
    .map((line) =>
      line.length > MAX_WARNING_CHARS ? `${line.slice(0, MAX_WARNING_CHARS - 3)}...` : line,
    );
  if (lines.length > max) {
    kept.push(
      `${lines.length - max} more warnings; run \`npx teamhandoff verify\` to see them all`,
    );
  }
  return kept;
}

/** Render notes for the terminal, staying within `maxLines`. Returns '' when there's nothing. */
export function formatCatchup(
  notes: readonly TeammateNote[],
  maxLines = MAX_CATCHUP_LINES,
): string {
  if (notes.length === 0) return '';
  const lines: string[] = [];
  const footer = 'Your agent gets the details next session. Full notes: .teamhandoff/';
  let shown = 0;
  for (const note of notes) {
    const block = [
      `${note.author}${note.sha ? ` (${note.sha})` : ''}:`,
      ...note.warnings.map((warning) => `  ! ${sanitizeForDisplay(warning)}`),
      ...note.message.map((line) => `  ${line}`),
    ];
    // Keep room for the footer, and for a "more" line if authors remain after this one.
    const reserve = 1 + (shown < notes.length - 1 ? 1 : 0);
    if (lines.length + block.length + reserve > maxLines && shown > 0) break;
    lines.push(...block.slice(0, Math.max(1, maxLines - lines.length - reserve)));
    shown++;
  }
  if (shown < notes.length) {
    lines.push(`...and ${notes.length - shown} more. Run: teamhandoff catchup`);
  }
  lines.push(footer);
  return `${lines.join('\n')}\n`;
}
