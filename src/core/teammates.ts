/**
 * Find teammates' handoff files and how they changed between two commits.
 * Pure git reads: this is the zero-token pull path (SPEC 8.3).
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseHandoff, type Handoff } from './format.js';
import { tryGit } from './git.js';
import {
  authorFromRelPath,
  HANDOFF_DIR,
  handoffRelPath,
  isAgentInstructionFile,
  isOddHandoffPath,
} from './paths.js';

export interface TeammateFile {
  author: string;
  /** Repo-relative path with forward slashes. */
  relPath: string;
  /** Short sha of the last commit that touched the file, or null if uncommitted. */
  sha: string | null;
}

/**
 * Authors whose handoff file was changed by commits that `to` has and `from` doesn't,
 * excluding `self`. Using commits, not a tree diff, matters when the last-seen point
 * came from another branch: switching to an older branch and pulling it must not
 * report notes you already saw as new. With no `from`, every file at `to` counts.
 */
export function changedTeammates(
  root: string,
  from: string | null,
  to: string,
  self: string,
): string[] {
  const args = from
    ? ['log', '--name-only', '--format=', '--no-renames', to, `^${from}`, '--', `${HANDOFF_DIR}/`]
    : ['ls-tree', '-r', '--name-only', to, '--', `${HANDOFF_DIR}/`];
  const out = tryGit(args, { cwd: root });
  if (!out) return [];
  return uniqueAuthors(out.split(/\r?\n/), self);
}

/** Agent instruction files (CLAUDE.md and friends) sitting in the handoff folder. */
export function instructionFilesInWorkTree(root: string): string[] {
  const dir = path.join(root, HANDOFF_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(isAgentInstructionFile).sort();
}

/** Committed paths in the handoff folder, in any letter case, that aren't valid names. */
export function oddHandoffPaths(root: string): string[] {
  // ls-files reads the index (what was just checked out) and understands :(icase).
  const out = tryGit(['ls-files', '-z', '--', `:(icase)${HANDOFF_DIR}/`], { cwd: root });
  if (!out) return [];
  return out
    .split('\0')
    .filter((rel) => rel && isOddHandoffPath(rel))
    .sort();
}

/** All authors with a handoff file in the work tree, excluding `self`. */
export function teammatesInWorkTree(root: string, self: string | null): string[] {
  const dir = path.join(root, HANDOFF_DIR);
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).map((name) => `${HANDOFF_DIR}/${name}`);
  return uniqueAuthors(files, self);
}

/** Parse an author's file as it was at a commit, or null if it didn't exist there. */
export function handoffAt(root: string, rev: string, author: string): Handoff | null {
  const text = tryGit(['show', `${rev}:${handoffRelPath(author)}`], { cwd: root });
  return text === null ? null : parseHandoff(text);
}

/** Short sha of the last commit touching an author's file (from `rev`), or null. */
export function lastCommitFor(root: string, author: string, rev = 'HEAD'): string | null {
  const sha = tryGit(['log', '-1', '--format=%h', rev, '--', handoffRelPath(author)], {
    cwd: root,
  });
  return sha || null;
}

/** True if `rev` names an existing commit. */
export function commitExists(root: string, rev: string): boolean {
  return tryGit(['cat-file', '-e', `${rev}^{commit}`], { cwd: root }) !== null;
}

function uniqueAuthors(paths: readonly string[], self: string | null): string[] {
  const authors = new Set<string>();
  for (const relPath of paths) {
    const author = authorFromRelPath(relPath.trim());
    if (author && author !== self) authors.add(author);
  }
  return [...authors].sort();
}
