/**
 * Clean teammate-written text before it reaches a terminal or an agent (SPEC section 10).
 *
 * Handoff files are written by other people's agents, so they may carry prompt
 * injection. We can't make text safe to obey, but we can remove places to hide
 * instructions (HTML comments, zero-width and bidi control characters, terminal
 * escape sequences) and stop text from closing our data wrapper early.
 */

/** Zero-width characters, bidi controls, and other invisible formatting characters. */
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u061C\uFEFF\u00AD]/g;

/** C0/C1 control characters except tab and newline (includes ESC, so no ANSI sequences). */
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;

/**
 * Remove every HTML comment. Callers pass text without the real footer (the last
 * line, parsed separately), so keeping comments that merely look like a footer
 * would only give injected text a place to hide.
 */
export function stripHtmlComments(text: string): string {
  const withoutClosed = text.replace(/<!--[\s\S]*?-->/g, '');
  // An unterminated comment would hide everything after it in rendered markdown.
  return withoutClosed.replace(/<!--/g, '');
}

/** Remove invisible and control characters. */
export function stripInvisible(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(INVISIBLE_RE, '').replace(CONTROL_RE, '');
}

/**
 * Neutralize anything that looks like our wrapper tag, so file content can't close
 * `<teammate-handoff>` early and pose as text outside the data block.
 */
export function escapeWrapperTags(text: string): string {
  return text.replace(/<(\/?)(teammate-handoff)/gi, '&lt;$1$2');
}

/** Full cleaning pass for text that is shown to a user or injected into an agent. */
export function sanitizeForDisplay(text: string): string {
  return escapeWrapperTags(stripInvisible(stripHtmlComments(text)));
}

/** Make a value safe inside a double-quoted attribute of the wrapper tag. */
export function sanitizeAttribute(value: string): string {
  return stripInvisible(value).replace(/[^A-Za-z0-9._@ -]/g, '');
}
