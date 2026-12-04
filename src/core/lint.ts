/**
 * Deterministic checks for a handoff file (SPEC sections 5 and 9, `lint`).
 *
 * Three severities:
 * - error: the file breaks the format; fix it before committing.
 * - signal: the file is valid but needs maintenance the agent should do now,
 *   e.g. `ROLLUP_NEEDED` (fixable with `lint --fix`) or too many decisions.
 * - warning: worth a look, never fails the run (e.g. a possible secret).
 * `lint` exits 1 when there is any error or signal.
 */
import {
  getItems,
  getMessage,
  parseHandoff,
  serializeHandoff,
  withItems,
  FORMAT_VERSION,
  SECTION_ORDER,
  SECTION_TITLES,
  type Handoff,
  type SectionKey,
} from './format.js';
import {
  countHandoffLines,
  countOldWeekLines,
  parseHistoryLine,
  rollupHistory,
  MAX_HANDOFF_LINES,
  MAX_HISTORY_LINES,
} from './rollup.js';
import { FenceTracker, isSetextUnderline, parseAtxHeading } from './markdown.js';
import { isValidDate } from './rollup.js';
import { findSecrets } from './secrets.js';

export type Severity = 'error' | 'signal' | 'warning';

export interface LintIssue {
  code: string;
  severity: Severity;
  message: string;
  /** 1-based line number, when the issue points at one line. */
  line?: number | undefined;
}

export const LIMITS = {
  totalLines: 150,
  messageLines: 5,
  now: 10,
  next: 10,
  decisions: 25,
  history: MAX_HISTORY_LINES,
} as const;

/** Longest line lint accepts. Longer lines are almost certainly pasted output or an attack. */
export const MAX_LINE_LENGTH = 1000;

/**
 * True for `- YYYY-MM-DD | decision | reason | short-sha` (sha may be `-` before the
 * first commit). Checked by splitting, not one big regex: a regex with repeated
 * `[^|]*` groups backtracks catastrophically on a long crafted line.
 */
export function isDecisionLine(line: string): boolean {
  if (!line.startsWith('- ')) return false;
  const fields = line.slice(2).split(' | ');
  if (fields.length !== 4) return false;
  const [date = '', decision = '', reason = '', sha = ''] = fields;
  return (
    isValidDate(date) &&
    decision.trim() !== '' &&
    reason.trim() !== '' &&
    /^(?:[0-9a-f]{4,64}|-)$/.test(sha)
  );
}

/** Raw HTML that renders invisibly on GitHub, and markdown link reference definitions. */
const HIDDEN_HTML_RE =
  /<(?:details|div|span|p|img|svg|style|picture|source)\b|\bhidden\b\s*(?:=|>)/i;
const LINK_REFERENCE_RE = /^ {0,3}\[[^\]]{0,200}\]:\s/;

export interface LintOptions {
  /** Today's date as YYYY-MM-DD, used for week-age signals. */
  today: string;
}

/** Lint a handoff file's text. */
export function lintHandoff(text: string, options: LintOptions): LintIssue[] {
  const doc = parseHandoff(text);
  return [
    ...checkFooter(doc),
    ...checkMessage(doc),
    ...checkSections(doc),
    ...checkStrayHeadings(doc),
    ...checkLines(doc),
    ...checkCaps(doc, text),
    ...checkDecisions(doc),
    ...checkHistory(doc, options.today),
    ...findSecrets(text).map((finding): LintIssue => ({
      code: 'SECRET_SUSPECT',
      severity: 'warning',
      message: `line looks like it contains a ${finding.kind}; remove it before committing`,
      line: finding.line,
    })),
  ];
}

/** True when the issues should make `lint` exit 1. */
export function hasBlockingIssues(issues: readonly LintIssue[]): boolean {
  return issues.some((issue) => issue.severity !== 'warning');
}

/** Format an issue as one terminal line, e.g. `ROLLUP_NEEDED: history has 14 ... (line 30)`. */
export function formatIssue(issue: LintIssue): string {
  const where = issue.line ? ` (line ${issue.line})` : '';
  return `${issue.code}: ${issue.message}${where}`;
}

/**
 * Apply the fixes lint can make safely by itself: History rollup and the History cap.
 * Returns the original text unchanged when there is nothing to fix.
 */
export function fixHandoff(text: string, options: LintOptions): string {
  const doc = parseHandoff(text);
  if (!doc.sections.some((section) => section.key === 'history')) return text;
  const before = getItems(doc, 'history');
  const after = rollupHistory(before, options.today);
  if (before.join('\n') === after.join('\n')) return text;
  return serializeHandoff(withItems(doc, 'history', after));
}

function checkFooter(doc: Handoff): LintIssue[] {
  if (!doc.footer) {
    return [
      {
        code: 'FOOTER_MISSING',
        severity: 'error',
        message:
          'last line must be the teamhandoff footer comment (<!-- teamhandoff v1 | author: ... -->)',
      },
    ];
  }
  if (doc.footer.version > FORMAT_VERSION) {
    return [
      {
        code: 'FOOTER_VERSION',
        severity: 'warning',
        message: `file uses format v${doc.footer.version}; this teamhandoff knows v${FORMAT_VERSION}. Update teamhandoff.`,
      },
    ];
  }
  return [];
}

function checkMessage(doc: Handoff): LintIssue[] {
  const count = getMessage(doc).length;
  if (count >= 1 && count <= LIMITS.messageLines) return [];
  return [
    {
      code: 'MESSAGE_LENGTH',
      severity: 'error',
      message: `the casual top message must be 1 to ${LIMITS.messageLines} lines (found ${count})`,
      line: 1,
    },
  ];
}

function checkSections(doc: Handoff): LintIssue[] {
  const issues: LintIssue[] = [];
  const seen = new Set<SectionKey>();
  let lastOrder = -1;
  for (const section of doc.sections) {
    const line = sectionHeadingLine(doc, section.key);
    if (seen.has(section.key)) {
      issues.push({
        code: 'SECTION_DUPLICATE',
        severity: 'error',
        message: `"## ${SECTION_TITLES[section.key]}" appears more than once`,
        line,
      });
    }
    const order = SECTION_ORDER.indexOf(section.key);
    if (order < lastOrder) {
      issues.push({
        code: 'SECTION_ORDER',
        severity: 'error',
        message: `sections must be in this order: ${SECTION_ORDER.map((k) => SECTION_TITLES[k]).join(', ')}`,
        line,
      });
    }
    lastOrder = Math.max(lastOrder, order);
    seen.add(section.key);
  }
  for (const key of SECTION_ORDER) {
    if (!seen.has(key)) {
      issues.push({
        code: 'SECTION_MISSING',
        severity: 'error',
        message: `missing section "## ${SECTION_TITLES[key]}"`,
      });
    }
  }
  return issues;
}

/** Headings other than the four known ones would confuse readers and the parser. */
function checkStrayHeadings(doc: Handoff): LintIssue[] {
  const issues: LintIssue[] = [];
  const fences = new FenceTracker();
  let previous = '';
  forEachBodyLine(doc, (line, lineNumber) => {
    const inFence = fences.next(line);
    const atx = inFence ? null : parseAtxHeading(line);
    const setext =
      !inFence && isSetextUnderline(line) && previous.trim() !== '' && !/^\s*[-*+] /.test(previous);
    if (atx || setext) {
      issues.push({
        code: 'UNKNOWN_HEADING',
        severity: 'error',
        message: `unexpected heading "${(atx ? line : previous).trim().slice(0, 80)}"; only Now, Next for you, Decisions in force and History are allowed`,
        line: atx ? lineNumber : lineNumber - 1,
      });
    }
    previous = inFence ? '' : line;
  });
  return issues;
}

/**
 * Per-line checks: overlong lines, and content that is invisible when GitHub renders
 * the file (raw HTML, comments, link reference definitions). Agents read the raw
 * text, so hidden content is a way to show an agent something a reviewer can't see.
 */
function checkLines(doc: Handoff): LintIssue[] {
  const issues: LintIssue[] = [];
  forEachBodyLine(doc, (line, lineNumber) => {
    if (line.length > MAX_LINE_LENGTH) {
      issues.push({
        code: 'LINE_TOO_LONG',
        severity: 'error',
        message: `line is ${line.length} characters (max ${MAX_LINE_LENGTH})`,
        line: lineNumber,
      });
    } else if (line.includes('<!--') || HIDDEN_HTML_RE.test(line) || LINK_REFERENCE_RE.test(line)) {
      issues.push({
        code: 'HIDDEN_CONTENT',
        severity: 'warning',
        message: 'HTML, comments or link definitions are hidden when rendered; write plain text',
        line: lineNumber,
      });
    }
  });
  return issues;
}

function checkCaps(doc: Handoff, text: string): LintIssue[] {
  const issues: LintIssue[] = [];
  const lines = text.split(/\r?\n/);
  const total = lines.at(-1) === '' ? lines.length - 1 : lines.length;
  if (total > LIMITS.totalLines) {
    issues.push({
      code: 'TOO_LONG',
      severity: 'error',
      message: `file has ${total} lines (max ${LIMITS.totalLines})`,
    });
  }
  const caps: [SectionKey, number, string, Severity][] = [
    ['now', LIMITS.now, 'NOW_TOO_LONG', 'error'],
    ['next', LIMITS.next, 'NEXT_TOO_LONG', 'error'],
    ['decisions', LIMITS.decisions, 'DECISIONS_TOO_MANY', 'signal'],
    ['history', LIMITS.history, 'HISTORY_TOO_LONG', 'signal'],
  ];
  for (const [key, max, code, severity] of caps) {
    const count = getItems(doc, key).length;
    if (count > max) {
      const hint =
        key === 'decisions'
          ? '; merge related decisions or retire ones no longer in force'
          : key === 'history'
            ? '; run `teamhandoff lint --fix`'
            : '';
      issues.push({
        code,
        severity,
        message: `"${SECTION_TITLES[key]}" has ${count} lines (max ${max})${hint}`,
        line: sectionHeadingLine(doc, key),
      });
    }
  }
  return issues;
}

function checkDecisions(doc: Handoff): LintIssue[] {
  const issues: LintIssue[] = [];
  forEachItem(doc, 'decisions', (item, line) => {
    if (!isDecisionLine(item)) {
      issues.push({
        code: 'DECISION_FORMAT',
        severity: 'error',
        message: 'decision lines must be "- YYYY-MM-DD | decision | reason | short-sha"',
        line,
      });
    }
  });
  return issues;
}

function checkHistory(doc: Handoff, today: string): LintIssue[] {
  const issues: LintIssue[] = [];
  const entries = getItems(doc, 'history').map(parseHistoryLine);
  forEachItem(doc, 'history', (item, line) => {
    if (parseHistoryLine(item).kind === 'unknown') {
      issues.push({
        code: 'HISTORY_FORMAT',
        severity: 'error',
        message:
          'history lines must be "- YYYY-MM-DD sha | summary", "- YYYY-Www | N handoffs: ..." or "- YYYY-MM | N handoffs: ..."',
        line,
      });
    }
  });
  const handoffLines = countHandoffLines(entries);
  if (handoffLines > MAX_HANDOFF_LINES) {
    issues.push({
      code: 'ROLLUP_NEEDED',
      severity: 'signal',
      message: `history has ${handoffLines} per-handoff lines (max ${MAX_HANDOFF_LINES}); run \`teamhandoff lint --fix\``,
    });
  }
  const oldWeeks = countOldWeekLines(entries, today);
  if (oldWeeks > 0) {
    issues.push({
      code: 'ROLLUP_NEEDED',
      severity: 'signal',
      message: `history has ${oldWeeks} week lines older than 8 weeks; run \`teamhandoff lint --fix\``,
    });
  }
  // Order is checked on per-handoff lines only; week and month lines are placed by rollup.
  const dates = entries.flatMap((entry) => (entry.kind === 'handoff' ? [entry.date] : []));
  if (dates.some((date, i) => i > 0 && date > (dates[i - 1] ?? date))) {
    issues.push({
      code: 'HISTORY_ORDER',
      severity: 'warning',
      message: 'history should be newest first',
    });
  }
  return issues;
}

/** 1-based line number of a section's heading, or undefined if missing. */
function sectionHeadingLine(doc: Handoff, key: SectionKey): number | undefined {
  let line = doc.preamble.length + 1;
  for (const section of doc.sections) {
    if (section.key === key) return line;
    line += 1 + section.body.length;
  }
  return undefined;
}

/** Visit every line of the preamble and section bodies with its 1-based line number. */
function forEachBodyLine(doc: Handoff, visit: (line: string, lineNumber: number) => void): void {
  let lineNumber = 1;
  for (const line of doc.preamble) visit(line, lineNumber++);
  for (const section of doc.sections) {
    lineNumber++; // the heading itself
    for (const line of section.body) visit(line, lineNumber++);
  }
}

/** Visit each non-blank line of the first section with this key. */
function forEachItem(
  doc: Handoff,
  key: SectionKey,
  visit: (item: string, lineNumber: number) => void,
): void {
  const start = sectionHeadingLine(doc, key);
  const section = doc.sections.find((s) => s.key === key);
  if (start === undefined || !section) return;
  section.body.forEach((line, index) => {
    if (line.trim() !== '') visit(line.trimEnd(), start + 1 + index);
  });
}
