/**
 * The current user's view of a repo: paths, identity and their own handoff file.
 * Most commands start by opening a workspace.
 */
import { gitConfig, tryGit } from './git.js';
import { handoffAbsPath, handoffRelPath, resolveRepo, type RepoPaths } from './paths.js';
import { resolveUser, type ResolvedUser } from './user.js';
import type { FooterIdentity } from './edit.js';

export interface Workspace {
  repo: RepoPaths;
  user: ResolvedUser;
  /** Absolute path of the user's own handoff file. */
  handoffFile: string;
  /** Repo-relative path with forward slashes, for git pathspecs. */
  handoffRel: string;
}

/** Open the workspace for `cwd`; pass `repo` when it's already resolved. */
export function openWorkspace(cwd: string, repo: RepoPaths = resolveRepo(cwd)): Workspace {
  const user = resolveUser(repo.root);
  return {
    repo,
    user,
    handoffFile: handoffAbsPath(repo.root, user.slug),
    handoffRel: handoffRelPath(user.slug),
  };
}

/** Short sha of HEAD, or null in a repo with no commits yet. */
export function shortHead(cwd: string): string | null {
  return tryGit(['rev-parse', '--short=7', 'HEAD'], { cwd });
}

/** Full sha of HEAD, or null in a repo with no commits yet. */
export function fullHead(cwd: string): string | null {
  return tryGit(['rev-parse', 'HEAD'], { cwd });
}

/** Footer identity from git config (`teamhandoff.github`, `teamhandoff.footerLink`). */
export function footerIdentity(cwd: string, user: ResolvedUser): FooterIdentity {
  return {
    name: user.name ?? user.slug,
    email: user.email,
    github: gitConfig('teamhandoff.github', cwd),
    includeLink: gitConfig('teamhandoff.footerLink', cwd) !== 'false',
  };
}
