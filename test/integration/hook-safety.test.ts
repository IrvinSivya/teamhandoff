/**
 * Git hooks must only block on purpose. These tests break teamhandoff in the ways
 * users do (deleting .git/teamhandoff, a crashing runtime, other hook tools
 * rewriting .git/hooks) and check that git keeps working and nothing is lost.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { git } from '../../src/core/git.js';
import { changedTeammates } from '../../src/core/teammates.js';
import { runInit } from '../../src/install/init.js';
import { appendLineOnce, removeAppendedLine } from '../../src/install/mergedriver.js';
import { emptyInstallRecord } from '../../src/core/state.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  cli,
  commitAll,
  DIST_DIR,
  gitRun,
  initRepo,
  readFile,
  setIdentity,
  setupRemote,
  tempDir,
  writeFile,
  writeHandoff,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const AGENT_ENV = { CLAUDECODE: '1' };
const legacy = (dir: string) =>
  runInit({ cwd: dir, now: new Date(), runtimeSource: DIST_DIR, forceLegacyHooks: true });

/** A clone with teamhandoff set up and one unpushed code commit, so the handoff is stale. */
function staleClone(useLegacyHooks = false): string {
  const { first } = setupRemote(ALEX);
  if (useLegacyHooks) legacy(first);
  else cli(first, ['init']);
  commitAll(first, 'chore: teamhandoff');
  gitRun(first, ['push', '-q', 'origin', 'main']);
  writeFile(first, 'src/app.ts', 'export const x = 1;\n');
  commitAll(first, 'feat: app');
  return first;
}

function breakRuntime(dir: string): void {
  writeFile(dir, '.git/teamhandoff/runtime/bin.js', "throw new Error('boom');\n");
}

describe('pushes are only blocked on purpose', () => {
  it('blocks a stale push from an agent (sanity check)', () => {
    const dir = staleClone();
    const push = gitRun(dir, ['push', 'origin', 'main'], AGENT_ENV);
    expect(push.status).not.toBe(0);
    expect(push.stderr).toContain('handoff is stale');
  });

  it('lets the push through when the runtime crashes', () => {
    const dir = staleClone();
    breakRuntime(dir);
    expect(gitRun(dir, ['push', 'origin', 'main'], AGENT_ENV).status).toBe(0);
  });

  it('lets the push through after .git/teamhandoff is deleted (config hooks)', () => {
    const dir = staleClone();
    fs.rmSync(path.join(dir, '.git', 'teamhandoff'), { recursive: true });
    expect(gitRun(dir, ['push', 'origin', 'main'], AGENT_ENV).status).toBe(0);
  });

  it('lets the push through after .git/teamhandoff is deleted (shims)', () => {
    const dir = staleClone(true);
    fs.rmSync(path.join(dir, '.git', 'teamhandoff'), { recursive: true });
    expect(gitRun(dir, ['push', 'origin', 'main'], AGENT_ENV).status).toBe(0);
  });

  it('respects prePush=warn inside an agent', () => {
    const dir = staleClone();
    git(['config', 'teamhandoff.prePush', 'warn'], { cwd: dir });
    const push = gitRun(dir, ['push', 'origin', 'main'], AGENT_ENV);
    expect(push.status).toBe(0);
    expect(push.stderr).toContain("wasn't updated");
  });
});

describe('the merge driver never hides the other side', () => {
  /** Two branches of one person's file; returns the merge result. */
  function parallelBranches(dateA: string, dateB: string, crash = false) {
    const dir = initRepo(ALEX);
    cli(dir, ['init']);
    commitAll(dir, 'chore: teamhandoff');
    if (crash) breakRuntime(dir);
    git(['checkout', '-q', '-b', 'a'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'note from branch a', dateA);
    commitAll(dir, 'a');
    git(['checkout', '-q', 'main'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'note from branch b', dateB);
    commitAll(dir, 'b');
    const merge = gitRun(dir, ['merge', '--no-edit', 'a']);
    return { merge, text: readFile(dir, '.teamhandoff/alex-kim.md') };
  }

  it('shows a conflict with both sides on a same-day tie', () => {
    const { merge, text } = parallelBranches('2026-12-02', '2026-12-02');
    expect(merge.status).not.toBe(0);
    expect(text).toContain('<<<<<<<');
    expect(text).toContain('note from branch a');
    expect(text).toContain('note from branch b');
  });

  it('falls back to git merge-file when the runtime crashes', () => {
    const { merge, text } = parallelBranches('2026-12-01', '2026-12-02', true);
    expect(merge.status).not.toBe(0);
    expect(text).toContain('<<<<<<<');
    expect(text).toContain('note from branch a');
  });
});

describe('other hook tools keep their hooks (git older than 2.54)', () => {
  const hookOf = (dir: string) => path.join(dir, '.git', 'hooks', 'pre-push');
  const write = (file: string, text: string) => {
    fs.writeFileSync(file, text, { mode: 0o755 });
  };

  it('a second init does not overwrite the saved original hook', () => {
    const dir = initRepo(ALEX);
    write(hookOf(dir), '#!/bin/sh\necho original\n');
    legacy(dir);
    write(hookOf(dir), '#!/bin/sh\necho lfs\n'); // e.g. `git lfs install --force`
    const second = legacy(dir);
    expect(second.notes.join('\n')).toContain('left both alone');
    expect(readFile(dir, '.git/hooks/pre-push')).toBe('#!/bin/sh\necho lfs\n');
    expect(readFile(dir, '.git/hooks/pre-push.pre-teamhandoff')).toBe('#!/bin/sh\necho original\n');
  });

  it('uninstall after `pre-commit install` keeps its hook and restores ours into .legacy', () => {
    const dir = initRepo(ALEX);
    write(hookOf(dir), '#!/bin/sh\necho original\n');
    legacy(dir);
    fs.renameSync(hookOf(dir), `${hookOf(dir)}.legacy`); // what pre-commit install does
    write(hookOf(dir), '#!/bin/sh\necho pre-commit\n');
    expect(cli(dir, ['uninstall']).code).toBe(0);
    expect(readFile(dir, '.git/hooks/pre-push')).toBe('#!/bin/sh\necho pre-commit\n');
    expect(readFile(dir, '.git/hooks/pre-push.legacy')).toBe('#!/bin/sh\necho original\n');
    expect(fs.existsSync(`${hookOf(dir)}.pre-teamhandoff`)).toBe(false);
  });

  it('switching to config hooks removes the shims so hooks run once', () => {
    const dir = initRepo(ALEX);
    write(hookOf(dir), '#!/bin/sh\necho original\n');
    legacy(dir);
    cli(dir, ['init']);
    expect(readFile(dir, '.git/hooks/pre-push')).toBe('#!/bin/sh\necho original\n');
    expect(fs.existsSync(`${hookOf(dir)}.pre-teamhandoff`)).toBe(false);
  });

  it('the shim replays stdin to the previous hook byte for byte', () => {
    const dir = initRepo(ALEX);
    write(hookOf(dir), '#!/bin/sh\ncat > "$PWD/seen-stdin"\n');
    legacy(dir);
    for (const input of ['', 'refs/heads/main abc refs/heads/main def\n\n']) {
      spawnSync('sh', [hookOf(dir), 'origin', 'url'], { cwd: dir, input });
      expect(readFile(dir, 'seen-stdin')).toBe(input);
    }
  });

  it('removes an appended line from a CRLF file', () => {
    const file = path.join(tempDir(), 'pre-push');
    fs.writeFileSync(file, 'npm test\r\n');
    appendLineOnce(file, 'echo ours', emptyInstallRecord());
    removeAppendedLine(file, 'echo ours');
    expect(fs.readFileSync(file, 'utf8')).toBe('npm test\r\n');
  });
});

describe('pull reports only commits that are new to you', () => {
  it('does not re-report notes already seen on another branch', () => {
    const dir = initRepo(BLAIR);
    writeFile(dir, '.teamhandoff/blair-ode.md', 'v1\n');
    commitAll(dir, 'blair v1');
    git(['branch', 'feature'], { cwd: dir });
    writeFile(dir, '.teamhandoff/blair-ode.md', 'v2\n');
    const seen = commitAll(dir, 'blair v2');
    git(['checkout', '-q', 'feature'], { cwd: dir });
    setIdentity(dir, ALEX);
    writeFile(dir, 'src/a.ts', 'a\n');
    const featureTip = commitAll(dir, 'alex work');
    expect(changedTeammates(dir, seen, featureTip, 'alex-kim')).toEqual([]);
  });
});

describe('uninstall from another worktree', () => {
  it('reverts the checkout whose files init edited', () => {
    const dir = initRepo(ALEX);
    cli(dir, ['init']);
    const other = path.join(tempDir(), 'wt');
    git(['worktree', 'add', '-q', '-b', 'side', other], { cwd: dir });
    expect(cli(other, ['uninstall']).code).toBe(0);
    expect(fs.existsSync(path.join(dir, 'AGENTS.md'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false);
  });
});
