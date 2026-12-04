/**
 * Run an agent CLI headless to write a handoff (SPEC 8.2 step 4; commands from
 * docs/research/cheap-and-effective.md section 7).
 *
 * The model gets everything in the prompt, so each command turns tools off as far
 * as that CLI allows: Claude runs with no tools, Gemini with a deny-all policy.
 * Codex has no way to turn its shell off; it runs in a read-only sandbox with no
 * approvals, so it can still read files. That is why the answer is checked for
 * secrets and hidden text before it is used (src/core/writer.ts).
 *
 * Every call sets TEAMHANDOFF_NESTED=1, which makes all teamhandoff hooks no-ops
 * inside the nested agent. The prompt goes on stdin (never on the command line: it
 * can be 32,000 characters and Windows caps command lines near that). No argument
 * comes from user content, so no shell quoting of untrusted text is ever needed.
 *
 * On timeout the whole process tree is killed, not just the direct child: agents
 * are often started through wrapper scripts (npm shims, cmd.exe), and a surviving
 * agent would keep spending tokens.
 *
 * Verified: claude (Claude Code 2.1.330). Codex and Gemini follow their documented
 * flags but haven't been run here; they are marked UNVERIFIED in the docs.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NESTED_ENV } from '../hooks/env.js';
import { findExecutable } from '../core/which.js';

export const HEADLESS_AGENTS = ['claude', 'codex', 'gemini'] as const;
export type HeadlessAgent = (typeof HEADLESS_AGENTS)[number];

export interface HeadlessOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  /** Passed as --model / -m when set (teamhandoff.model). */
  model?: string | null | undefined;
}

export type HeadlessResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'missing' | 'timeout' | 'failed'; detail: string };

/** Largest output we read back; a handoff file is far smaller. */
const MAX_OUTPUT_BYTES = 1_000_000;

interface Invocation {
  args: string[];
  /** Read the model's answer after the process exits. */
  read: (stdout: string) => string | null;
}

/** Command-line arguments for each agent. `work` is a private temp folder. */
export function headlessInvocation(
  agent: HeadlessAgent,
  work: string,
  model?: string | null,
): Invocation {
  // The model name comes from git config; pass it only if it looks like one.
  const modelArgs = (flag: string) =>
    model && /^[A-Za-z0-9][A-Za-z0-9._:/@[\]-]{0,99}$/.test(model) ? [flag, model] : [];
  switch (agent) {
    case 'claude': {
      // A settings file rather than inline JSON keeps every argument free of quotes.
      const settings = path.join(work, 'settings.json');
      fs.writeFileSync(settings, '{"disableAllHooks":true}\n');
      return {
        args: [
          '-p',
          '--tools',
          '',
          '--permission-mode',
          'dontAsk',
          '--settings',
          settings,
          '--no-session-persistence',
          '--max-turns',
          '1',
          '--output-format',
          'text',
          ...modelArgs('--model'),
        ],
        read: (stdout) => stdout,
      };
    }
    case 'codex': {
      const out = path.join(work, 'last-message.txt');
      return {
        args: [
          'exec',
          '-s',
          'read-only',
          '-c',
          'approval_policy=never',
          '--disable',
          'hooks',
          '--ephemeral',
          '--skip-git-repo-check',
          '--color',
          'never',
          ...modelArgs('-m'),
          '-o',
          out,
          '-',
        ],
        read: () => (fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : null),
      };
    }
    case 'gemini': {
      // Gemini has no flag to turn hooks off; TEAMHANDOFF_NESTED is the guard.
      const policy = path.join(work, 'deny-all.toml');
      fs.writeFileSync(policy, '[[rule]]\ntoolName = "*"\ndecision = "deny"\npriority = 1000\n');
      return {
        args: [
          '-p',
          'Follow the instructions above.',
          '-o',
          'json',
          '-e',
          'none',
          '--policy',
          policy,
          ...modelArgs('-m'),
        ],
        read: (stdout) => {
          try {
            const parsed = JSON.parse(stdout) as { response?: unknown };
            return typeof parsed.response === 'string' ? parsed.response : null;
          } catch {
            return null;
          }
        },
      };
    }
  }
}

/** How long to wait for a killed process tree to let go of its pipes. */
const KILL_GRACE_MS = 2000;

/** Run one agent with the prompt on stdin. Never throws (the promise never rejects). */
export async function runHeadless(
  agent: HeadlessAgent,
  prompt: string,
  options: HeadlessOptions,
): Promise<HeadlessResult> {
  const exe = findExecutable(agent, options.env);
  if (!exe) return { ok: false, reason: 'missing', detail: `${agent} not found on PATH` };
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'teamhandoff-write-'));
  try {
    const invocation = headlessInvocation(agent, work, options.model);
    const [file, args, viaCmd] = launchable(exe, invocation.args, options.env);
    const run = await runWithTimeout(file, args, prompt, viaCmd, options);
    if (run.timedOut) {
      return {
        ok: false,
        reason: 'timeout',
        detail: `${agent} took longer than ${String(options.timeoutMs / 1000)}s`,
      };
    }
    if (run.error || run.status !== 0) {
      const why = run.error ?? `exit ${String(run.status)}`;
      return { ok: false, reason: 'failed', detail: `${agent} failed (${why})` };
    }
    const text = invocation.read(run.stdout);
    return text?.trim()
      ? { ok: true, text }
      : { ok: false, reason: 'failed', detail: `${agent} returned no answer` };
  } catch (error) {
    return {
      ok: false,
      reason: 'failed',
      detail: error instanceof Error ? error.message : String(error),
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

interface RunResult {
  stdout: string;
  status: number | null;
  timedOut: boolean;
  error: string | null;
}

/**
 * Spawn, feed stdin, collect stdout (capped), and kill the whole tree on timeout or
 * when we are interrupted. On Unix the child leads its own process group so one
 * signal reaches every descendant; on Windows `taskkill /T` walks the tree.
 */
function runWithTimeout(
  file: string,
  args: string[],
  input: string,
  viaCmd: boolean,
  options: HeadlessOptions,
): Promise<RunResult> {
  return new Promise((resolve) => {
    const unix = process.platform !== 'win32';
    let child: ChildProcess;
    try {
      child = spawn(file, args, {
        cwd: options.cwd,
        env: { ...options.env, [NESTED_ENV]: '1' },
        stdio: ['pipe', 'pipe', 'ignore'],
        detached: unix, // own process group (Unix only; on Windows it opens a console)
        windowsHide: true,
        windowsVerbatimArguments: viaCmd, // we quoted the cmd.exe line ourselves
      });
    } catch (error) {
      resolve({ stdout: '', status: null, timedOut: false, error: String(error) });
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    let timedOut = false;
    let error: string | null = null;
    let done = false;

    const kill = (): void => {
      killTree(child, options.env);
    };
    // Our own Ctrl-C or SIGTERM must not leave the agent running in its own group.
    const onSignal = (signal: NodeJS.Signals): void => {
      kill();
      process.exit(signal === 'SIGINT' ? 130 : 143);
    };
    const signals: NodeJS.Signals[] = unix ? ['SIGINT', 'SIGTERM', 'SIGHUP'] : [];
    for (const signal of signals) process.on(signal, onSignal);

    const finish = (status: number | null): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(grace);
      for (const signal of signals) process.off(signal, onSignal);
      child.stdout?.destroy();
      child.stdin?.destroy();
      child.unref();
      resolve({ stdout: Buffer.concat(chunks).toString('utf8'), status, timedOut, error });
    };
    let grace: NodeJS.Timeout | undefined;
    const giveUp = (): void => {
      kill();
      // Something may hold our pipes even after the kill; don't wait on it forever.
      grace = setTimeout(() => {
        finish(null);
      }, KILL_GRACE_MS);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      giveUp();
    }, options.timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        error = 'too much output';
        giveUp();
        return;
      }
      chunks.push(chunk);
    });
    child.on('error', (err) => {
      error = err.message;
      finish(null);
    });
    child.on('close', (status) => {
      finish(status);
    });
    child.stdin?.on('error', () => {
      // The agent closed stdin early; its exit status tells us what happened.
    });
    child.stdin?.end(input);
  });
}

function killTree(child: ChildProcess, env: NodeJS.ProcessEnv): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  try {
    if (process.platform === 'win32') {
      const system = path.join(env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
      spawnSync(system, ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    } else {
      process.kill(-child.pid, 'SIGKILL');
    }
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {
      // already gone
    }
  }
}

/**
 * Windows npm installs agents as `.cmd` shims, which can't be started without a
 * shell. Run those through cmd.exe. Safe because every argument is one of our
 * constants or a temp path we created, and the shim's own path is checked too
 * (below); user content goes on stdin.
 */
function launchable(
  exe: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): [string, string[], boolean] {
  if (!/\.(cmd|bat)$/i.test(exe)) return [exe, args, false];
  for (const arg of [exe, ...args]) {
    if (/["%^&|<>!\r\n]/.test(arg)) throw new Error(`unsafe argument for cmd.exe: ${arg}`);
  }
  const quoted = [exe, ...args].map((arg) => `"${arg}"`).join(' ');
  return [env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${quoted}"`], true];
}
