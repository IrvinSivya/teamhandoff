/**
 * Parse and serialize a handoff file (SPEC section 5).
 *
 * Layout, top to bottom: a casual human message with no heading, then the sections
 * "## Now", "## Next for you", "## Decisions in force", "## History", then a footer
 * HTML comment on the last non-empty line.
 *
 * The parser is lossless for files with one line-ending style (LF or CRLF):
 * `serialize(parse(text)) === text`, because it keeps raw lines and only recognizes
 * the four known `##` headings outside code fences. Mixed line endings are read
 * correctly and written back with the majority style. A leading BOM is kept. Edits go through the `with*` helpers, which rewrite only
 * the part they change in canonical form. Validation lives in lint.ts, not here.
 */

import { FenceTracker, parseAtxHeading } from './markdown.js';

export type SectionKey = 'now' | 'next' | 'decisions' | 'history';

/** Canonical order of sections in the file. */
export const SECTION_ORDER: readonly SectionKey[] = ['now', 'next', 'decisions', 'history'];

export const SECTION_TITLES: Readonly<Record<SectionKey, string>> = {
  now: 'Now',
  next: 'Next for you',
  decisions: 'Decisions in force',
  history: 'History',
};

/** Current file format version, written into the footer. */
export const FORMAT_VERSION = 1;

/** Default project link in the footer; `npm run launch:owner` fills in the owner at launch. */
export const PROJECT_URL = 'https://github.com/IrvinSivya/teamhandoff';

export interface Footer {
  version: number;
  authorName: string;
  authorEmail: string | null;
  /** GitHub login, used by strict mode to map the file to an account. */
  github: string | null;
  /** Project link, omitted when `teamhandoff.footerLink=false`. */
  link: string | null;
}

export interface Section {
  key: SectionKey;
  /** The raw heading line as it appears in the file. */
  heading: string;
  /** Raw lines after the heading, up to the next recognized heading. */
  body: string[];
}

export interface Handoff {
  eol: '\n' | '\r\n';
  /** True when the file started with a UTF-8 byte order mark (Windows Notepad adds one). */
  bom: boolean;
  /** Lines before the first recognized section: the human message area. */
  preamble: string[];
  sections: Section[];
  footer: Footer | null;
  /** The footer line and every line after it (trailing blanks, final empty string). */
  tail: string[];
}

const FOOTER_RE = /^<!-- teamhandoff v(\d+) \| (.*) -->$/;
const BOM = '\uFEFF';

/** Map a heading title (case-insensitive) to its section key. */
function sectionKeyForTitle(title: string): SectionKey | null {
  const lower = title.toLowerCase();
  for (const key of SECTION_ORDER) {
    if (SECTION_TITLES[key].toLowerCase() === lower) return key;
  }
  return null;
}

/** Parse a handoff file. Never throws; malformed content is reported by lint. */
export function parseHandoff(text: string): Handoff {
  const bom = text.startsWith(BOM);
  const content = bom ? text.slice(BOM.length) : text;
  const lines = content.split(/\r?\n/);
  const crlf = (content.match(/\r\n/g) ?? []).length;
  const eol = crlf > 0 && crlf >= lines.length - 1 - crlf ? '\r\n' : '\n';

  const lastContent = findLastIndex(lines, (line) => line.trim() !== '');
  const footerLine = lastContent >= 0 ? lines[lastContent] : undefined;
  const footer = footerLine === undefined ? null : parseFooter(footerLine);
  // The tail starts at the footer if there is one, otherwise after the last content line.
  const tailStart = footer ? lastContent : lastContent + 1;
  const body = lines.slice(0, tailStart);
  const tail = lines.slice(tailStart);

  const preamble: string[] = [];
  const sections: Section[] = [];
  const fences = new FenceTracker();
  for (const line of body) {
    const current = sections.at(-1);
    const inFence = fences.next(line);
    const heading = inFence ? null : parseAtxHeading(line);
    const key = heading?.level === 2 ? sectionKeyForTitle(heading.title) : null;
    if (key) {
      sections.push({ key, heading: line, body: [] });
    } else if (current) {
      current.body.push(line);
    } else {
      preamble.push(line);
    }
  }
  return { eol, bom, preamble, sections, footer, tail };
}

/** Serialize back to text. Exact inverse of parseHandoff for single-style input. */
export function serializeHandoff(doc: Handoff): string {
  const lines = [
    ...doc.preamble,
    ...doc.sections.flatMap((section) => [section.heading, ...section.body]),
    ...doc.tail,
  ];
  return (doc.bom ? BOM : '') + lines.join(doc.eol);
}

/** Parse a footer line, or return null if it isn't a teamhandoff footer. */
export function parseFooter(line: string): Footer | null {
  const match = FOOTER_RE.exec(line.trim());
  if (!match?.[1] || match[2] === undefined) return null;
  const footer: Footer = {
    version: Number(match[1]),
    authorName: '',
    authorEmail: null,
    github: null,
    link: null,
  };
  for (const part of match[2].split(' | ')) {
    const author = /^author: (.*?)(?: <([^<>]*)>)?$/.exec(part);
    if (author) {
      footer.authorName = author[1] ?? '';
      footer.authorEmail = author[2] ?? null;
    } else if (part.startsWith('github: ')) {
      footer.github = part.slice('github: '.length);
    } else if (/^https?:\/\//.test(part)) {
      footer.link = part;
    }
  }
  return footer.authorName ? footer : null;
}

/** Render a footer line. Strips characters that would break the comment or its fields. */
export function formatFooter(footer: Footer): string {
  const clean = (value: string): string => value.replace(/\||-->|[<>\r\n]/g, ' ').trim();
  const parts = [`teamhandoff v${footer.version}`];
  const email = footer.authorEmail ? ` <${clean(footer.authorEmail)}>` : '';
  parts.push(`author: ${clean(footer.authorName)}${email}`);
  if (footer.github) parts.push(`github: ${clean(footer.github)}`);
  if (footer.link) parts.push(clean(footer.link));
  return `<!-- ${parts.join(' | ')} -->`;
}

/** The human message: preamble lines without leading or trailing blank lines. */
export function getMessage(doc: Handoff): string[] {
  return trimBlankEdges(doc.preamble.map((line) => line.trimEnd()));
}

/** First section with this key, if present. */
export function getSection(doc: Handoff, key: SectionKey): Section | undefined {
  return doc.sections.find((section) => section.key === key);
}

/** Non-blank lines of a section's body (its bullets), or [] if missing. */
export function getItems(doc: Handoff, key: SectionKey): string[] {
  const section = getSection(doc, key);
  if (!section) return [];
  return section.body.map((line) => line.trimEnd()).filter((line) => line.trim() !== '');
}

/** Replace the human message. */
export function withMessage(doc: Handoff, message: readonly string[]): Handoff {
  return { ...doc, preamble: [...trimBlankEdges([...message]), ''] };
}

/** Replace a section's items, inserting the section in canonical order if missing. */
export function withItems(doc: Handoff, key: SectionKey, items: readonly string[]): Handoff {
  const body = [...items, ''];
  const sections = doc.sections.map((section) => ({ ...section, body: [...section.body] }));
  const existing = sections.find((section) => section.key === key);
  if (existing) {
    existing.body = body;
  } else {
    const order = SECTION_ORDER.indexOf(key);
    const insertAt = sections.findIndex((section) => SECTION_ORDER.indexOf(section.key) > order);
    const created: Section = { key, heading: `## ${SECTION_TITLES[key]}`, body };
    if (insertAt === -1) sections.push(created);
    else sections.splice(insertAt, 0, created);
  }
  return { ...doc, sections };
}

/** Replace the footer, keeping a single trailing newline after it. */
export function withFooter(doc: Handoff, footer: Footer): Handoff {
  return { ...doc, footer, tail: [formatFooter(footer), ''] };
}

export interface HandoffContent {
  message: readonly string[];
  now: readonly string[];
  next: readonly string[];
  decisions: readonly string[];
  history: readonly string[];
  footer: Footer;
}

/** Build a canonical handoff file from content. */
export function createHandoff(content: HandoffContent): Handoff {
  let doc: Handoff = { eol: '\n', bom: false, preamble: [], sections: [], footer: null, tail: [] };
  doc = withMessage(doc, content.message);
  for (const key of SECTION_ORDER) doc = withItems(doc, key, content[key]);
  return withFooter(doc, content.footer);
}

function trimBlankEdges(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]?.trim() === '') start++;
  while (end > start && lines[end - 1]?.trim() === '') end--;
  return lines.slice(start, end);
}

function findLastIndex<T>(items: readonly T[], predicate: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item !== undefined && predicate(item)) return i;
  }
  return -1;
}
