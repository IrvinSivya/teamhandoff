/**
 * Agent adapter contract tests: recorded stdin payloads parse into the neutral
 * event, decisions render as the exact JSON each agent documents, and config
 * edits are idempotent and reversible.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  claudeAdapter,
  claudeHookGroups,
  parseClaudeLike,
  pluginEnabled,
  renderClaudeLike,
} from '../../src/agents/claude.js';
import { detectAgent } from '../../src/agents/detect.js';
import {
  installJsonHooks,
  launcherCommand,
  isOurCommand,
  readJsonFile,
  uninstallJsonHooks,
} from '../../src/agents/json-config.js';
import { emptyInstallRecord } from '../../src/core/state.js';
import { isCodePath } from '../../src/hooks/agent-events.js';
import { claimOnce } from '../../src/hooks/once.js';
import { findGitPushes, isGitPush } from '../../src/hooks/push-detect.js';
import { parseAgentList } from '../../src/install/agents.js';
import { cleanupTempDirs, tempDir } from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const fixture = (name: string): Record<string, unknown> =>
  JSON.parse(
    fs.readFileSync(path.join(import.meta.dirname, '../fixtures/agents/claude', name), 'utf8'),
  ) as Record<string, unknown>;

describe('Claude Code payloads', () => {
  it('parses SessionStart', () => {
    const event = parseClaudeLike('session-start', fixture('session-start.json'));
    expect(event).toMatchObject({ sessionId: '7f3c2a10-1b2c-4d5e-8f90-123456789abc' });
    expect(event).toMatchObject({ cwd: '/repo', source: 'startup', stopHookActive: false });
  });

  it('parses PreToolUse', () => {
    const event = parseClaudeLike('pre-tool', fixture('pre-tool.json'));
    expect(event.command).toBe('git push origin main');
  });

  it('parses Stop', () => {
    const payload = { ...fixture('stop.json'), stop_hook_active: true };
    expect(parseClaudeLike('stop', payload).stopHookActive).toBe(true);
  });

  it('is detected as Claude, not Cursor or Copilot', () => {
    for (const name of ['session-start.json', 'pre-tool.json', 'stop.json']) {
      expect(detectAgent('claude', fixture(name))).toBe('claude');
    }
  });
});

describe('Claude Code output', () => {
  const parse = (text: string): unknown => JSON.parse(text);

  it('injects context at session start', () => {
    const out = renderClaudeLike('session-start', { kind: 'context', text: 'hello' });
    expect(parse(out.stdout)).toEqual({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'hello' },
    });
    expect(out.exitCode).toBe(0);
  });

  it('denies a push with the reason', () => {
    const out = renderClaudeLike('pre-tool', { kind: 'deny', reason: 'update it' });
    expect(parse(out.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: 'update it',
      },
    });
  });

  it('blocks stop once', () => {
    const out = renderClaudeLike('stop', { kind: 'block-stop', reason: 'record it' });
    expect(parse(out.stdout)).toEqual({ decision: 'block', reason: 'record it' });
  });

  it('says nothing when there is nothing to say', () => {
    expect(renderClaudeLike('session-start', { kind: 'none' }).stdout).toBe('');
    expect(renderClaudeLike('pre-tool', { kind: 'none' }).stdout).toBe('');
    expect(renderClaudeLike('stop', { kind: 'none' }).stdout).toBe('{}\n');
  });
});

describe('detectAgent', () => {
  it('trusts the payload shape over the flag', () => {
    expect(detectAgent('claude', { conversation_id: 'x', hook_event_name: 'preToolUse' })).toBe(
      'cursor',
    );
    expect(detectAgent('claude', { toolName: 'bash', toolArgs: '{}' })).toBe('copilot');
    expect(detectAgent('claude', { hook_event_name: 'BeforeTool' })).toBe('gemini');
    expect(detectAgent('codex', { turn_id: 't', session_id: 's' })).toBe('codex');
    expect(detectAgent('claude', { turn_id: 't', session_id: 's' })).toBe('claude');
  });
});

describe('isGitPush', () => {
  const pushes = [
    'git push',
    'git push origin main',
    'npm test && git push',
    'cd app; git push -u origin HEAD',
    'git -C ../repo push',
    'git -c core.sshCommand=ssh push --force-with-lease',
    'GIT_TRACE=1 git push',
    '/usr/bin/git push',
    '"git" push',
    'echo ok | git push',
    'sudo -E git push',
    'env FOO=1 git push',
    'git -C "my dir" push',
    "git -c 'a=b c' push",
    '(cd app && git push)',
    '"C:\\Program Files\\Git\\bin\\git.exe" push',
  ];
  const notPushes = [
    'git status',
    'git pushd',
    'echo git push-ish',
    'npm run push',
    'git log --push',
    "grep -rn 'git push' .",
    'git commit -m "wip; git push later"',
    'gh pr create --body "run git push first"',
    'echo git push',
    '# git push',
  ];

  it.each(pushes)('detects %s', (command) => {
    expect(isGitPush(command)).toBe(true);
  });
  it.each(notPushes)('ignores %s', (command) => {
    expect(isGitPush(command)).toBe(false);
  });

  it.each([
    ['git push', ['']],
    ['cd ../api && git push', ['../api']],
    ['git -C sub push', ['sub']],
    ['cd /abs; git -C sub push', ['/abs/sub']],
    ['cd C:\\work\\api; git push', ['C:\\work\\api']],
    ['cd a && git push && cd b && git push', ['a', 'a/b']],
    ['cd $HOME/x && git push', ['']],
    ['cd - && git push', ['']],
    ['cd ~/api && git push', ['']],
    ['cd "C:\\Users\\RUNNER~1\\Temp\\x" && git push', ['C:\\Users\\RUNNER~1\\Temp\\x']],
    ['FOO=1 cd web && git push', ['web']],
    ['cd "my app" && git push', ['my app']],
    ['git status', []],
  ])('finds where %s pushes', (command, dirs) => {
    expect(findGitPushes(command).map((push) => push.dir)).toEqual(dirs);
  });

  it('handles very long input quickly', () => {
    const start = performance.now();
    isGitPush(`git ${'-x '.repeat(50_000)}push`);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it.each([
    ['TEAMHANDOFF_SKIP=1 git push', true],
    ['env TEAMHANDOFF_SKIP=1 git push', true],
    ['export TEAMHANDOFF_SKIP=1; git push', true],
    ['echo TEAMHANDOFF_SKIP=1 && git push', false],
    ['git push # TEAMHANDOFF_SKIP=1', false],
    ['TEAMHANDOFF_SKIP=10 git push', false],
  ])('skip for %s is %s', (command, skipped) => {
    expect(findGitPushes(command)[0]?.skipped).toBe(skipped);
  });
});

describe('launcherCommand', () => {
  it('builds a quoted node command with forward slashes', () => {
    expect(launcherCommand('C:\\Users\\a b\\.teamhandoff\\hook.mjs', 'stop', 'claude')).toBe(
      'node "C:/Users/a b/.teamhandoff/hook.mjs" stop --agent claude',
    );
  });

  it('accepts letters, spaces and apostrophes', () => {
    expect(launcherCommand("C:\\Users\\José O'Neil\\hook.mjs", 'stop', 'claude')).toContain(
      "José O'Neil",
    );
  });

  it.each([
    '/home/a"b/hook.mjs',
    '/home/$(id)/hook.mjs',
    '/home/`x`/hook.mjs',
    '/a%b%/hook.mjs',
    '/a\nb/hook.mjs',
  ])('refuses a path a shell would interpret: %s', (launcher) => {
    expect(() => launcherCommand(launcher, 'stop', 'claude')).toThrow(/TEAMHANDOFF_HOME/);
  });
});

describe('isOurCommand', () => {
  it('matches only commands teamhandoff builds', () => {
    expect(isOurCommand('node "/any/where/hook.mjs" stop --agent claude')).toBe(true);
    expect(isOurCommand(launcherCommand('C:\\x\\hook.mjs', 'pre-tool', 'cursor'))).toBe(true);
    expect(isOurCommand('node "/x/hook.mjs" stop --agent claude; rm -rf /')).toBe(false);
    expect(isOurCommand('node "/x/other.mjs" stop --agent claude')).toBe(false);
    expect(isOurCommand('say done')).toBe(false);
  });
});

describe('JSON hook config', () => {
  const additions = {
    Stop: [{ hooks: [{ type: 'command', command: 'node "/h/hook.mjs" stop --agent claude' }] }],
  };

  it('keeps the user hooks, is idempotent, and restores the original text', () => {
    const file = path.join(tempDir(), 'settings.local.json');
    const original =
      '{\n    "permissions": { "allow": ["Bash(ls)"] },\n    "hooks": { "Stop": [ { "hooks": [ { "type": "command", "command": "say done" } ] } ] }\n}\n';
    fs.writeFileSync(file, original);
    const record = emptyInstallRecord();
    installJsonHooks(file, additions, record);
    const once = fs.readFileSync(file, 'utf8');
    installJsonHooks(file, additions, record);
    expect(fs.readFileSync(file, 'utf8')).toBe(once);
    expect(once).toContain('say done');
    expect(once).toContain('hook.mjs');
    uninstallJsonHooks(file, record);
    expect(fs.readFileSync(file, 'utf8')).toBe(original);
  });

  it('deletes a file it created', () => {
    const file = path.join(tempDir(), 'settings.local.json');
    const record = emptyInstallRecord();
    installJsonHooks(file, additions, record);
    uninstallJsonHooks(file, record);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('keeps settings the user added later', () => {
    const file = path.join(tempDir(), 'settings.local.json');
    const record = emptyInstallRecord();
    installJsonHooks(file, additions, record);
    const config = readJsonFile(file) ?? {};
    fs.writeFileSync(file, JSON.stringify({ ...config, model: 'opus' }));
    uninstallJsonHooks(file, record);
    expect(readJsonFile(file)).toEqual({ model: 'opus' });
  });

  it('refuses to edit invalid JSON', () => {
    const file = path.join(tempDir(), 'settings.local.json');
    fs.writeFileSync(file, '{ "hooks": ');
    expect(() => {
      installJsonHooks(file, additions, emptyInstallRecord());
    }).toThrow(/isn't valid JSON/);
    expect(fs.readFileSync(file, 'utf8')).toBe('{ "hooks": ');
  });
});

describe('Claude Code install', () => {
  it('registers the three events with the push filter and a timeout', () => {
    const root = tempDir();
    const commonDir = path.join(root, '.git');
    const record = emptyInstallRecord();
    const ctx = { root, commonDir, launcher: '/h/.teamhandoff/hook.mjs', record, home: root };
    claudeAdapter.install(ctx);
    const config = readJsonFile(path.join(root, '.claude/settings.local.json'));
    const text = JSON.stringify(config);
    expect(text).toContain('"if":"Bash(git push*)"');
    expect(text).toContain('"timeout":15');
    expect(Object.keys(config?.hooks ?? {})).toEqual(['SessionStart', 'PreToolUse', 'Stop']);
    expect(fs.readFileSync(path.join(commonDir, 'info/exclude'), 'utf8')).toContain(
      '/.claude/settings.local.json',
    );
  });
});

describe('small helpers', () => {
  it('claimOnce lets exactly one caller through', () => {
    const dir = tempDir();
    expect(claimOnce(dir, 'k')).toBe(true);
    expect(claimOnce(dir, 'k')).toBe(false);
    expect(claimOnce(dir, 'other')).toBe(true);
  });

  it('isCodePath skips docs and handoff files', () => {
    expect(isCodePath('src/a.ts')).toBe(true);
    expect(isCodePath('README.md')).toBe(false);
    expect(isCodePath('docs/guide.html')).toBe(false);
    expect(isCodePath('.teamhandoff/alex.md')).toBe(false);
  });

  it('parseAgentList validates names', () => {
    expect(parseAgentList('claude, codex')).toEqual(['claude', 'codex']);
    expect(parseAgentList('none')).toEqual([]);
    expect(() => parseAgentList('claud')).toThrow(/Unknown agent/);
  });
});

describe('Claude Code plugin packaging', () => {
  const root = path.join(import.meta.dirname, '../..');
  const json = (rel: string) =>
    JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8')) as Record<string, unknown>;

  it('hooks/hooks.json registers the same hooks as init, through the plugin root', () => {
    const plugin = json('hooks/hooks.json');
    const expected = claudeHookGroups(
      (event) => `node "\${CLAUDE_PLUGIN_ROOT}/hooks/launch.mjs" ${event} --agent claude`,
    );
    expect(plugin.hooks).toEqual(expected);
  });

  it('plugin and marketplace names match', () => {
    const manifest = json('.claude-plugin/plugin.json');
    const market = json('.claude-plugin/marketplace.json') as {
      plugins: { name: string; source: string }[];
    };
    expect(manifest.name).toBe('teamhandoff');
    expect(market.plugins[0]).toMatchObject({ name: manifest.name, source: './' });
  });

  it('init skips local hooks when the plugin is enabled', () => {
    const home = tempDir();
    fs.mkdirSync(path.join(home, '.claude'));
    fs.writeFileSync(
      path.join(home, '.claude/settings.json'),
      JSON.stringify({ enabledPlugins: { 'teamhandoff@teamhandoff': true } }),
    );
    expect(pluginEnabled(home)).toBe(true);
    const repo = tempDir();
    const ctx = {
      root: repo,
      commonDir: path.join(repo, '.git'),
      launcher: '/h/hook.mjs',
      record: emptyInstallRecord(),
      home,
    };
    expect(claudeAdapter.install(ctx)[0]).toContain('plugin is enabled');
    expect(fs.existsSync(path.join(repo, '.claude'))).toBe(false);
  });
});
