/**
 * Is the user's handoff stale for a push? (SPEC 8.1 step 1)
 *
 * Stale means: at least one commit in the push range, authored by the user,
 * changes files outside `.teamhandoff/` and is newer than the last commit that
 * touched the user's own handoff file. Merge commits and teammates' commits don't
 * count: they aren't this user's work to describe.
 */
import { git, isZeroSha, tryGit } from './git.js';
import { HANDOFF_DIR } from './paths.js';

export interface PushRef {
  localRef: string;
  localSha: string;
  remoteRef: string;
  remoteSha: string;
}

export interface StalenessResult {
  stale: boolean;
  /** Short shas of the user's code commits not covered by a handoff update. */
  uncovered: string[];
  /** Full shas of the pushed tips that have uncovered commits. */
  tips: string[];
}

/** Parse git pre-push stdin: `<local-ref> <local-sha> <remote-ref> <remote-sha>` per line. */
export function parsePrePushInput(stdin: string): PushRef[] {
  return stdin
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length === 4)
    .map(([localRef = '', localSha = '', remoteRef = '', remoteSha = '']) => ({
      localRef,
      localSha,
      remoteRef,
      remoteSha,
    }));
}

/**
 * Check one range. `base` is the remote sha (null when the remote branch is new,
 * in which case everything not already on any remote counts).
 */
export function checkStaleness(
  root: string,
  tip: string,
  base: string | null,
  handoffRel: string,
  email: string | null,
): StalenessResult {
  const lastHandoff = tryGit(['log', '-1', '--format=%H', tip, '--', handoffRel], { cwd: root });
  // Commits reachable from the tip, minus everything the last handoff commit already
  // covers, minus everything the remote already has. `--not` flips every rev after
  // it, so it must come last.
  const revs = [tip];
  if (lastHandoff) revs.push(`^${lastHandoff}`);
  if (base) revs.push(`^${base}`);
  else revs.push('--not', '--remotes');
  const out = git(
    ['log', '--no-merges', '--format=%h %ae', ...revs, '--', '.', `:(exclude)${HANDOFF_DIR}/`],
    { cwd: root },
  );
  const wanted = email?.toLowerCase() ?? null;
  const uncovered = out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split(' '))
    .filter(([, author]) => wanted === null || author?.toLowerCase() === wanted)
    .map(([sha]) => sha ?? '');
  return { stale: uncovered.length > 0, uncovered, tips: uncovered.length > 0 ? [tip] : [] };
}

/** Staleness for every ref in a push. Deletions are skipped. */
export function checkPush(
  root: string,
  refs: readonly PushRef[],
  handoffRel: string,
  email: string | null,
): StalenessResult {
  const uncovered = new Set<string>();
  const tips = new Set<string>();
  for (const ref of refs) {
    if (isZeroSha(ref.localSha)) continue; // branch deletion
    const base =
      isZeroSha(ref.remoteSha) || !commitKnown(root, ref.remoteSha) ? null : ref.remoteSha;
    const result = checkStaleness(root, ref.localSha, base, handoffRel, email);
    for (const sha of result.uncovered) uncovered.add(sha);
    for (const tip of result.tips) tips.add(tip);
  }
  return { stale: uncovered.size > 0, uncovered: [...uncovered], tips: [...tips] };
}

/** Staleness of HEAD against its upstream (or against all remotes if there is none). */
export function checkHead(root: string, handoffRel: string, email: string | null): StalenessResult {
  const head = tryGit(['rev-parse', 'HEAD'], { cwd: root });
  if (!head) return { stale: false, uncovered: [], tips: [] };
  const upstream = tryGit(['rev-parse', '--verify', '-q', '@{upstream}'], { cwd: root });
  return checkStaleness(root, head, upstream, handoffRel, email);
}

/** The remote sha may be unknown locally if the user hasn't fetched; then treat as new. */
function commitKnown(root: string, sha: string): boolean {
  return tryGit(['cat-file', '-e', `${sha}^{commit}`], { cwd: root }) !== null;
}
