/**
 * Codex, Gemini CLI, Cursor and Copilot end to end: init writes each agent's
 * user-level hook config into a fake home folder, and we run every registered
 * command the way that agent would (through sh, its own JSON payload on stdin),
 * checking the exact output shape each agent expects. Also covers the shared
 * user-level files: re-running init, two repos, and uninstall restoring them.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentName, HookEvent } from '../../src/agents/types.js';
import { BIN } from '../helpers/repo.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  cli,
  cloneAs,
  commitAll,
  gitRun,
  setupRemote,
  tempDir,
  writeFile,
  writeHandoff,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

let home = '';
let env: Record<string, string> = {};
beforeEach(() => {
  home = tempDir('th-userhome-');
  env = { HOME: home, USERPROFILE: home, TEAMHANDOFF_HOME: path.join(home, '.teamhandoff') };
});

const OTHERS: AgentName[] = ['codex', 'gemini', 'cursor', 'copilot'];

const files: Record<Exclude<AgentName, 'claude'>, (h: string) => string> = {
  codex: (h) => path.join(h, '.codex', 'hooks.json'),
  gemini: (h) => path.join(h, '.gemini', 'settings.json'),
  cursor: (h) => path.join(h, '.cursor', 'hooks.json'),
  copilot: (h) => path.join(h, '.copilot', 'hooks', 'teamhandoff.json'),
};

/** Each agent's own event name for our three events. */
const EVENT_NAMES: Record<Exclude<AgentName, 'claude'>, Record<HookEvent, string>> = {
  codex: { 'session-start': 'SessionStart', 'pre-tool': 'PreToolUse', stop: 'Stop' },
  gemini: { 'session-start': 'SessionStart', 'pre-tool': 'BeforeTool', stop: 'AfterAgent' },
  cursor: { 'session-start': 'sessionStart', 'pre-tool': 'beforeShellExecution', stop: 'stop' },
  copilot: { 'session-start': 'sessionStart', 'pre-tool': 'preToolUse', stop: 'agentStop' },
};

type Other = Exclude<AgentName, 'claude'>;

/** The command init registered for one of our events, read from the agent's config. */
function commandFor(agent: Other, event: HookEvent): string {
  const config = JSON.parse(fs.readFileSync(files[agent](home), 'utf8')) as {
    hooks: Record<string, unknown[]>;
  };
  const groups = config.hooks[EVENT_NAMES[agent][event]] ?? [];
  for (const group of groups as Record<string, unknown>[]) {
    const handlers = Array.isArray(group.hooks)
      ? (group.hooks as Record<string, unknown>[])
      : [group];
    for (const handler of handlers) {
      const command = handler.command ?? handler.bash;
      if (typeof command === 'string' && command.includes(`${event} --agent ${agent}`)) {
        return command;
      }
    }
  }
  throw new Error(`no ${event} hook for ${agent}`);
}

/** A payload shaped like the agent's own, for one of our events. */
function payload(
  agent: Other,
  event: HookEvent,
  dir: string,
  opts: { session?: string; command?: string; again?: boolean } = {},
): Record<string, unknown> {
  const session = opts.session ?? 's1';
  const command = opts.command ?? 'git push origin main';
  const name = EVENT_NAMES[agent][event];
  switch (agent) {
    case 'codex':
      return {
        session_id: session,
        turn_id: 't1',
        cwd: dir,
        hook_event_name: name,
        model: 'gpt',
        source: 'startup',
        tool_name: 'Bash',
        tool_input: { command },
        stop_hook_active: opts.again === true,
      };
    case 'gemini':
      return {
        session_id: session,
        cwd: dir,
        hook_event_name: name,
        timestamp: '2026-12-04T10:00:00Z',
        source: 'startup',
        tool_name: 'run_shell_command',
        tool_input: { command },
        stop_hook_active: opts.again === true,
      };
    case 'cursor':
      return {
        conversation_id: session,
        generation_id: 'g1',
        hook_event_name: name,
        cursor_version: '3.32.25',
        workspace_roots: [dir],
        command,
        cwd: dir,
        loop_count: opts.again ? 1 : 0,
        status: 'completed',
      };
    case 'copilot':
      return {
        sessionId: session,
        timestamp: 1764842400000,
        cwd: dir,
        source: 'new',
        toolName: 'bash',
        // Copilot sometimes sends toolArgs as a JSON string.
        toolArgs: JSON.stringify({ command }),
        stop_hook_active: opts.again === true,
      };
  }
}

/**
 * Run a hook command like the agent does. User-level hooks don't necessarily run
 * in the repo (Cursor runs them from ~/.cursor), so we run them from the home
 * folder and the launcher must find the repo from the payload's folder.
 */
function runHook(agent: Other, event: HookEvent, _dir: string, body: Record<string, unknown>) {
  const result = spawnSync('sh', ['-c', commandFor(agent, event)], {
    cwd: home,
    input: JSON.stringify(body),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  return { code: result.status, stdout: result.stdout };
}

/** Alex with every other agent installed, a stale code commit, and Blair's fresh note. */
function setup(): string {
  const { remote, first: alex } = setupRemote(ALEX);
  expect(cli(alex, ['init', '--agents', OTHERS.join(',')], env).code).toBe(0);
  commitAll(alex, 'chore: teamhandoff');
  gitRun(alex, ['push', '-q', 'origin', 'main'], { TEAMHANDOFF_SKIP: '1' });
  const blair = cloneAs(remote, BLAIR);
  cli(blair, ['init', '--agents', 'none'], env);
  writeHandoff(blair, 'blair-ode', 'Blair: the API is ready, use /v2');
  commitAll(blair, 'docs: handoff');
  gitRun(blair, ['push', '-q', 'origin', 'main'], { TEAMHANDOFF_SKIP: '1' });
  gitRun(alex, ['pull', '-q', '--no-rebase', 'origin', 'main']);
  writeFile(alex, 'src/app.ts', 'export const x = 1;\n');
  commitAll(alex, 'feat: app'); // alex's handoff is now stale
  return alex;
}

/** What each agent should see for a deny, a context, a stop block and "no opinion". */
const expected: Record<
  Other,
  {
    deny: (o: Record<string, unknown>) => unknown;
    context: (o: Record<string, unknown>) => unknown;
    block: (o: Record<string, unknown>) => unknown;
    preToolNoop: string;
    stopNoop: string;
  }
> = {
  codex: {
    deny: (o) => (o.hookSpecificOutput as Record<string, unknown>).permissionDecision,
    context: (o) => (o.hookSpecificOutput as Record<string, unknown>).additionalContext,
    block: (o) => o.decision === 'block' && o.reason,
    preToolNoop: '',
    stopNoop: '{}\n',
  },
  gemini: {
    deny: (o) => o.decision,
    context: (o) => (o.hookSpecificOutput as Record<string, unknown>).additionalContext,
    block: (o) => o.decision === 'deny' && o.reason,
    preToolNoop: '',
    stopNoop: '',
  },
  cursor: {
    deny: (o) => o.permission,
    context: (o) => o.additional_context,
    block: (o) => o.followup_message,
    preToolNoop: '{"permission":"allow"}\n',
    stopNoop: '',
  },
  copilot: {
    deny: (o) => o.permissionDecision,
    context: (o) => o.additionalContext,
    block: (o) => o.decision === 'block' && o.reason,
    preToolNoop: '',
    stopNoop: '',
  },
};

describe.each(OTHERS as Other[])('%s hooks', (agent) => {
  it('gates a stale push in its own format, and stays quiet otherwise', () => {
    const alex = setup();
    const deny = runHook(agent, 'pre-tool', alex, payload(agent, 'pre-tool', alex));
    expect(deny.code).toBe(0);
    expect(expected[agent].deny(JSON.parse(deny.stdout) as Record<string, unknown>)).toBe('deny');
    expect(deny.stdout).toContain('Update .teamhandoff/alex-kim.md');

    const other = runHook(
      agent,
      'pre-tool',
      alex,
      payload(agent, 'pre-tool', alex, { command: 'git status' }),
    );
    expect(other.stdout).toBe(expected[agent].preToolNoop);
  });

  it("injects the teammate's note at session start", () => {
    const alex = setup();
    const out = runHook(agent, 'session-start', alex, payload(agent, 'session-start', alex));
    const context = expected[agent].context(JSON.parse(out.stdout) as Record<string, unknown>);
    expect(context).toContain('Blair: the API is ready, use /v2');
    // Gemini doesn't read AGENTS.md by default, so it gets the block too.
    if (agent === 'gemini') expect(context).toContain('Team handoff (teamhandoff)');
    else expect(context).not.toContain('Team handoff (teamhandoff)');
  });

  it('nudges once at stop when code changed, and respects the loop guard', () => {
    const alex = setup();
    runHook(agent, 'session-start', alex, payload(agent, 'session-start', alex));
    writeFile(alex, 'src/more.ts', 'export const y = 2;\n');
    const again = runHook(agent, 'stop', alex, payload(agent, 'stop', alex, { again: true }));
    expect(again.stdout).toBe(expected[agent].stopNoop);
    const first = runHook(agent, 'stop', alex, payload(agent, 'stop', alex));
    expect(expected[agent].block(JSON.parse(first.stdout) as Record<string, unknown>)).toContain(
      "Code changed but your handoff didn't",
    );
    const second = runHook(agent, 'stop', alex, payload(agent, 'stop', alex));
    expect(second.stdout).toBe(expected[agent].stopNoop);
  });

  it('prints the no-op shape and exits 0 when the runtime is broken', () => {
    const alex = setup();
    fs.writeFileSync(
      path.join(alex, '.git', 'teamhandoff', 'runtime', 'cli.js'),
      'throw new Error("broken");\n',
    );
    const pre = runHook(agent, 'pre-tool', alex, payload(agent, 'pre-tool', alex));
    expect(pre).toEqual({ code: 0, stdout: expected[agent].preToolNoop });
    const stop = runHook(agent, 'stop', alex, payload(agent, 'stop', alex));
    expect(stop).toEqual({ code: 0, stdout: expected[agent].stopNoop });
  });
});

describe('user-level config files', () => {
  it('Codex: tells the user to trust the hooks; re-running init changes nothing', () => {
    const { first: dir } = setupRemote(ALEX);
    const userHooks = {
      hooks: { PreToolUse: [{ matcher: '^Bash$', hooks: [{ type: 'command', command: 'mine' }] }] },
    };
    fs.mkdirSync(path.dirname(files.codex(home)), { recursive: true });
    fs.writeFileSync(files.codex(home), `${JSON.stringify(userHooks, null, 2)}\n`);

    const out = cli(dir, ['init', '--agents', 'codex'], env);
    expect(out.stdout).toContain('open /hooks in Codex and trust the 3 teamhandoff hooks');
    const after = fs.readFileSync(files.codex(home), 'utf8');
    const config = JSON.parse(after) as {
      hooks: { PreToolUse: { hooks: { command: string }[] }[] };
    };
    // The user's own group keeps its place (Codex ties trust to positions).
    expect(config.hooks.PreToolUse[0]?.hooks[0]?.command).toBe('mine');

    cli(dir, ['init', '--agents', 'codex'], env);
    expect(fs.readFileSync(files.codex(home), 'utf8')).toBe(after);
  });

  it('keeps shared hooks until the last repo uninstalls, then restores the files exactly', () => {
    const cursorBefore = '{\n    "version": 1,\n    "hooks": {}\n}\n';
    fs.mkdirSync(path.dirname(files.cursor(home)), { recursive: true });
    fs.writeFileSync(files.cursor(home), cursorBefore);
    const geminiBefore = '{ "theme": "dark" }\n';
    fs.mkdirSync(path.dirname(files.gemini(home)), { recursive: true });
    fs.writeFileSync(files.gemini(home), geminiBefore);

    const { first: one } = setupRemote(ALEX);
    const { first: two } = setupRemote(BLAIR);
    for (const dir of [one, two]) {
      expect(cli(dir, ['init', '--agents', OTHERS.join(',')], env).code).toBe(0);
    }

    const first = cli(one, ['uninstall'], env);
    expect(first.stdout).toContain('other repos on this machine still use teamhandoff');
    for (const agent of OTHERS as Other[]) {
      expect(fs.readFileSync(files[agent](home), 'utf8')).toContain(`--agent ${agent}`);
    }

    cli(two, ['uninstall'], env);
    expect(fs.readFileSync(files.cursor(home), 'utf8')).toBe(cursorBefore);
    expect(fs.readFileSync(files.gemini(home), 'utf8')).toBe(geminiBefore);
    expect(fs.existsSync(files.codex(home))).toBe(false); // teamhandoff created it
    expect(fs.existsSync(files.copilot(home))).toBe(false);
  });

  it("a deleted repo doesn't keep the hooks alive", () => {
    const { first: one } = setupRemote(ALEX);
    const { first: two } = setupRemote(BLAIR);
    cli(one, ['init', '--agents', 'copilot'], env);
    cli(two, ['init', '--agents', 'copilot'], env);
    fs.rmSync(one, { recursive: true, force: true });
    cli(two, ['uninstall'], env);
    expect(fs.existsSync(files.copilot(home))).toBe(false);
  });
});

describe('a Claude hook called by another agent', () => {
  it("answers Copilot in Copilot's format", () => {
    const alex = setup();
    cli(alex, ['init', '--agents', 'claude'], env);
    const settings = JSON.parse(
      fs.readFileSync(path.join(alex, '.claude', 'settings.local.json'), 'utf8'),
    ) as { hooks: { PreToolUse: { hooks: { command: string }[] }[] } };
    const command = settings.hooks.PreToolUse[0]?.hooks[0]?.command ?? '';
    const result = spawnSync('sh', ['-c', command], {
      cwd: alex,
      input: JSON.stringify(payload('copilot', 'pre-tool', alex)),
      encoding: 'utf8',
      env: { ...process.env, ...env },
    });
    expect(JSON.parse(result.stdout)).toMatchObject({ permissionDecision: 'deny' });
  });
});

describe('M5 review regressions', () => {
  it('Cursor: no nudge at stop after a cancelled run', () => {
    const alex = setup();
    runHook('cursor', 'session-start', alex, payload('cursor', 'session-start', alex));
    writeFile(alex, 'src/more.ts', 'export const y = 2;\n');
    const body = { ...payload('cursor', 'stop', alex), status: 'aborted' };
    expect(runHook('cursor', 'stop', alex, body).stdout).toBe('');
  });

  it('parallel inits all end up in the registry', async () => {
    const repos = Array.from({ length: 6 }, (_, i) => setupRemote(i % 2 ? ALEX : BLAIR).first);
    const runs = repos.map(
      (dir) =>
        new Promise<number | null>((resolve) => {
          const child = spawn(process.execPath, [BIN, 'init', '--agents', 'codex,cursor'], {
            cwd: dir,
            env: { ...process.env, ...env },
            stdio: 'ignore',
          });
          child.on('close', resolve);
        }),
    );
    expect(await Promise.all(runs)).toEqual(repos.map(() => 0));
    const registry = JSON.parse(
      fs.readFileSync(path.join(home, '.teamhandoff', 'user-hooks.json'), 'utf8'),
    ) as { repos: Record<string, string[]>; files: Record<string, { created: boolean }> };
    expect(registry.repos.codex).toHaveLength(6);
    expect(registry.repos.cursor).toHaveLength(6);
    expect(registry.files[files.cursor(home)]?.created).toBe(true);
  }, 60_000);

  it('never copies a config that may hold keys into the registry', () => {
    const key = 'sk-test-0123456789abcdef0123';
    const settings = {
      mcpServers: { svc: { env: { SVC_API_KEY: key }, headers: { Authorization: 'Bearer x' } } },
    };
    fs.mkdirSync(path.join(home, '.gemini'), { recursive: true });
    fs.writeFileSync(files.gemini(home), JSON.stringify(settings));
    const { first: dir } = setupRemote(ALEX);
    cli(dir, ['init', '--agents', 'gemini'], env);
    const registry = fs.readFileSync(path.join(home, '.teamhandoff', 'user-hooks.json'), 'utf8');
    expect(registry).not.toContain(key);
    if (process.platform !== 'win32') {
      expect(fs.statSync(path.join(home, '.teamhandoff', 'user-hooks.json')).mode & 0o077).toBe(0);
    }
    cli(dir, ['uninstall'], env);
    expect(JSON.parse(fs.readFileSync(files.gemini(home), 'utf8'))).toEqual(settings);
  });

  it("plain init skips an auto-detected agent whose config it can't edit", () => {
    fs.mkdirSync(path.join(home, '.gemini'), { recursive: true });
    fs.writeFileSync(files.gemini(home), '{\n  // my theme\n  "theme": "dark"\n}\n');
    const { first: dir } = setupRemote(ALEX);
    const out = cli(dir, ['init'], env);
    expect(out.code).toBe(0);
    expect(out.stdout).toContain('gemini: skipped');
    expect(fs.readFileSync(files.gemini(home), 'utf8')).toContain('// my theme');
    // Named explicitly, it still stops init with the reason.
    const named = cli(dir, ['init', '--agents', 'gemini'], env);
    expect(named.code).not.toBe(0);
  });

  it('removes the folders it created, so the agent no longer looks installed', () => {
    const { first: dir } = setupRemote(ALEX);
    cli(dir, ['init', '--agents', 'codex,copilot'], env);
    cli(dir, ['uninstall'], env);
    expect(fs.existsSync(path.join(home, '.codex'))).toBe(false);
    expect(fs.existsSync(path.join(home, '.copilot'))).toBe(false);
  });

  it('writes through a symlinked config and keeps the link', () => {
    if (process.platform === 'win32') return; // symlinks need extra rights on Windows
    const dotfiles = tempDir('th-dotfiles-');
    const real = path.join(dotfiles, 'gemini-settings.json');
    fs.writeFileSync(real, '{ "theme": "dark" }\n');
    fs.mkdirSync(path.join(home, '.gemini'), { recursive: true });
    fs.symlinkSync(real, files.gemini(home));
    const { first: dir } = setupRemote(ALEX);
    cli(dir, ['init', '--agents', 'gemini'], env);
    expect(fs.lstatSync(files.gemini(home)).isSymbolicLink()).toBe(true);
    expect(fs.readFileSync(real, 'utf8')).toContain('--agent gemini');
    cli(dir, ['uninstall'], env);
    expect(fs.readFileSync(real, 'utf8')).toBe('{ "theme": "dark" }\n');
  });

  it("answers Copilot's Claude-style payload in Claude's format", () => {
    const alex = setup();
    cli(alex, ['init', '--agents', 'claude'], env);
    const settings = JSON.parse(
      fs.readFileSync(path.join(alex, '.claude', 'settings.local.json'), 'utf8'),
    ) as { hooks: { PreToolUse: { hooks: { command: string }[] }[] } };
    const command = settings.hooks.PreToolUse[0]?.hooks[0]?.command ?? '';
    // With PascalCase event names Copilot sends snake_case, Claude-compatible input.
    const body = {
      session_id: 's',
      cwd: alex,
      hook_event_name: 'PreToolUse',
      tool_name: 'bash',
      tool_input: { command: 'git push' },
    };
    const result = spawnSync('sh', ['-c', command], {
      cwd: alex,
      input: JSON.stringify(body),
      encoding: 'utf8',
      env: { ...process.env, ...env },
    });
    expect(JSON.parse(result.stdout)).toMatchObject({
      hookSpecificOutput: { permissionDecision: 'deny' },
    });
  });
});
