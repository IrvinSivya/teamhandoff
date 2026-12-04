/**
 * Pure steps of writing a handoff without the user (SPEC 8.2 step 4):
 * - acceptAgentOutput: turn what a headless agent printed into a valid handoff, or
 *   explain why it can't be used. The agent may rewrite the message, Now and Next;
 *   it may only add to History and Decisions (a decision goes away only with a
 *   REVERSED History line), and its answer is treated as untrusted text.
 * - fallbackHandoff: the "what-only" update from commit subjects, used when no
 *   agent is available or its answer was unusable.
 * Both keep the footer under our control and finish with the deterministic rollup.
 */
import { footerFor, type FooterIdentity } from './edit.js';
import {
  getItems,
  getSection,
  parseHandoff,
  SECTION_ORDER,
  serializeHandoff,
  withFooter,
  withItems,
  withMessage,
} from './format.js';
import { fixHandoff, formatIssue, hasBlockingIssues, lintHandoff } from './lint.js';
import type { CommitInfo } from './prompt.js';
import { parseHistoryLine } from './rollup.js';
import { stripInvisible } from './sanitize.js';

export interface WriteContext {
  today: string;
  headSha: string;
  identity: FooterIdentity;
}

export type Accepted = { ok: true; text: string } | { ok: false; reason: string };

/**
 * Strip what models wrap around a file: a code fence (around the whole answer, or
 * after a lead-in line such as "Here's the file:") and text after our footer line.
 * Anything else is left for lint to judge.
 */
export function extractFile(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').trim();
  const whole = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1\s*$/.exec(text);
  if (whole?.[2] !== undefined) {
    text = whole[2];
  } else if (!/(?:^|\n)## /.test(text.split(/(?:^|\n)(?:`{3,}|~{3,})/)[0] ?? '')) {
    // Not a bare file: use the fenced block that holds a handoff, if there is one.
    for (const match of text.matchAll(
      /(?:^|\n)(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1[ \t]*(?=\n|$)/g,
    )) {
      if (match[2]?.includes('\n## ')) {
        text = match[2];
        break;
      }
    }
  }
  const footerAt = text.lastIndexOf('<!-- teamhandoff v');
  if (footerAt !== -1) {
    const lineEnd = text.indexOf('\n', footerAt);
    if (lineEnd !== -1) text = text.slice(0, lineEnd);
  }
  return `${text.trim()}\n`;
}

export function acceptAgentOutput(raw: string, current: string, ctx: WriteContext): Accepted {
  const doc = parseHandoff(stripInvisible(extractFile(raw)));
  if (getItems(doc, 'history').length === 0 && getItems(doc, 'now').length === 0) {
    return { ok: false, reason: 'the answer was not a handoff file' };
  }
  const old = parseHandoff(current);
  const oldHistory = getItems(old, 'history');
  const before = new Set(oldHistory);
  const added = getItems(doc, 'history').filter((line) => !before.has(line));
  const isReversal = (line: string) => {
    const entry = parseHistoryLine(line);
    return entry.kind === 'handoff' && entry.reversed;
  };
  const reversals = added.filter(isReversal);
  const summaryLine = added.find(
    (line) => parseHistoryLine(line).kind === 'handoff' && !isReversal(line),
  );
  const summary = summaryLine ? parseHistoryLine(summaryLine) : null;
  if (summary?.kind !== 'handoff') {
    return { ok: false, reason: 'the answer added no History line' };
  }

  // The agent never rewrites History (spec change 12): keep every old line as it
  // was and put the new summary (with our date and sha) and any reversals on top.
  let result = withItems(doc, 'history', [
    `- ${ctx.today} ${ctx.headSha} | ${clip(summary.summary, 80)}`,
    ...reversals,
    ...oldHistory,
  ]);
  // A section the agent left out entirely comes back as it was.
  for (const key of SECTION_ORDER) {
    if (!getSection(result, key) && getSection(old, key)) {
      result = withItems(result, key, getItems(old, key));
    }
  }
  // A decision may leave only with a REVERSED line; otherwise put dropped ones back.
  const kept = new Set(getItems(doc, 'decisions'));
  const dropped = getItems(old, 'decisions').filter((line) => !kept.has(line));
  if (dropped.length > reversals.length) {
    result = withItems(result, 'decisions', [...getItems(doc, 'decisions'), ...dropped]);
  }

  const finished = finish(serializeHandoff(withFooter(result, footerFor(ctx.identity))), ctx);
  if (!finished.ok) return finished;
  // Hidden text and secret-looking strings are only warnings for people, but an
  // agent's answer is committed and pushed unseen, so reject any it added.
  const risky = (text: string) =>
    lintHandoff(text, { today: ctx.today }).filter(
      (issue) => issue.code === 'SECRET_SUSPECT' || issue.code === 'HIDDEN_CONTENT',
    ).length;
  if (risky(finished.text) > risky(current)) {
    return { ok: false, reason: 'the answer contained hidden text or something like a secret' };
  }
  return finished;
}

/** What-only update: a one-line message and a History line built from commit subjects. */
export function fallbackHandoff(
  current: string,
  commits: readonly CommitInfo[],
  ctx: WriteContext,
  /** How many commits there are in all, when `commits` was capped. */
  total = commits.length,
): Accepted {
  const count = total;
  const subjects = commits.map((c) => c.subject.trim()).filter(Boolean);
  const noun = count === 1 ? 'commit' : 'commits';
  const message = clip(`(auto) pushed ${String(count)} ${noun}: ${subjects.join('; ')}`, 300);
  const summary = clip(`(auto) ${String(count)} ${noun}: ${subjects[0] ?? ''}`, 80);
  let doc = parseHandoff(current);
  doc = withMessage(doc, [message]);
  doc = withItems(doc, 'history', [
    `- ${ctx.today} ${ctx.headSha} | ${summary}`,
    ...getItems(doc, 'history'),
  ]);
  doc = withFooter(doc, footerFor(ctx.identity));
  return finish(serializeHandoff(doc), ctx);
}

/** Roll up History, then require a lint-clean file. */
function finish(text: string, ctx: WriteContext): Accepted {
  const fixed = fixHandoff(text, { today: ctx.today });
  const issues = lintHandoff(fixed, { today: ctx.today });
  if (hasBlockingIssues(issues)) {
    const first = issues.find((issue) => issue.severity === 'error');
    return { ok: false, reason: `lint: ${first ? formatIssue(first) : 'failed'}` };
  }
  return { ok: true, text: fixed };
}

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 3)}...`;
}
