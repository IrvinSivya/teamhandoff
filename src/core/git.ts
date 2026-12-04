/**
 * Thin, safe wrapper around the git binary.
 *
 * Every call passes arguments as an array to spawnSync with no shell, so file
 * contents, branch names and commit messages can never be interpreted as shell
 * syntax (SPEC section 10, "Command injection").
 */
import { spawnSync } from 'node:child_process';

/** Raised when git exits non-zero and the caller did not ask to tolerate it. */
export class GitError extends Error {
  constructor(
    readonly args: readonly string[],
    readonly status: number | null,
    readonly stderr: string,
  ) {
    super(`git ${args.join(' ')} failed (${String(status)}): ${stderr.trim()}`);
    this.name = 'GitError';
  }
}

export interface GitOptions {
  /** Working directory for the git process. */
  cwd: string;
  /** Text written to git's stdin. */
  input?: string;
  /** Extra environment variables, merged over process.env. */
  env?: Record<string, string>;
}

export interface GitResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Run git and return status and output without throwing. */
export function runGit(args: readonly string[], opts: GitOptions): GitResult {
  const result = spawnSync('git', args, {
    cwd: opts.cwd,
    input: opts.input,
    encoding: 'utf8',
    env: { ...process.env, ...opts.env, GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) {
    return { status: null, stdout: '', stderr: result.error.message };
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/** Run git, throw GitError on failure, return stdout with the trailing newline removed. */
export function git(args: readonly string[], opts: GitOptions): string {
  const result = runGit(args, opts);
  if (result.status !== 0) throw new GitError(args, result.status, result.stderr);
  return stripTrailingNewline(result.stdout);
}

/** Like git(), but returns null instead of throwing. */
export function tryGit(args: readonly string[], opts: GitOptions): string | null {
  const result = runGit(args, opts);
  return result.status === 0 ? stripTrailingNewline(result.stdout) : null;
}

/** Read a git config value, or null if unset. */
export function gitConfig(key: string, cwd: string): string | null {
  const value = tryGit(['config', '--get', key], { cwd });
  return value === null || value === '' ? null : value;
}

/** Returns [major, minor] of the installed git, or null if git is missing. */
export function gitVersion(cwd: string): [number, number] | null {
  const out = tryGit(['--version'], { cwd });
  const match = out ? /(\d+)\.(\d+)/.exec(out) : null;
  if (!match) return null;
  return [Number(match[1]), Number(match[2])];
}

/** True when git understands hooks defined in config (`hook.<name>.command`), added in 2.54. */
export function supportsConfigHooks(version: [number, number] | null): boolean {
  if (!version) return false;
  const [major, minor] = version;
  return major > 2 || (major === 2 && minor >= 54);
}

/** All-zero object names mean "no commit" in pre-push input (SHA-1 or SHA-256 length). */
export function isZeroSha(sha: string): boolean {
  return /^0+$/.test(sha);
}

function stripTrailingNewline(text: string): string {
  return text.replace(/\r?\n$/, '');
}
