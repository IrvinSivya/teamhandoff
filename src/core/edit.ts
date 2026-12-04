/**
 * Small, safe edits to a handoff file that the CLI makes on a user's behalf:
 * the starting template, and appending a decision line (`teamhandoff decide`).
 */
import {
  createHandoff,
  getItems,
  parseHandoff,
  serializeHandoff,
  withItems,
  FORMAT_VERSION,
  PROJECT_URL,
  type Footer,
} from './format.js';

/** Today's local date as YYYY-MM-DD (people think in their own day, not UTC). */
export function localDate(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export interface FooterIdentity {
  name: string;
  email: string | null;
  github?: string | null;
  /** False when `teamhandoff.footerLink=false`. */
  includeLink: boolean;
}

export function footerFor(identity: FooterIdentity): Footer {
  return {
    version: FORMAT_VERSION,
    authorName: identity.name,
    authorEmail: identity.email,
    github: identity.github ?? null,
    link: identity.includeLink ? PROJECT_URL : null,
  };
}

/** The file `init` creates for a new author. Valid under lint from the start. */
export function templateHandoff(
  identity: FooterIdentity,
  date: string,
  sha: string | null,
): string {
  return serializeHandoff(
    createHandoff({
      message: ['set up teamhandoff. nothing to hand off yet.'],
      now: ['- Just installed teamhandoff'],
      next: [],
      decisions: [],
      history: [`- ${date}${sha ? ` ${sha}` : ''} | set up teamhandoff`],
      footer: footerFor(identity),
    }),
  );
}

export interface DecisionInput {
  date: string;
  decision: string;
  reason: string;
  /** Short sha of HEAD, or null before the first commit. */
  sha: string | null;
}

/** Collapse whitespace and remove `|` so free text can't break the line format. */
export function cleanField(text: string): string {
  return text.replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
}

/** Format a decision line: `- YYYY-MM-DD | decision | reason | sha`. */
export function formatDecision(input: DecisionInput): string {
  const decision = cleanField(input.decision);
  const reason = cleanField(input.reason);
  if (!decision || !reason) throw new Error('A decision needs both text and a reason (--why).');
  return `- ${input.date} | ${decision} | ${reason} | ${input.sha ?? '-'}`;
}

/** Append a decision line to "Decisions in force", newest last, keeping the rest intact. */
export function appendDecision(text: string, input: DecisionInput): string {
  const doc = parseHandoff(text);
  const items = [...getItems(doc, 'decisions'), formatDecision(input)];
  return serializeHandoff(withItems(doc, 'decisions', items));
}
