/**
 * Resolve the `<git-username>` slug that names a person's handoff file (SPEC section 4).
 *
 * Order: `git config teamhandoff.user`, then slugified `user.name`, then the local
 * part of `user.email`. Slugs are lowercase `[a-z0-9-]` so they are safe as file
 * names on every OS and in git pathspecs.
 */
import { UserError } from './errors.js';
import { gitConfig } from './git.js';

export type UserSource = 'teamhandoff.user' | 'user.name' | 'user.email';

export interface ResolvedUser {
  slug: string;
  source: UserSource;
  /** Display name from git config, used in the footer. */
  name: string | null;
  email: string | null;
}

const MAX_SLUG_LENGTH = 40;

/**
 * Names that are unusable as file names on Windows, or that other tools put in
 * handoff-style folders. Compared case-insensitively because macOS and Windows
 * file systems ignore case.
 */
const RESERVED_SLUGS = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com0',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt0',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
  'readme',
  // Agent instruction files. On case-insensitive file systems `.teamhandoff/claude.md`
  // IS `CLAUDE.md`, which Claude Code loads as instructions, not data.
  'claude',
  'agents',
  'gemini',
  'handoff',
  'template',
  'index',
]);

/** Turn any display name into a slug: "Irvin Sivya" -> "irvin-sivya", "José" -> "jose". */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '') // strip combining accents left by NFKD
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

/** Returns an error message for an invalid slug, or null when it is fine. */
export function validateSlug(slug: string): string | null {
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(slug)) {
    return `"${slug}" must be lowercase letters, digits and dashes, starting and ending with a letter or digit`;
  }
  if (slug.length > MAX_SLUG_LENGTH)
    return `"${slug}" is longer than ${MAX_SLUG_LENGTH} characters`;
  if (RESERVED_SLUGS.has(slug)) return `"${slug}" is a reserved name; set another with --user`;
  return null;
}

/**
 * Resolve the current user's slug from git config. An explicit but invalid
 * `teamhandoff.user` is an error rather than silently falling back, so nobody ends
 * up writing to a file they didn't choose.
 */
export function resolveUser(cwd: string): ResolvedUser {
  const name = gitConfig('user.name', cwd);
  const email = gitConfig('user.email', cwd);
  const override = gitConfig('teamhandoff.user', cwd);
  if (override !== null) {
    const problem = validateSlug(override);
    if (problem) throw new UserError(`git config teamhandoff.user: ${problem}`);
    return { slug: override, source: 'teamhandoff.user', name, email };
  }
  const candidates: [UserSource, string | null][] = [
    ['user.name', name ? slugify(name) : null],
    ['user.email', email ? slugify(email.split('@')[0] ?? '') : null],
  ];
  for (const [source, slug] of candidates) {
    if (slug && validateSlug(slug) === null) return { slug, source, name, email };
  }
  throw new UserError(
    'Could not work out your handoff name. Set one with: git config teamhandoff.user <name>',
  );
}
