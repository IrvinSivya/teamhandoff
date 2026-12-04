/**
 * Tamper evidence (SPEC 10, spec change 24): flag commits that changed someone's
 * handoff file but were made by someone else.
 *
 * Who may edit `.teamhandoff/<author>.md` is worked out by walking its history
 * oldest first, as a chain of trust:
 * - the commit that first added the file is trusted (its email and name);
 * - a commit is accepted if its author email or name is trusted, if the name or
 *   the email's local part slugifies to <author> (how init picks the file name),
 *   or if the email is the GitHub noreply address of a trusted `github:` login
 *   (squash merges and web edits on GitHub use it);
 * - an accepted commit makes its own email and name trusted, plus the email, name
 *   and login of any footer it writes.
 * A commit that isn't accepted is reported as `edited by <name> <email> in <sha>`,
 * and nothing it writes is trusted, so rewriting someone's footer to your own
 * email doesn't make your later edits look like theirs.
 *
 * Merge commits: the merge driver combines both sides of a handoff file inside
 * whoever's merge commit, so a merge counts as an edit only when its version of
 * the file is none of: a parent's version, our merge driver's result, or git's
 * clean line merge. Paths are matched without regard to case, because on macOS
 * and Windows `.teamhandoff/Alex-Kim.md` overwrites `alex-kim.md` on checkout.
 *
 * This is evidence, not proof: git author fields can be set to anything, and a
 * person with write access can rewrite history. It catches mistakes (a teammate's
 * agent editing the wrong file) and casual sabotage. Strict mode adds GitHub's
 * signature check on the protected remote (src/install/strict.ts).
 *
 * Cost (SPEC 12): this runs on every pull and session start, so the result of a
 * walk is cached per file in the local state folder and later calls only walk the
 * commits added since.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGit, tryGit } from './git.js';
import { parseFooter } from './format.js';
import { CannotMergeError, mergeHandoffs } from './merge.js';
import { handoffRelPath, resolveRepo } from './paths.js';
import { sanitizeForDisplay } from './sanitize.js';
import { slugify } from './user.js';

export interface TamperEdit {
  /** Short sha. */
  sha: string;
  name: string;
  email: string;
}

/** Most edits listed per file before "and N more". */
const MAX_LISTED = 3;
/** Marks the start of each commit in the log output below. */
const COMMIT_MARK = '\u0001';
const CACHE_FILE = 'tamper-cache.json';
const CACHE_VERSION = 1;

/** What a walk knows after a given commit; this is what the cache stores. */
interface WalkState {
  /** Full sha the walk reached. */
  tip: string;
  emails: string[];
  /** Lowercased, trimmed author names. */
  names: string[];
  /** Lowercased GitHub logins from trusted footers. */
  logins: string[];
  /** Flagged edits, oldest first, with full shas for range checks. */
  flagged: (TamperEdit & { full: string })[];
}

interface LogCommit {
  full: string;
  short: string;
  parents: string[];
  name: string;
  email: string;
  dates: string[];
  /** Lines of the -U0 patch (non-merge commits only). */
  patch: string[];
}

/**
 * Commits in `from..to` (all of `to`'s history when `from` is null) that changed
 * the author's file and weren't made by its owner. Newest first.
 */
export function tamperEdits(
  root: string,
  author: string,
  to: string,
  from: string | null = null,
): TamperEdit[] {
  const state = walk(root, author, to);
  if (!state || state.flagged.length === 0) return [];
  const inRange = from ? commitsIn(root, `${from}..${to}`, handoffRelPath(author)) : null;
  return state.flagged
    .filter((edit) => !inRange || inRange.has(edit.full))
    .map(({ sha, name, email }) => ({ sha, name, email }))
    .reverse();
}

/** Display lines for tamper edits, capped, with untrusted names sanitized. */
export function formatTamperWarnings(edits: readonly TamperEdit[]): string[] {
  const lines = edits
    .slice(0, MAX_LISTED)
    .map((edit) => sanitizeForDisplay(`edited by ${edit.name} <${edit.email}> in ${edit.sha}`));
  if (edits.length > MAX_LISTED) {
    lines.push(
      `and ${String(edits.length - MAX_LISTED)} more edits by others (run: npx teamhandoff verify)`,
    );
  }
  return lines;
}

/** Shorthand used by pull, catchup, session start and status. */
export function tamperWarnings(
  root: string,
  author: string,
  to: string,
  from: string | null = null,
): string[] {
  return formatTamperWarnings(tamperEdits(root, author, to, from));
}

/** Pathspec for an author's file in any letter case. */
function icasePathspec(rel: string): string {
  return `:(icase)${rel}`;
}

/** Walk the file's history up to `to`, reusing and updating the cache. */
function walk(root: string, author: string, to: string): WalkState | null {
  const tip = tryGit(['rev-parse', '--verify', '-q', `${to}^{commit}`], { cwd: root });
  if (!tip) return null;
  const rel = handoffRelPath(author);
  const cacheFile = cachePath(root);
  const cache = cacheFile ? readCache(cacheFile) : {};
  const cached = cache[rel];
  if (cached?.tip === tip) return cached;

  // Continue from the cache when `to` builds on it; otherwise walk from the start.
  const resume =
    cached && runGit(['merge-base', '--is-ancestor', cached.tip, tip], { cwd: root }).status === 0
      ? cached
      : null;
  const start: WalkState = resume
    ? { ...resume, flagged: [...resume.flagged] }
    : { tip, emails: [], names: [], logins: [], flagged: [] };
  const commits = readLog(root, resume ? `${resume.tip}..${tip}` : tip, rel);
  const state = applyCommits(root, author, rel, start, commits);
  state.tip = tip;
  if (cacheFile) writeCache(cacheFile, { ...cache, [rel]: state });
  return state;
}

function readLog(root: string, range: string, rel: string): LogCommit[] {
  const out = tryGit(
    [
      'log',
      '--reverse',
      '--topo-order',
      '--full-history',
      '-p',
      '-U0',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      '--no-renames',
      '--no-show-signature',
      `--format=${COMMIT_MARK}%H%x00%h%x00%P%x00%an%x00%ae%x00%cs%x00%as`,
      range,
      '--',
      icasePathspec(rel),
    ],
    { cwd: root },
  );
  if (!out) return [];
  // Split only where the mark starts a line: diff lines from the file itself always
  // start with "+", "-" or a space, so file content can't fake a commit boundary.
  return `\n${out}`
    .split(`\n${COMMIT_MARK}`)
    .slice(1)
    .map((chunk) => {
      const [header = '', ...patch] = chunk.split(/\r?\n/);
      const [full = '', short = '', parents = '', name = '', email = '', cs = '', as = ''] =
        header.split('\0');
      return {
        full,
        short,
        parents: parents.split(' ').filter(Boolean),
        name,
        email,
        dates: [...new Set([cs, as].filter(Boolean))],
        patch,
      };
    });
}

function applyCommits(
  root: string,
  author: string,
  rel: string,
  state: WalkState,
  commits: readonly LogCommit[],
): WalkState {
  const emails = new Set(state.emails);
  const names = new Set(state.names);
  const logins = new Set(state.logins);
  const flagged = state.flagged;
  const merges = commits.filter((commit) => commit.parents.length > 1);
  const mergeTouched = mergesThatEdit(root, rel, merges);

  const isTrusted = (name: string, email: string): boolean => {
    const lowerEmail = email.toLowerCase();
    const noreply = /^(?:\d+\+)?([a-z0-9-]+)@users\.noreply\.github\.com$/.exec(lowerEmail);
    return (
      emails.has(lowerEmail) ||
      names.has(normalizeName(name)) ||
      slugify(name) === author ||
      slugify(lowerEmail.split('@')[0] ?? '') === author ||
      (noreply?.[1] !== undefined && logins.has(noreply[1]))
    );
  };
  const trust = (name: string, email: string, footerLines: readonly string[]): void => {
    if (email) emails.add(email.toLowerCase());
    if (name.trim()) names.add(normalizeName(name));
    for (const line of footerLines) {
      const footer = parseFooter(line);
      if (!footer) continue;
      if (footer.authorEmail) emails.add(footer.authorEmail.toLowerCase());
      if (footer.authorName.trim()) names.add(normalizeName(footer.authorName));
      if (footer.github) logins.add(footer.github.toLowerCase());
    }
  };

  for (const commit of commits) {
    let footerLines: string[];
    if (commit.parents.length > 1) {
      if (!mergeTouched.has(commit.full)) continue;
      // The merge's own version of the file is what it "wrote".
      const text = tryGit(['show', `${commit.full}:${rel}`], { cwd: root }) ?? '';
      footerLines = text.split(/\r?\n/).filter((line) => line.startsWith('<!-- teamhandoff'));
    } else {
      footerLines = commit.patch
        .filter((line) => line.startsWith('+<!-- teamhandoff'))
        .map((line) => line.slice(1));
    }
    const first = emails.size === 0 && names.size === 0 && flagged.length === 0;
    if (first || isTrusted(commit.name, commit.email)) {
      trust(commit.name, commit.email, footerLines);
    } else {
      flagged.push({
        sha: commit.short,
        full: commit.full,
        name: commit.name,
        email: commit.email,
      });
    }
  }
  return {
    tip: state.tip,
    emails: [...emails],
    names: [...names],
    logins: [...logins],
    flagged,
  };
}

function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Merges whose version of the file is a real edit: it differs from every parent's
 * version and from what merging the parents would give. One `cat-file` call
 * covers the common case (the merge kept one side).
 */
function mergesThatEdit(root: string, rel: string, merges: readonly LogCommit[]): Set<string> {
  if (merges.length === 0) return new Set();
  const query = merges.flatMap((merge) =>
    [merge.full, ...merge.parents].map((rev) => `${rev}:${rel}`),
  );
  const out = runGit(['cat-file', '--batch-check=%(objectname)'], {
    cwd: root,
    input: `${query.join('\n')}\n`,
  });
  // "missing" lines keep the order, so a missing file is its own distinct value.
  const ids = out.stdout.split(/\r?\n/);
  const edits = new Set<string>();
  let index = 0;
  for (const merge of merges) {
    const [result = '', ...parents] = ids.slice(index, index + 1 + merge.parents.length);
    index += 1 + merge.parents.length;
    if (parents.includes(result)) continue;
    if (!isPlainMerge(root, rel, merge)) edits.add(merge.full);
  }
  return edits;
}

/** True if the merge's file equals our merge driver's or git's clean line merge. */
function isPlainMerge(root: string, rel: string, merge: LogCommit): boolean {
  if (merge.parents.length !== 2) return false;
  const [ours = '', theirs = ''] = merge.parents;
  const show = (rev: string): string => tryGit(['show', `${rev}:${rel}`], { cwd: root }) ?? '';
  const result = show(merge.full);
  const base = tryGit(['merge-base', ours, theirs], { cwd: root });
  const texts = { base: base ? show(base) : '', ours: show(ours), theirs: show(theirs) };
  const same = (candidate: string | null): boolean =>
    candidate !== null && candidate.trimEnd() === result.trimEnd();
  for (const date of merge.dates) {
    try {
      if (same(mergeHandoffs(texts.base, texts.ours, texts.theirs, date))) return true;
    } catch (error) {
      if (!(error instanceof CannotMergeError)) throw error;
    }
  }
  return same(lineMerge(root, texts.base, texts.ours, texts.theirs));
}

/** git's clean three-way line merge of three texts, or null on conflicts. */
function lineMerge(root: string, base: string, ours: string, theirs: string): string | null {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamhandoff-merge-'));
  try {
    const files = {
      ours: path.join(dir, 'ours'),
      base: path.join(dir, 'base'),
      theirs: path.join(dir, 'theirs'),
    };
    fs.writeFileSync(files.ours, ours);
    fs.writeFileSync(files.base, base);
    fs.writeFileSync(files.theirs, theirs);
    const result = runGit(['merge-file', '-p', files.ours, files.base, files.theirs], {
      cwd: root,
    });
    return result.status === 0 ? result.stdout : null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Full shas of the commits in a range that touched a path, merges included. */
function commitsIn(root: string, range: string, rel: string): Set<string> {
  const out = tryGit(['log', '--full-history', '--format=%H', range, '--', icasePathspec(rel)], {
    cwd: root,
  });
  return new Set((out ?? '').split(/\r?\n/).filter(Boolean));
}

const stateDirs = new Map<string, string | null>();

function cachePath(root: string): string | null {
  if (!stateDirs.has(root)) {
    try {
      stateDirs.set(root, resolveRepo(root).stateDir);
    } catch {
      stateDirs.set(root, null);
    }
  }
  const dir = stateDirs.get(root);
  return dir ? path.join(dir, CACHE_FILE) : null;
}

/** The cache, or {} when it is missing, unreadable or from another version. */
function readCache(file: string): Record<string, WalkState> {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      version?: unknown;
      files?: Record<string, unknown>;
    };
    if (raw.version !== CACHE_VERSION || typeof raw.files !== 'object') return {};
    const files: Record<string, WalkState> = {};
    for (const [rel, value] of Object.entries(raw.files)) {
      if (isWalkState(value)) files[rel] = value;
    }
    return files;
  } catch {
    return {};
  }
}

function isWalkState(value: unknown): value is WalkState {
  const v = value as Partial<WalkState> | null;
  const strings = (list: unknown): boolean =>
    Array.isArray(list) && list.every((item) => typeof item === 'string');
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof v.tip === 'string' &&
    /^[0-9a-f]{40,64}$/.test(v.tip) &&
    strings(v.emails) &&
    strings(v.names) &&
    strings(v.logins) &&
    Array.isArray(v.flagged) &&
    v.flagged.every(
      (edit) =>
        typeof edit.sha === 'string' &&
        typeof edit.full === 'string' &&
        typeof edit.name === 'string' &&
        typeof edit.email === 'string',
    )
  );
}

/** Best effort: a failed write only means the next call walks again. */
function writeCache(file: string, files: Record<string, WalkState>): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.${String(process.pid)}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify({ version: CACHE_VERSION, files })}\n`);
    fs.renameSync(temp, file);
  } catch {
    // ignore
  }
}
