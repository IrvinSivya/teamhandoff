/**
 * Claude Code adapter (SPEC 8.6; verified details in docs/research/cheap-and-effective.md §2).
 *
 * - SessionStart -> `hookSpecificOutput.additionalContext`
 * - PreToolUse on Bash/PowerShell, filtered with `"if": "Bash(git push *)"` so other
 *   commands never start node -> `hookSpecificOutput.permissionDecision: "deny"`
 * - Stop -> `{"decision":"block","reason"}`, skipped when `stop_hook_active`
 * Config goes to `.claude/settings.local.json` (personal, excluded from git) so
 * teammates who don't use teamhandoff are unaffected.
 */
import fs from 'node:fs';
import path from 'node:path';
import { tryGit } from '../core/git.js';
import { appendLineOnce } from '../install/mergedriver.js';
import {
  installJsonHooks,
  launcherCommand,
  readJsonFile,
  uninstallJsonHooks,
} from './json-config.js';
import {
  obj,
  str,
  type AgentAdapter,
  type AgentInstallContext,
  type HookDecision,
  type HookEvent,
  type ParsedEvent,
  type RenderedOutput,
} from './types.js';

const SETTINGS_REL = '.claude/settings.local.json';
const HOOK_TIMEOUT_SECONDS = 15;

export function parseClaudeLike(event: HookEvent, payload: Record<string, unknown>): ParsedEvent {
  return {
    event,
    sessionId: str(payload, 'session_id'),
    cwd: str(payload, 'cwd'),
    source: str(payload, 'source'),
    command: str(obj(payload, 'tool_input'), 'command'),
    stopHookActive: payload.stop_hook_active === true,
  };
}

/** Output format shared by Claude Code and Codex (`hookSpecificOutput`). */
export function renderClaudeLike(event: HookEvent, decision: HookDecision): RenderedOutput {
  const json = (value: unknown): RenderedOutput => ({
    stdout: `${JSON.stringify(value)}\n`,
    exitCode: 0,
  });
  switch (decision.kind) {
    case 'context':
      return json({
        hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: decision.text },
      });
    case 'deny':
      return json({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: decision.reason,
        },
      });
    case 'block-stop':
      return json({ decision: 'block', reason: decision.reason });
    case 'notify':
      return json({ systemMessage: decision.text });
    case 'none':
      // Codex requires JSON on Stop; `{}` is a valid no-op for every event on both agents.
      return event === 'stop' ? json({}) : { stdout: '', exitCode: 0 };
  }
}

/**
 * The hook groups, given how to build each event's command. Shared by init (local
 * settings) and the plugin's plugins/claude/hooks/hooks.json, which a test keeps in step.
 */
export function claudeHookGroups(command: (event: HookEvent) => string): Record<string, unknown[]> {
  // onFailure "continue": if node is missing or crashes, Claude Code carries on
  // (without Git Bash on Windows a failing PreToolUse hook would otherwise block).
  // It has no effect on Stop, so Stop doesn't set it.
  const handler = (event: HookEvent, extra: Record<string, unknown> = {}) => ({
    type: 'command',
    command: command(event),
    timeout: HOOK_TIMEOUT_SECONDS,
    ...extra,
  });
  const continueOnFailure = { onFailure: 'continue' };
  // `if` keeps node from starting for every shell command. `git -C dir push` doesn't
  // start with "git push", so it gets its own filter; identical commands are run once.
  const preTool = (tool: string) => ({
    matcher: tool,
    hooks: [
      handler('pre-tool', { ...continueOnFailure, if: `${tool}(git push*)` }),
      handler('pre-tool', { ...continueOnFailure, if: `${tool}(git -C*)` }),
    ],
  });
  return {
    SessionStart: [
      {
        matcher: 'startup|resume|clear|compact',
        hooks: [handler('session-start', continueOnFailure)],
      },
    ],
    PreToolUse: [preTool('Bash'), preTool('PowerShell')],
    Stop: [{ hooks: [handler('stop')] }],
  };
}

export const claudeAdapter: AgentAdapter = {
  name: 'claude',
  executables: ['claude'],
  parse: parseClaudeLike,
  render: renderClaudeLike,
  check(ctx: AgentInstallContext) {
    launcherCommand(ctx.launcher, 'stop', 'claude'); // throws on an unsafe launcher path
    readJsonFile(path.join(ctx.root, SETTINGS_REL)); // throws on invalid JSON
  },
  install(ctx: AgentInstallContext) {
    if (pluginEnabled(ctx.home, ctx.root)) {
      return ['Claude Code: the teamhandoff plugin is enabled, so no local hooks were added'];
    }
    if (isTracked(ctx.root, SETTINGS_REL)) {
      return [
        `Claude Code: ${SETTINGS_REL} is committed to git, so teamhandoff didn't add personal hooks to it. Install the teamhandoff plugin instead, or untrack the file and run init again.`,
      ];
    }
    const file = path.join(ctx.root, SETTINGS_REL);
    const dir = path.dirname(file);
    const dirExisted = fs.existsSync(dir);
    const hooks = claudeHookGroups((event) => launcherCommand(ctx.launcher, event, 'claude'));
    installJsonHooks(file, hooks, ctx.record);
    // Recorded after the file, so uninstall removes the file first, then the empty folder.
    if (!dirExisted && !ctx.record.createdFiles.includes(dir)) ctx.record.createdFiles.push(dir);
    // Claude Code only git-excludes settings.local.json when it creates the file itself.
    appendLineOnce(path.join(ctx.commonDir, 'info', 'exclude'), `/${SETTINGS_REL}`, ctx.record);
    return [`Claude Code: hooks in ${SETTINGS_REL} (personal, not committed)`];
  },
  uninstall(ctx: AgentInstallContext) {
    // Use the recorded absolute paths: uninstall may run from another worktree.
    const suffix = path.join('.claude', 'settings.local.json');
    const files = [...ctx.record.createdFiles, ...ctx.record.jsonOriginals.map((o) => o.file)];
    for (const file of new Set(files.filter((f) => f.endsWith(suffix)))) {
      uninstallJsonHooks(file, ctx.record);
    }
    return ['Claude Code: removed teamhandoff hooks'];
  },
};

/**
 * True when the teamhandoff Claude Code plugin is enabled for this user or project.
 * Duplicate hooks would be harmless (once-only claims), just wasteful.
 */
export function pluginEnabled(home: string, root?: string): boolean {
  const files = [path.join(home, '.claude', 'settings.json')];
  if (root) files.push(path.join(root, '.claude', 'settings.json'), path.join(root, SETTINGS_REL));
  return files.some((file) => {
    try {
      const enabled = readJsonFile(file)?.enabledPlugins;
      if (typeof enabled !== 'object' || enabled === null) return false;
      return Object.entries(enabled).some(
        ([id, on]) => id.startsWith('teamhandoff@') && on === true,
      );
    } catch {
      return false; // unreadable settings: install local hooks
    }
  });
}

function isTracked(root: string, rel: string): boolean {
  return tryGit(['ls-files', '--error-unmatch', '--', rel], { cwd: root }) !== null;
}
