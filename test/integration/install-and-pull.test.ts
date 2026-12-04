/**
 * End-to-end tests in real temp repos with two identities and a bare remote:
 * init/uninstall, the pull flow, pre-push staleness and the merge driver.
 * The built CLI (dist/) is spawned exactly as users and git hooks run it.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { git } from '../../src/core/git.js';
import { readState } from '../../src/core/state.js';
import { runInit } from '../../src/install/init.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  cloneAs,
  commitAll,
  DIST_DIR,
  gitRun,
  initRepo,
  readFile,
  setupRemote,
  writeFile,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const BIN = path.join(DIST_DIR, 'bin.js');

/** Run the built CLI in a directory. */
function cli(dir: string, args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Hash of every file in the work tree (excluding .git) plus local git config. */
function snapshot(dir: string): string {
  const hash = crypto.createHash('sha256');
  const walk = (rel: string): void => {
    for (const entry of fs
      .readdirSync(path.join(dir, rel), { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const child = path.join(rel, entry.name);
      if (child === '.git') continue;
      if (entry.isDirectory()) walk(child);
      else hash.update(child).update(fs.readFileSync(path.join(dir, child)));
    }
  };
  walk('');
  hash.update(git(['config', '--local', '--list'], { cwd: dir }));
  return hash.digest('hex');
}

/** Write a realistic handoff for the current user and commit it. */
function writeHandoff(dir: string, slug: string, message: string, date = '2026-12-02'): void {
  const file = `.teamhandoff/${slug}.md`;
  const text = readFile(dir, file)
    .replace(/^[^\n]*\n/, `${message}\n`)
    .replace('## Next for you\n', '## Next for you\n- [ ] Wire SettingsForm to the API\n')
    .replace('## History\n', `## History\n- ${date} | ${message.slice(0, 30)}\n`);
  writeFile(dir, file, text);
}

describe('init', () => {
  it('sets up a fresh repo and is idempotent', () => {
    const dir = initRepo(ALEX);
    const first = cli(dir, ['init']);
    expect(first.code).toBe(0);
    expect(first.stdout).toContain('created .teamhandoff/alex-kim.md');
    expect(first.stdout).toContain('Teammates run `npx teamhandoff init` once after cloning.');
    expect(readFile(dir, 'CLAUDE.md')).toBe('@AGENTS.md\n');
    expect(readFile(dir, 'AGENTS.md')).toContain('<!-- teamhandoff:start -->');
    expect(git(['config', '--local', 'hook.teamhandoff-pre-push.event'], { cwd: dir })).toBe(
      'pre-push',
    );
    expect(gitRun(dir, ['config', '--local', '--get', 'core.hooksPath']).status).toBe(1);
  }, 30_000);

  it('a second run changes nothing', () => {
    const dir = initRepo(ALEX);
    cli(dir, ['init']);
    const before = snapshot(dir);
    expect(cli(dir, ['init']).code).toBe(0);
    expect(snapshot(dir)).toBe(before);
  });

  it('refuses foreign .teamhandoff/ content and touches nothing', () => {
    const dir = initRepo(ALEX);
    writeFile(dir, '.teamhandoff/config.toml', 'language = "en"\n');
    const result = cli(dir, ['init']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('config.toml is not named <name>.md');
    expect(fs.existsSync(path.join(dir, 'AGENTS.md'))).toBe(false);
  });

  it('refuses when the handoff path is gitignored', () => {
    const dir = initRepo(ALEX);
    writeFile(dir, '.gitignore', '.teamhandoff/\n');
    const result = cli(dir, ['init']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('ignored by git');
  });

  it('rejects an invalid --user', () => {
    const dir = initRepo(ALEX);
    expect(cli(dir, ['init', '--user', 'Bad Name']).code).toBe(2);
  });
});

describe('uninstall restores AGENTS.md and CLAUDE.md byte-identical', () => {
  const cases: Record<string, Record<string, string>> = {
    'both absent': {},
    'both present': { 'AGENTS.md': '# Agents\n\nBe nice.\n', 'CLAUDE.md': '# Claude\nUse pnpm.\n' },
    'CLAUDE.md already imports': { 'AGENTS.md': '# A\n', 'CLAUDE.md': 'intro\n@AGENTS.md\n' },
    'CRLF files without final newline': { 'AGENTS.md': '# A\r\nline', 'CLAUDE.md': '# C\r\nrule' },
  };
  for (const [name, files] of Object.entries(cases)) {
    it(name, () => {
      const dir = initRepo(ALEX);
      for (const [file, text] of Object.entries(files)) writeFile(dir, file, text);
      expect(cli(dir, ['init']).code).toBe(0);
      expect(cli(dir, ['uninstall']).code).toBe(0);
      for (const file of ['AGENTS.md', 'CLAUDE.md']) {
        const expected = files[file];
        if (expected === undefined) expect(fs.existsSync(path.join(dir, file))).toBe(false);
        else expect(readFile(dir, file)).toBe(expected);
      }
      expect(gitRun(dir, ['config', '--local', '--get-regexp', 'teamhandoff']).stdout).toBe('');
      expect(fs.existsSync(path.join(dir, '.git', 'teamhandoff'))).toBe(false);
      expect(fs.existsSync(path.join(dir, '.teamhandoff/alex-kim.md'))).toBe(true);
    });
  }

  it('leaves a block a teammate committed earlier', () => {
    const { remote, first } = setupRemote(ALEX);
    cli(first, ['init']);
    commitAll(first, 'chore: teamhandoff');
    git(['push', '-q'], { cwd: first });
    const blair = cloneAs(remote, BLAIR);
    const agentsBefore = readFile(blair, 'AGENTS.md');
    cli(blair, ['init']);
    cli(blair, ['uninstall']);
    expect(readFile(blair, 'AGENTS.md')).toBe(agentsBefore);
  });
});

describe('pull flow', () => {
  /** Alex and Blair both set up; returns their clones. */
  function team(): { remote: string; alex: string; blair: string } {
    const { remote, first: alex } = setupRemote(ALEX);
    cli(alex, ['init']);
    commitAll(alex, 'chore: set up teamhandoff');
    git(['push', '-q'], { cwd: alex });
    const blair = cloneAs(remote, BLAIR);
    cli(blair, ['init']);
    return { remote, alex, blair };
  }

  function alexPushesHandoff(alex: string, message: string): void {
    writeFile(alex, 'src/app.ts', `export const v = ${Date.now()};\n`);
    writeHandoff(alex, 'alex-kim', message);
    commitAll(alex, 'feat: settings form');
    expect(gitRun(alex, ['push', '-q']).status).toBe(0);
  }

  it('prints the teammate message on a merge pull and marks it pending', () => {
    const { alex, blair } = team();
    alexPushesHandoff(alex, 'yo, swapped prisma for drizzle. do the settings page next');
    const pull = gitRun(blair, ['pull', '--no-rebase']);
    expect(pull.status).toBe(0);
    expect(pull.stdout + pull.stderr).toContain('alex-kim');
    expect(pull.stdout + pull.stderr).toContain('swapped prisma for drizzle');
    expect(readState(path.join(blair, '.git', 'teamhandoff')).pending).toEqual(['alex-kim']);
  });

  it('works for a fast-forward pull --rebase', () => {
    const { alex, blair } = team();
    alexPushesHandoff(alex, 'ff rebase message');
    const pull = gitRun(blair, ['pull', '--rebase']);
    expect(pull.stdout + pull.stderr).toContain('ff rebase message');
  });

  it('works for a diverged pull --rebase', () => {
    const { alex, blair } = team();
    alexPushesHandoff(alex, 'diverged rebase message');
    writeFile(blair, 'other.txt', 'blair work\n');
    commitAll(blair, 'feat: blair work');
    const pull = gitRun(blair, ['pull', '--rebase']);
    expect(pull.status).toBe(0);
    expect(pull.stdout + pull.stderr).toContain('diverged rebase message');
  });

  it('prints nothing on a conflicted merge; catchup shows it later', () => {
    const { alex, blair } = team();
    writeFile(alex, 'README.md', 'alex version\n');
    alexPushesHandoff(alex, 'conflict case message');
    writeFile(blair, 'README.md', 'blair version\n');
    commitAll(blair, 'docs: blair readme');
    const pull = gitRun(blair, ['pull', '--no-rebase']);
    expect(pull.status).not.toBe(0);
    expect(pull.stdout + pull.stderr).not.toContain('conflict case message');
    writeFile(blair, 'README.md', 'merged\n');
    commitAll(blair, 'merge');
    expect(cli(blair, ['catchup']).stdout).toContain('conflict case message');
  });

  it('prints nothing when only your own file changed', () => {
    const { remote, alex } = team();
    const alex2 = cloneAs(remote, ALEX);
    cli(alex2, ['init']);
    alexPushesHandoff(alex, 'my own note');
    const pull = gitRun(alex2, ['pull', '--no-rebase']);
    expect(pull.stdout + pull.stderr).not.toContain('my own note');
  });
});

describe('pre-push', () => {
  function staleRepo(): string {
    const { first } = setupRemote(ALEX);
    cli(first, ['init']);
    commitAll(first, 'chore: teamhandoff');
    git(['push', '-q'], { cwd: first });
    writeFile(first, 'src/code.ts', 'export {};\n');
    commitAll(first, 'feat: code without handoff');
    return first;
  }

  it('warn mode lets a stale push through with a warning', () => {
    const dir = staleRepo();
    git(['config', 'teamhandoff.prePush', 'warn'], { cwd: dir });
    const push = gitRun(dir, ['push']);
    expect(push.status).toBe(0);
    expect(push.stderr).toContain("wasn't updated for 1 commit(s)");
  });

  it('inside an agent, a stale push is blocked with the update instructions', () => {
    const dir = staleRepo();
    const push = gitRun(dir, ['push'], { CLAUDECODE: '1' });
    expect(push.status).not.toBe(0);
    expect(push.stderr).toContain('Update .teamhandoff/alex-kim.md (message, Now, Next for you');
  });

  it('TEAMHANDOFF_SKIP=1 and fresh pushes pass silently', () => {
    const dir = staleRepo();
    expect(gitRun(dir, ['push'], { CLAUDECODE: '1', TEAMHANDOFF_SKIP: '1' }).status).toBe(0);
    writeFile(dir, 'src/more.ts', 'export {};\n');
    writeHandoff(dir, 'alex-kim', 'updated note');
    commitAll(dir, 'feat: more with handoff');
    const push = gitRun(dir, ['push'], { CLAUDECODE: '1' });
    expect(push.status).toBe(0);
    expect(push.stderr).not.toContain('teamhandoff');
  });

  it('check --staleness exits 3 when stale and 0 when fresh', () => {
    const dir = staleRepo();
    expect(cli(dir, ['check', '--staleness']).code).toBe(3);
    writeHandoff(dir, 'alex-kim', 'covered now');
    commitAll(dir, 'docs: handoff');
    expect(cli(dir, ['check', '--staleness']).code).toBe(0);
  });
});

describe('legacy hooks (git < 2.54 path)', () => {
  it('chains an existing hook and restores it on uninstall', () => {
    const dir = initRepo(ALEX);
    const hook = path.join(dir, '.git', 'hooks', 'post-merge');
    const original = '#!/bin/sh\necho previous-hook-ran >> "$(git rev-parse --git-dir)/marker"\n';
    fs.writeFileSync(hook, original, { mode: 0o755 });
    runInit({ cwd: dir, now: new Date(), runtimeSource: DIST_DIR, forceLegacyHooks: true });
    expect(fs.readFileSync(hook, 'utf8')).toContain('teamhandoff hook shim');
    const result = spawnSync('sh', [hook, '0'], { cwd: dir, encoding: 'utf8' });
    expect(result.status).toBe(0);
    expect(fs.readFileSync(path.join(dir, '.git', 'marker'), 'utf8')).toContain(
      'previous-hook-ran',
    );
    cli(dir, ['uninstall']);
    expect(fs.readFileSync(hook, 'utf8')).toBe(original);
  });

  it('appends one guarded line to husky hooks', () => {
    const dir = initRepo(ALEX);
    writeFile(dir, '.husky/pre-push', 'npm test\n');
    runInit({ cwd: dir, now: new Date(), runtimeSource: DIST_DIR, forceLegacyHooks: true });
    const text = readFile(dir, '.husky/pre-push');
    expect(text.startsWith('npm test\n')).toBe(true);
    expect(text).toContain('if [ -f "$th" ]; then sh "$th" pre-push "$@"; fi # teamhandoff');
    cli(dir, ['uninstall']);
    expect(readFile(dir, '.husky/pre-push')).toBe('npm test\n');
    expect(fs.existsSync(path.join(dir, '.husky/post-merge'))).toBe(false);
  });
});

describe('merge driver', () => {
  it("merges one person's parallel branches without conflict", () => {
    const dir = initRepo(ALEX);
    cli(dir, ['init']);
    commitAll(dir, 'chore: teamhandoff');
    git(['checkout', '-q', '-b', 'feature-a'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'branch a note', '2026-12-01');
    cli(dir, ['decide', 'Use Drizzle', '--why', 'edge runtime']);
    commitAll(dir, 'a');
    git(['checkout', '-q', 'main'], { cwd: dir });
    git(['checkout', '-q', '-b', 'feature-b'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'branch b note', '2026-12-02');
    commitAll(dir, 'b');
    const merge = gitRun(dir, ['merge', '--no-edit', 'feature-a']);
    expect(merge.status).toBe(0);
    const merged = readFile(dir, '.teamhandoff/alex-kim.md');
    expect(merged.startsWith('branch b note')).toBe(true); // newer History wins the message
    expect(merged).toContain('Use Drizzle'); // decisions are unioned
    expect(merged).toContain('branch a note'.slice(0, 13)); // both history lines kept
    expect(cli(dir, ['lint']).code).toBe(0);
  });
});

describe('idle hook cost', () => {
  it('a post-merge with nothing new finishes fast and prints nothing', () => {
    const dir = initRepo(ALEX);
    cli(dir, ['init']);
    const runSh = path.join(dir, '.git', 'teamhandoff', 'hooks', 'run.sh');
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      const result = spawnSync('sh', [runSh, 'post-merge', '0'], { cwd: dir, encoding: 'utf8' });
      times.push(performance.now() - start);
      expect(result.stdout).toBe('');
    }
    const median = times.sort((a, b) => a - b)[2] ?? Infinity;
    expect(median).toBeLessThan(process.platform === 'win32' ? 600 : 200);
  });
});
