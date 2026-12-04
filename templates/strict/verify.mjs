#!/usr/bin/env node
/**
 * teamhandoff strict mode check (SPEC 10, spec change 24), run by
 * .github/workflows/teamhandoff-verify.yml. Installed by `npx teamhandoff init --strict`;
 * plain Node, no dependencies.
 *
 * For every commit in the push or pull request that edited `.teamhandoff/<name>.md`:
 * - GitHub must mark it verified, and the account it is verified for must be the
 *   file's owner. GitHub verifies the committer's signature, so the committer must
 *   be the owner; a commit GitHub made itself (committer `web-flow`, from the web
 *   editor or a squash merge) counts for its author.
 * - The owner is the `github: <login>` in the file's footer as it was BEFORE the
 *   commit, so a commit can't hand someone's file to itself by rewriting the footer.
 *   A file with no login yet (new, or strict mode just turned on) is owned by the
 *   login its commit writes: trust on first use.
 * A merge commit counts as an edit only when its version of a file is neither a
 * parent's version nor git's clean line merge of both sides. Any other file name
 * in the handoff folder, in any letter case, fails: `.teamhandoff/Alex-Kim.md`
 * overwrites `alex-kim.md` on macOS and Windows.
 *
 * This makes tampering visible and blocks it on the protected remote. It can't
 * make a shared repo tamper-proof: anyone with admin rights can turn the check off.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const HANDOFF_DIR = '.teamhandoff/';
const SLUG = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const INSTRUCTION_FILE = /^(?:claude|claude\.local|agents|agents\.override|gemini)\.md$/i;
const ZERO_SHA = /^0+$/;
/** GitHub stops listing a push's commits here. */
const MAX_EVENT_COMMITS = 2048;
/** The account GitHub uses for commits it makes and signs itself. */
const GITHUB_COMMITTER = 'web-flow';
const CHECK_FILES = ['.github/workflows/teamhandoff-verify.yml', '.github/teamhandoff/verify.mjs'];

/** The GitHub login in a handoff file's footer, or null. */
export function footerLogin(text) {
  const lines = text.trimEnd().split(/\r?\n/);
  const footer = lines[lines.length - 1] ?? '';
  if (!footer.startsWith('<!-- teamhandoff v')) return null;
  const match = / \| github: ([A-Za-z0-9](?:[A-Za-z0-9-]{0,38})) /.exec(`${footer.slice(0, -3)} `);
  return match ? match[1] : null;
}

/** True for any path in the handoff folder, in any letter case. */
export function inHandoffFolder(file) {
  return file.toLowerCase().startsWith(HANDOFF_DIR);
}

/** True for a valid handoff file path: `.teamhandoff/<lowercase-slug>.md`. */
export function isHandoffPath(file) {
  if (!file.startsWith(HANDOFF_DIR) || !file.endsWith('.md')) return false;
  const name = file.slice(HANDOFF_DIR.length);
  return SLUG.test(name.slice(0, -3)) && !INSTRUCTION_FILE.test(name);
}

/**
 * Commits to check for this event. Pull requests: base..head. Pushes: before..after
 * when `before` is an ancestor of `after`; after a new branch or a force push, the
 * commits GitHub lists plus everything not on the default branch.
 * `git` has `isAncestor(a, b)` and `exists(rev)`.
 */
export function targetsFromEvent(eventName, event, git) {
  if (eventName === 'pull_request' || eventName === 'pull_request_target') {
    return { ranges: [[event.pull_request.base.sha, event.pull_request.head.sha]], shas: [] };
  }
  const { before, after } = event;
  if (before && !ZERO_SHA.test(before) && git.isAncestor(before, after)) {
    return { ranges: [[before, after]], shas: [] };
  }
  const shas = (event.commits ?? []).map((commit) => commit.id);
  const ranges = [];
  const branch = event.repository?.default_branch;
  const base = branch ? `refs/remotes/origin/${branch}` : null;
  const onDefault = branch !== undefined && event.ref === `refs/heads/${branch}`;
  if (base && !onDefault && git.exists(base)) {
    ranges.push([base, after]);
  } else if (shas.length >= MAX_EVENT_COMMITS) {
    throw new Error('too many commits in one push to check them all');
  }
  return { ranges, shas };
}

/**
 * Check commits. Each is `{ sha, files }`, where `files` are the handoff-folder paths
 * the commit edited. `owner(sha, file)` returns the owner's login (or null);
 * `fetchCommit(sha)` returns GitHub's commit JSON. Returns a list of problems.
 */
export async function check(commits, { owner, fetchCommit }) {
  const problems = [];
  for (const { sha, files } of commits) {
    const short = sha.slice(0, 7);
    const handoffs = [];
    for (const file of files) {
      if (isHandoffPath(file)) handoffs.push(file);
      else
        problems.push(
          `${short} changes ${JSON.stringify(file)}, which isn't a valid handoff file name`,
        );
    }
    if (handoffs.length === 0) continue;
    const api = await fetchCommit(sha);
    const verified = api?.commit?.verification?.verified === true;
    const committer = api?.committer?.login ?? null;
    // GitHub's own commits are signed by GitHub for the person who made them.
    const signer = committer === GITHUB_COMMITTER ? (api?.author?.login ?? null) : committer;
    for (const file of handoffs) {
      const expected = owner(sha, file);
      if (!expected) {
        problems.push(`${short} changed ${file}, whose footer has no "github: <login>" field`);
      } else if (!verified) {
        problems.push(`${short} changed ${file} but GitHub doesn't mark it as verified (signed)`);
      } else if (!signer || signer.toLowerCase() !== expected.toLowerCase()) {
        problems.push(
          `${short} changed ${file} (owner @${expected}) but was signed for @${signer ?? 'unknown'}`,
        );
      }
    }
  }
  return problems;
}

/**
 * Parse `git log --format=%x01%H%x00%P --name-only --diff-merges=combined` output into
 * commits with their parents and the handoff-folder paths they changed. For merges,
 * combined output lists only paths that differ from every parent.
 */
export function parseLog(out) {
  return out
    .split('\u0001')
    .slice(1)
    .map((chunk) => {
      const [header = '', ...lines] = chunk.split('\n');
      const [sha = '', parents = ''] = header.split('\0');
      return {
        sha,
        parents: parents.split(' ').filter(Boolean),
        // git quotes unusual names ("..."); a quoted name in the folder is never valid.
        files: lines
          .map((line) => line.trim())
          .filter((line) => line && inHandoffFolder(line.replace(/^"/, ''))),
      };
    });
}

function git(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

/** git's clean three-way line merge of a file at two parents, or null on conflicts. */
function lineMerge(ours, theirs, file) {
  const base = tryGit(['merge-base', ours, theirs])?.trim() ?? null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamhandoff-'));
  try {
    const write = (name, rev) => {
      const target = path.join(dir, name);
      fs.writeFileSync(target, (rev && tryGit(['show', `${rev}:${file}`])) || '');
      return target;
    };
    const files = [write('ours', ours), write('base', base), write('theirs', theirs)];
    const result = spawnSync('git', ['merge-file', '-p', ...files], { encoding: 'utf8' });
    return result.status === 0 ? result.stdout : null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Paths a merge really edited: not just the clean combination of its two sides. */
function mergeEdits(commit) {
  if (commit.parents.length !== 2) return commit.files;
  const [ours, theirs] = commit.parents;
  return commit.files.filter((file) => {
    const result = tryGit(['show', `${commit.sha}:${file}`]);
    const merged = lineMerge(ours, theirs, file);
    return result === null || merged === null || merged.trimEnd() !== result.trimEnd();
  });
}

function commitsToCheck(targets) {
  const format = ['--format=%x01%H%x00%P', '--name-only', '--no-renames', '--diff-merges=combined'];
  const seen = new Map();
  const add = (commit) => seen.set(commit.sha, commit);
  for (const [from, to] of targets.ranges) {
    parseLog(git(['log', ...format, `${from}..${to}`])).forEach(add);
  }
  for (const sha of targets.shas) {
    if (!seen.has(sha)) parseLog(git(['log', '-1', ...format, sha])).forEach(add);
  }
  return [...seen.values()]
    .map((commit) => ({
      ...commit,
      files: commit.parents.length > 1 ? mergeEdits(commit) : commit.files,
    }))
    .filter((commit) => commit.files.length > 0);
}

async function main() {
  const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const targets = targetsFromEvent(process.env.GITHUB_EVENT_NAME, event, {
    isAncestor: (a, b) => spawnSync('git', ['merge-base', '--is-ancestor', a, b]).status === 0,
    exists: (rev) => tryGit(['rev-parse', '--verify', '-q', `${rev}^{commit}`]) !== null,
  });
  const commits = commitsToCheck(targets);
  const api = process.env.GITHUB_API_URL ?? 'https://api.github.com';
  const problems = await check(commits, {
    owner: (sha, file) => {
      // The owner before this commit (first parent). If the file is new, or had no
      // login yet (strict mode was just turned on), the login this commit writes is
      // trusted on first use.
      const before = tryGit(['show', `${sha}^:${file}`]);
      return footerLogin(before ?? '') ?? footerLogin(tryGit(['show', `${sha}:${file}`]) ?? '');
    },
    fetchCommit: async (sha) => {
      const response = await fetch(`${api}/repos/${process.env.GITHUB_REPOSITORY}/commits/${sha}`, {
        headers: {
          authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
          accept: 'application/vnd.github+json',
        },
      });
      if (!response.ok) throw new Error(`GitHub API ${response.status} for ${sha}`);
      return response.json();
    },
  });
  const changedCheck = targets.ranges.some(([from, to]) =>
    tryGit(['diff', '--name-only', from, to, '--', ...CHECK_FILES])?.trim(),
  );
  if (changedCheck) {
    console.log(
      '::warning::teamhandoff: this change edits the strict-mode check itself; review it carefully.',
    );
  }
  for (const problem of problems) console.log(`::error::teamhandoff: ${problem}`);
  if (problems.length > 0) {
    console.log(
      'Handoff files must be changed only by their owners, in signed commits. See: npx teamhandoff verify',
    );
    process.exitCode = 1;
  } else {
    console.log(
      `teamhandoff: ${commits.length} commit(s) checked, all handoff edits signed by their owners.`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.log(`::error::teamhandoff verify failed: ${error.message}`);
    process.exitCode = 1;
  });
}
