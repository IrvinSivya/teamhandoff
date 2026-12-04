/**
 * pre-push `auto` mode and `teamhandoff write`, end to end with real git and stub
 * agent CLIs on PATH (test/fixtures/stub-agent): a good answer, a bad answer, a
 * hang past the timeout, a failure, and no agent at all.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { git } from '../../src/core/git.js';
import { findExecutable } from '../../src/core/which.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  cli,
  cloneAs,
  commitAll,
  gitRun,
  readFile,
  setupRemote,
  tempDir,
  writeFile,
  writeHandoff,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const STUB = path.resolve(import.meta.dirname, '../fixtures/stub-agent/agent.mjs');

/** A PATH with only node, git, system tools and (optionally) stub agents named `names`. */
function stubPath(
  names: readonly string[],
  { exec = true }: { exec?: boolean } = {},
): { PATH: string; log: string } {
  const bin = tempDir('th-bin-');
  for (const name of names) {
    if (process.platform === 'win32') {
      fs.writeFileSync(path.join(bin, `${name}.cmd`), `@"${process.execPath}" "${STUB}" %*\r\n`);
    } else {
      const file = path.join(bin, name);
      // Without exec the shell stays as the parent, like many real wrapper scripts.
      const run = `${exec ? 'exec ' : ''}"${process.execPath}" "${STUB}" "$@"`;
      fs.writeFileSync(file, `#!/bin/sh\n${run}\n`);
      fs.chmodSync(file, 0o755);
    }
  }
  const gitExe = findExecutable('git', process.env);
  const dirs = [bin];
  if (process.platform === 'win32') {
    dirs.push(path.dirname(process.execPath));
    if (gitExe) dirs.push(path.dirname(gitExe));
    if (process.env.SystemRoot) dirs.push(path.join(process.env.SystemRoot, 'System32'));
  } else {
    // Link node and git one by one: their folders may hold real agent CLIs (npm puts
    // global installs next to node). Git hooks also need sh from the system folders.
    const tools = tempDir('th-tools-');
    fs.symlinkSync(process.execPath, path.join(tools, 'node'));
    if (gitExe) fs.symlinkSync(gitExe, path.join(tools, 'git'));
    dirs.push(tools, '/bin', '/usr/bin');
  }
  return { PATH: dirs.join(path.delimiter), log: path.join(bin, 'calls.log') };
}

/** A clone with teamhandoff, a committed handoff, and one unpushed code commit. */
function staleRepo(): string {
  const { first } = setupRemote(ALEX);
  cli(first, ['init', '--agents', 'none']);
  writeHandoff(first, 'alex-kim', 'Alex: starting the settings page', '2026-12-02');
  commitAll(first, 'chore: teamhandoff');
  gitRun(first, ['push', '-q', 'origin', 'main']);
  writeFile(first, 'src/settings.ts', 'export const retries = 3;\n');
  commitAll(first, 'feat: settings retries');
  return first;
}

function push(dir: string, env: Record<string, string>) {
  const result = gitRun(dir, ['push', 'origin', 'main'], env);
  return { status: result.status, output: result.stdout + result.stderr };
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const lastSubject = (dir: string) => git(['log', '-1', '--format=%s'], { cwd: dir });
const message = (dir: string) => readFile(dir, '.teamhandoff/alex-kim.md').split('\n')[0];
const calls = (log: string) =>
  fs.existsSync(log)
    ? fs
        .readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as { argv: string[]; nested: string | null })
    : [];

describe('pre-push auto mode', () => {
  it('writes with the agent, commits, and asks for a second push', () => {
    const dir = staleRepo();
    const { PATH, log } = stubPath(['claude']);
    const env = { PATH, STUB_MODE: 'ok', STUB_LOG: log };

    const first = push(dir, env);
    expect(first.status).not.toBe(0);
    expect(first.output).toContain('written by claude');
    expect(first.output).toMatch(/handoff added \(commit [0-9a-f]{7,}\)\. Push again\./);
    expect(lastSubject(dir)).toBe('handoff: update alex-kim');
    expect(message(dir)).toBe('stub wrote this');
    expect(cli(dir, ['lint']).code).toBe(0);

    const [call] = calls(log);
    expect(call?.nested).toBe('1'); // hooks inside the nested agent are no-ops
    expect(call?.argv).toEqual(expect.arrayContaining(['-p', '--tools', '', '--max-turns', '1']));

    expect(push(dir, env).status).toBe(0);
  });

  it.each([
    ['invalid', 'answer was unusable'],
    ['fail', 'claude failed'],
  ])('falls back to an automatic update when the agent is %s', (mode, why) => {
    const dir = staleRepo();
    const { PATH } = stubPath(['claude']);
    const first = push(dir, { PATH, STUB_MODE: mode });
    expect(first.status).not.toBe(0);
    expect(first.output).toContain(why);
    expect(message(dir)).toBe('(auto) pushed 1 commit: feat: settings retries');
    expect(cli(dir, ['lint']).code).toBe(0);
    expect(push(dir, { PATH }).status).toBe(0);
  });

  it('kills the whole agent tree at the timeout, even through a wrapper', async () => {
    const dir = staleRepo();
    git(['config', 'teamhandoff.timeout', '5'], { cwd: dir });
    const { PATH } = stubPath(['claude'], { exec: false });
    const pidFile = path.join(tempDir('th-pid-'), 'pid');
    const start = Date.now();
    const first = push(dir, { PATH, STUB_MODE: 'hang', STUB_PID: pidFile });
    expect(Date.now() - start).toBeLessThan(15_000);
    expect(first.output).toContain('longer than 5s');
    expect(message(dir)).toMatch(/^\(auto\) pushed 1 commit/);

    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    await expect.poll(() => isRunning(pid), { timeout: 5000 }).toBe(false);
    expect(push(dir, { PATH }).status).toBe(0);
  }, 30_000);

  it('falls back when no agent CLI is installed', () => {
    const dir = staleRepo();
    const { PATH } = stubPath([]);
    const first = push(dir, { PATH });
    expect(first.output).toContain('no agent CLI found');
    expect(lastSubject(dir)).toBe('handoff: update alex-kim');
  });

  it('uses the configured agent order', () => {
    const dir = staleRepo();
    git(['config', 'teamhandoff.writeAgents', 'gemini,claude'], { cwd: dir });
    const { PATH, log } = stubPath(['claude', 'gemini']);
    push(dir, { PATH, STUB_MODE: 'ok', STUB_LOG: log });
    const made = calls(log);
    expect(made).toHaveLength(1); // one agent at most
    expect(made[0]?.argv).toContain('--policy'); // gemini's arguments, not claude's
  });

  it('an empty writeAgents means no agent', () => {
    const dir = staleRepo();
    git(['config', 'teamhandoff.writeAgents', ''], { cwd: dir });
    const { PATH, log } = stubPath(['claude']);
    const first = push(dir, { PATH, STUB_LOG: log });
    expect(first.output).toContain('no agent CLI found');
    expect(calls(log)).toHaveLength(0);
  });

  it('only writes when the push is the current commit', () => {
    const dir = staleRepo();
    gitRun(dir, ['branch', 'feature']); // feature = the stale commit
    gitRun(dir, ['reset', '-q', '--hard', 'origin/main']); // main is fresh again
    const before = git(['rev-parse', 'HEAD'], { cwd: dir });
    const result = gitRun(dir, ['push', 'origin', 'feature'], { PATH: stubPath([]).PATH });
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).toContain("this push isn't your current commit");
    expect(git(['rev-parse', 'HEAD'], { cwd: dir })).toBe(before); // nothing committed
  });

  it('commits only the handoff and keeps other staged work staged', () => {
    const dir = staleRepo();
    writeFile(dir, 'src/wip.ts', 'export const wip = true;\n');
    gitRun(dir, ['add', 'src/wip.ts']);
    push(dir, { PATH: stubPath([]).PATH });
    expect(git(['show', '--name-only', '--format=', 'HEAD'], { cwd: dir })).toBe(
      '.teamhandoff/alex-kim.md',
    );
    expect(git(['diff', '--cached', '--name-only'], { cwd: dir })).toBe('src/wip.ts');
  });

  it('lets the push through and restores the file when the commit fails', () => {
    const dir = staleRepo();
    git(['config', 'commit.gpgsign', 'true'], { cwd: dir });
    git(['config', 'gpg.program', 'false'], { cwd: dir });
    const result = push(dir, { PATH: stubPath([]).PATH });
    expect(result.status).toBe(0);
    expect(result.output).toContain('git commit failed');
    expect(git(['status', '--porcelain'], { cwd: dir })).toBe('');
  });

  it('leaves your uncommitted edits to the handoff alone and lets the push through', () => {
    const dir = staleRepo();
    writeFile(dir, '.teamhandoff/alex-kim.md', `${readFile(dir, '.teamhandoff/alex-kim.md')}\n`);
    const { PATH, log } = stubPath(['claude']);
    const result = push(dir, { PATH, STUB_LOG: log });
    expect(result.status).toBe(0);
    expect(result.output).toContain('has uncommitted changes');
    expect(calls(log)).toHaveLength(0);
  });

  it('lets the push through when the handoff file is broken', () => {
    const dir = staleRepo();
    writeFile(dir, '.teamhandoff/alex-kim.md', 'just some text\n');
    commitAll(dir, 'docs: oops');
    writeFile(dir, 'src/more.ts', 'x\n');
    commitAll(dir, 'feat: more');
    const result = push(dir, { PATH: stubPath([]).PATH });
    expect(result.status).toBe(0);
    expect(result.output).toContain('needs fixing first');
  });

  it('inside an agent: no headless call, the agent is told to write it', () => {
    const dir = staleRepo();
    const { PATH, log } = stubPath(['claude']);
    const result = push(dir, { PATH, STUB_LOG: log, CLAUDECODE: '1' });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain('Update .teamhandoff/alex-kim.md');
    expect(calls(log)).toHaveLength(0);
  });
});

describe('teamhandoff write', () => {
  it('writes without committing when asked', () => {
    const dir = staleRepo();
    const result = cli(dir, ['write', '--agent', 'none', '--no-commit']);
    expect(result.code).toBe(0);
    expect(message(dir)).toBe('(auto) pushed 1 commit: feat: settings retries');
    expect(lastSubject(dir)).toBe('feat: settings retries');
  });

  it('says so when there is nothing to describe', () => {
    const dir = staleRepo();
    cli(dir, ['write', '--agent', 'none']);
    expect(cli(dir, ['write', '--agent', 'none']).stdout).toContain('Nothing to write');
  });

  it('rejects an unknown agent', () => {
    expect(cli(staleRepo(), ['write', '--agent', 'gpt']).code).toBe(2);
  });
});

describe('cost budget: the pull path never runs an agent', () => {
  it('post-merge with a teammate update makes no agent call', () => {
    const { remote, first: alex } = setupRemote(ALEX);
    cli(alex, ['init', '--agents', 'none']);
    commitAll(alex, 'chore: teamhandoff');
    gitRun(alex, ['push', '-q', 'origin', 'main']);
    const blair = cloneAs(remote, BLAIR);
    cli(blair, ['init', '--agents', 'none']);
    writeHandoff(blair, 'blair-ode', 'Blair: API ready');
    commitAll(blair, 'docs: handoff');
    gitRun(blair, ['push', '-q', 'origin', 'main']);

    const { PATH, log } = stubPath(['claude', 'codex', 'gemini']);
    const pull = gitRun(alex, ['pull', '--no-rebase', 'origin', 'main'], { PATH, STUB_LOG: log });
    expect(pull.stdout + pull.stderr).toContain('Blair: API ready');
    expect(calls(log)).toHaveLength(0);
  });
});
