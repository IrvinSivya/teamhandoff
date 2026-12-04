/**
 * Run an agent CLI headless in a fixture repo and collect its reply, token use
 * and model (SPEC 13), the same way in every condition.
 *
 * Only Claude Code is supported, checked against version 2.1.330. Codex and
 * Gemini CLI keep their hooks in user-level files (~/.codex, ~/.gemini), so a run
 * would edit the user's real config; they need a sandboxed home first.
 */
import { spawn, spawnSync } from 'node:child_process';
import type { AgentAnswer, Tokens } from './types.ts';

export interface AgentOptions {
  /** Program to run; defaults to the agent's own CLI name. */
  command?: string;
  /** Arguments put before the agent's own (for running a script through node). */
  prefixArgs?: string[];
  model?: string;
  timeoutMs: number;
  env?: NodeJS.ProcessEnv;
}

export interface AgentRunner {
  name: string;
  /** Value for `teamhandoff init --agents` in the "with" conditions. */
  initAgents: string;
  version(options: AgentOptions): string;
  run(prompt: string, cwd: string, options: AgentOptions): Promise<AgentAnswer>;
}

interface Spawned {
  stdout: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
}

/** Run a command with a hard timeout that kills the whole process tree. */
export function runCommand(
  command: string,
  args: readonly string[],
  cwd: string,
  timeoutMs: number,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Spawned> {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      // Own process group on Unix, so a timeout can kill everything it started.
      detached: process.platform !== 'win32',
      windowsHide: true,
    });
    let stdout = '';
    let timedOut = false;
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.resume();
    const timer = setTimeout(() => {
      timedOut = true;
      killTree(child.pid);
    }, timeoutMs);
    const finish = (exitCode: number | null) => {
      clearTimeout(timer);
      resolve({ stdout, exitCode, timedOut, durationMs: Date.now() - started });
    };
    child.on('error', () => {
      finish(null);
    });
    child.on('close', (code) => {
      finish(code);
    });
  });
}

function killTree(pid: number | undefined): void {
  if (pid === undefined) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { windowsHide: true });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {
    // already gone
  }
}

/**
 * The environment for the agent: the caller's, minus variables an outer agent
 * session sets (CLAUDECODE, CLAUDE_CODE_*, ...), which change how a nested
 * Claude Code behaves, and teamhandoff's own switches. CLAUDE_CONFIG_DIR stays:
 * it says where the login is. TEAMHANDOFF_HOME stays: the runner sets it.
 */
export function agentEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([key]) =>
        key === 'CLAUDE_CONFIG_DIR' ||
        key === 'TEAMHANDOFF_HOME' ||
        !/^(?:CLAUDE|TEAMHANDOFF_)/.test(key),
    ),
  );
}

function versionOf(options: AgentOptions, fallback: string): string {
  const result = spawnSync(
    options.command ?? fallback,
    [...(options.prefixArgs ?? []), '--version'],
    { encoding: 'utf8', env: agentEnv(options.env ?? process.env), timeout: 15_000 },
  );
  return result.status === 0 ? result.stdout.trim() : 'unknown';
}

/** Built-in tools the agent gets: reading and searching, plus Bash for git. */
export const TOOLS = ['Read', 'Grep', 'Glob', 'Bash'];

/** What runs without asking; anything else is denied, since no one is there to ask. */
export const ALLOWED = [
  'Read',
  'Grep',
  'Glob',
  'Bash(git log:*)',
  'Bash(git show:*)',
  'Bash(git diff:*)',
  'Bash(git status:*)',
  'Bash(git blame:*)',
  'Bash(ls:*)',
];

interface ClaudeJson {
  result?: unknown;
  subtype?: unknown;
  is_error?: unknown;
  total_cost_usd?: unknown;
  usage?: Record<string, unknown>;
  modelUsage?: Record<string, unknown>;
}

const num = (value: unknown): number => (typeof value === 'number' ? value : 0);

type Parsed = Omit<AgentAnswer, 'exitCode' | 'timedOut' | 'durationMs'>;

/** Parse `claude -p --output-format json` output. */
export function parseClaudeJson(stdout: string): Parsed {
  let data: ClaudeJson;
  try {
    data = JSON.parse(stdout) as ClaudeJson;
  } catch {
    return { text: stdout, tokens: null, costUsd: null, models: [], error: 'output was not JSON' };
  }
  const usage = data.usage ?? {};
  const tokens: Tokens = {
    input: num(usage.input_tokens),
    output: num(usage.output_tokens),
    cacheRead: num(usage.cache_read_input_tokens),
    cacheCreation: num(usage.cache_creation_input_tokens),
  };
  // error_max_turns and the like: the call ended without a real answer.
  const failed =
    data.is_error === true || (typeof data.subtype === 'string' && data.subtype !== 'success');
  return {
    text: typeof data.result === 'string' ? data.result : '',
    tokens,
    costUsd: typeof data.total_cost_usd === 'number' ? data.total_cost_usd : null,
    models: Object.keys(data.modelUsage ?? {}).sort(),
    error: failed
      ? `agent reported ${typeof data.subtype === 'string' ? data.subtype : 'an error'}`
      : null,
  };
}

/** The arguments for one headless Claude Code call. */
export function claudeArgs(prompt: string, model: string | undefined): string[] {
  return [
    '-p',
    prompt,
    '--output-format',
    'json',
    '--tools',
    TOOLS.join(','),
    '--allowedTools',
    ALLOWED.join(','),
    // Our hooks live in the repo's local settings; the user's own settings,
    // plugins and MCP servers stay out, so every condition runs the same agent.
    '--setting-sources',
    'local',
    '--strict-mcp-config',
    '--max-turns',
    '40',
    ...(model ? ['--model', model] : []),
  ];
}

const claude: AgentRunner = {
  name: 'claude',
  initAgents: 'claude',
  version: (options) => versionOf(options, 'claude'),
  async run(prompt, cwd, options) {
    const out = await runCommand(
      options.command ?? 'claude',
      [...(options.prefixArgs ?? []), ...claudeArgs(prompt, options.model)],
      cwd,
      options.timeoutMs,
      agentEnv(options.env ?? process.env),
    );
    const parsed = parseClaudeJson(out.stdout);
    const error = out.timedOut
      ? 'timed out'
      : out.exitCode !== 0
        ? `exit ${String(out.exitCode)}`
        : parsed.error;
    return {
      ...parsed,
      error,
      exitCode: out.exitCode,
      timedOut: out.timedOut,
      durationMs: out.durationMs,
    };
  },
};

export const AGENTS: Record<string, AgentRunner> = { claude };
