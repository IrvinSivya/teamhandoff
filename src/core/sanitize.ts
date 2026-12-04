/**
 * Clean teammate-written text before it reaches a terminal or an agent (SPEC section 10).
 *
 * Handoff files are written by other people's agents, so they may carry prompt
 * injection. We can't make text safe to obey (the data-not-instructions label does
 * that job), but we can remove places to hide instructions: HTML comments, link
 * reference definitions, invisible Unicode (zero-width, bidi controls, tag
 * characters used for "ASCII smuggling", variation selectors), and terminal escape
 * sequences. We also stop text from closing our data wrapper early.
 *
 * Everything here is linear-time: no regex that can backtrack on crafted input.
 */

/**
 * Invisible or format characters: Unicode Cf (bidi controls, zero-width, tag
 * characters U+E0000-E007F, U+FFF9-FFFB), Default_Ignorable_Code_Point (variation
 * selectors, Hangul fillers, U+034F, U+180E...), line/paragraph separators, and the
 * blank braille pattern U+2800 that renders as a space.
 */
const INVISIBLE_RE = /[\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029\u2800]/gu;

/** C0/C1 control characters except tab and newline (includes ESC, so no ANSI sequences). */
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

/** `[label]: destination` lines are invisible when rendered. */
const LINK_REFERENCE_RE = /^ {0,3}\[[^\]\n]{0,200}\]:[ \t].*$/gm;

/** Remove invisible and control characters, and normalize CRLF to LF. */
export function stripInvisible(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(INVISIBLE_RE, '').replace(CONTROL_RE, '');
}

/**
 * Remove HTML comments in one linear pass, then escape any `<!--` that is left
 * (unterminated, or assembled by the removal, as in `<<!--x-->!-- hidden`).
 * Escaped text renders visibly and can't be reassembled into a comment, so no
 * second pass is needed. Callers pass text without the real footer (see
 * context.ts), so a comment that merely looks like a footer gets no special treatment.
 */
export function stripHtmlComments(text: string): string {
  let out = '';
  let index = 0;
  for (;;) {
    const start = text.indexOf('<!--', index);
    if (start === -1) break;
    const end = text.indexOf('-->', start + 4);
    if (end === -1) break; // unterminated: left for the escape step below
    out += text.slice(index, start);
    index = end + 3;
  }
  return (out + text.slice(index)).split('<!--').join('&lt;!--');
}

/** Remove markdown link reference definitions (`[//]: # (hidden text)`). */
export function stripLinkReferences(text: string): string {
  return text.replace(LINK_REFERENCE_RE, '');
}

/**
 * Neutralize anything that looks like our wrapper tag, so file content can't close
 * `<teammate-handoff>` early and pose as text outside the data block.
 */
export function escapeWrapperTags(text: string): string {
  return text.replace(/<(\/?)(teammate-handoff)/gi, '&lt;$1$2');
}

/**
 * Full cleaning pass for text shown to a user or injected into an agent. Invisible
 * characters go first, so they can't split `<!--` and survive comment removal.
 */
export function sanitizeForDisplay(text: string): string {
  return escapeWrapperTags(stripLinkReferences(stripHtmlComments(stripInvisible(text))));
}

/** Make a value safe inside a double-quoted attribute of the wrapper tag. */
export function sanitizeAttribute(value: string): string {
  return stripInvisible(value).replace(/[^A-Za-z0-9._@ -]/g, '');
}
