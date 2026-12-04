/**
 * The few CommonMark rules teamhandoff needs: code fences and ATX headings.
 *
 * Written as plain string scanning rather than clever regexes, because handoff
 * files come from other people and a backtracking regex on a crafted 10 KB line
 * can hang a git hook (ReDoS). Every function here is linear in the line length.
 */

/** Tracks whether we are inside a fenced code block, line by line. */
export class FenceTracker {
  private open: { char: string; length: number } | null = null;

  /** Feed the next line; returns true if this line is part of a fence (including the fence lines). */
  next(line: string): boolean {
    const fence = fenceOf(line);
    if (this.open === null) {
      if (fence) this.open = fence;
      return fence !== null;
    }
    // A closing fence uses the same character, at least as many, and nothing after it.
    if (fence && fence.char === this.open.char && fence.length >= this.open.length && fence.bare) {
      this.open = null;
    }
    return true;
  }

  get inside(): boolean {
    return this.open !== null;
  }
}

/** A fence line: up to 3 spaces, then 3+ backticks or tildes. */
function fenceOf(line: string): { char: string; length: number; bare: boolean } | null {
  const indent = leadingSpaces(line);
  if (indent > 3) return null;
  const char = line[indent];
  if (char !== '`' && char !== '~') return null;
  let end = indent;
  while (line[end] === char) end++;
  const length = end - indent;
  if (length < 3) return null;
  const rest = line.slice(end);
  // Backtick fences can't have backticks in their info string.
  if (char === '`' && rest.includes('`')) return null;
  return { char, length, bare: rest.trim() === '' };
}

/**
 * Parse an ATX heading. Returns its level and title (closing #s removed), or null.
 * `## Now`, ` ## Now`, `##\tNow` and `## Now ##` all give { level: 2, title: 'Now' }.
 */
export function parseAtxHeading(line: string): { level: number; title: string } | null {
  const indent = leadingSpaces(line);
  if (indent > 3) return null;
  let level = 0;
  while (line[indent + level] === '#') level++;
  if (level < 1 || level > 6) return null;
  const after = line[indent + level];
  if (after !== undefined && after !== ' ' && after !== '\t') return null;
  let title = line.slice(indent + level).trim();
  // Optional closing sequence: whitespace then only #s.
  let hashes = title.length;
  while (hashes > 0 && title[hashes - 1] === '#') hashes--;
  if (hashes === 0) title = '';
  else if (hashes < title.length && /[ \t]/.test(title[hashes - 1] ?? ''))
    title = title.slice(0, hashes).trim();
  return { level, title };
}

/** A setext underline (`===` or `---`), which turns the previous text line into a heading. */
export function isSetextUnderline(line: string): boolean {
  const trimmed = line.trim();
  if (leadingSpaces(line) > 3 || trimmed.length === 0) return false;
  return /^=+$/.test(trimmed) || /^-+$/.test(trimmed);
}

function leadingSpaces(line: string): number {
  let count = 0;
  while (line[count] === ' ') count++;
  return count;
}
