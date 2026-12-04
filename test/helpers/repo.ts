/**
 * Helpers for tests that need real git repositories: temp repos with a fixed
 * identity, a bare "remote", and an in-process CLI runner that captures output.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../../src/cli.js';
import { git, runGit, type GitResult } from '../../src/core/git.js';

export interface Identity {
  name: string;
  email: string;
}

export const ALEX: Identity = { name: 'Alex Kim', email: 'alex@example.com' };
export const BLAIR: Identity = { name: 'Blair Ode', email: 'blair@example.com' };

const created: string[] = [];

/** A fresh temp directory, removed by cleanupTempDirs(). */
export function tempDir(prefix = 'th-'): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  created.push(dir);
  return dir;
}

export function cleanupTempDirs(): void {
  while (created.length) fs.rmSync(created.pop() ?? '', { recursive: true, force: true });
}

/** Environment that isolates git from the developer's global config and hooks. */
export function isolatedGitEnv(home: string): Record<string, string> {
  return {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: path.join(home, '.config'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: path.join(home, '.gitconfig'),
    GIT_AUTHOR_DATE: '',
    GIT_COMMITTER_DATE: '',
  };
}

/** Init a repo on branch main with the given identity and one initial commit. */
export function initRepo(identity: Identity, dir = tempDir('th-repo-')): string {
  git(['init', '-q', '-b', 'main', dir], { cwd: dir });
  setIdentity(dir, identity);
  git(['config', 'commit.gpgsign', 'false'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'README.md'), '# demo\n');
  commitAll(dir, 'initial commit');
  return dir;
}

export function setIdentity(dir: string, identity: Identity): void {
  git(['config', 'user.name', identity.name], { cwd: dir });
  git(['config', 'user.email', identity.email], { cwd: dir });
}

export function writeFile(dir: string, rel: string, content: string): void {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

export function readFile(dir: string, rel: string): string {
  return fs.readFileSync(path.join(dir, rel), 'utf8');
}

export function commitAll(dir: string, message: string): string {
  git(['add', '-A'], { cwd: dir });
  git(['commit', '-q', '--allow-empty', '-m', message], { cwd: dir });
  return git(['rev-parse', 'HEAD'], { cwd: dir });
}

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Run the CLI in-process against a directory. */
export async function runCli(
  argv: string[],
  cwd: string,
  options: { stdin?: string; env?: NodeJS.ProcessEnv; now?: Date } = {},
): Promise<CliResult> {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, {
    cwd,
    env: options.env ?? {},
    now: options.now ?? new Date('2026-12-03T12:00:00'),
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
    readStdin: () => Promise.resolve(options.stdin ?? ''),
  });
  return { code, stdout, stderr };
}

/** Path of the built CLI used as the runtime source in integration tests. */
export const DIST_DIR = path.resolve(import.meta.dirname, '../../dist');

/** Run git and return output without throwing (hooks print to stdout/stderr). */
export function gitRun(dir: string, args: string[], env: Record<string, string> = {}): GitResult {
  return runGit(args, { cwd: dir, env });
}

/** Create a bare remote, a first clone for `owner` with one pushed commit, and return both. */
export function setupRemote(owner: Identity): { remote: string; first: string } {
  const remote = tempDir('th-remote-');
  git(['init', '-q', '--bare', '-b', 'main', remote], { cwd: remote });
  const first = initRepo(owner);
  git(['remote', 'add', 'origin', remote], { cwd: first });
  git(['push', '-q', '-u', 'origin', 'main'], { cwd: first });
  return { remote, first };
}

/** Clone the remote for another identity. */
export function cloneAs(remote: string, identity: Identity): string {
  const dir = tempDir('th-clone-');
  git(['clone', '-q', remote, dir], { cwd: dir });
  setIdentity(dir, identity);
  git(['config', 'commit.gpgsign', 'false'], { cwd: dir });
  return dir;
}

/** The built CLI entry point. */
export const BIN = path.join(DIST_DIR, 'bin.js');

/** Run the built CLI in a directory, exactly as a user would. */
export function cli(dir: string, args: string[], env: Record<string, string> = {}): CliResult {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { code: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
}

/** Rewrite the current user's handoff with a message, a Next item and a History line. */
export function writeHandoff(
  dir: string,
  slug: string,
  message: string,
  date = '2026-12-02',
): void {
  const file = `.teamhandoff/${slug}.md`;
  const text = readFile(dir, file)
    .replace(/^[^\n]*\n/, `${message}\n`)
    .replace('## Next for you\n', '## Next for you\n- [ ] Wire SettingsForm to the API\n')
    .replace('## History\n', `## History\n- ${date} | ${message.slice(0, 30)}\n`);
  writeFile(dir, file, text);
}
