/**
 * Codex CLI adapter (SPEC 8.6; details in docs/research/cheap-and-effective.md §3).
 *
 * Codex's hook input and output match Claude Code's (`hookSpecificOutput`,
 * `{"decision":"block"}` on Stop, `stop_hook_active`), so parse and render are
 * shared. Differences:
 * - Hooks live in `$CODEX_HOME/hooks.json` (default `~/.codex/hooks.json`).
 * - Codex skips new or changed hooks until the user trusts them in `/hooks`, and
 *   the trust key includes each group's position. So install only appends, never
 *   reorders, and the command string never changes (the launcher behind it does).
 * - Stop requires JSON output, even for "no opinion" (`{}`).
 * - No `if` filter: the PreToolUse matcher is the shell tool only (`^Bash$`).
 */
import os from 'node:os';
import path from 'node:path';
import { parseClaudeLike, renderClaudeLike } from './claude.js';
import type { AgentAdapter, AgentInstallContext, HookEvent } from './types.js';
import { userLevelInstall } from './user-level.js';

const HOOK_TIMEOUT_SECONDS = 15;

export function codexHooksFile(ctx: Pick<AgentInstallContext, 'env' | 'home'>): string {
  const codexHome = ctx.env.CODEX_HOME ?? path.join(ctx.home || os.homedir(), '.codex');
  return path.join(codexHome, 'hooks.json');
}

export function codexHookGroups(command: (event: HookEvent) => string): Record<string, unknown[]> {
  const handler = (event: HookEvent) => ({
    type: 'command',
    command: command(event),
    timeout: HOOK_TIMEOUT_SECONDS,
    statusMessage: 'teamhandoff',
  });
  return {
    SessionStart: [{ hooks: [handler('session-start')] }],
    PreToolUse: [{ matcher: '^Bash$', hooks: [handler('pre-tool')] }],
    Stop: [{ hooks: [handler('stop')] }],
  };
}

export const codexAdapter: AgentAdapter = {
  name: 'codex',
  executables: ['codex'],
  parse: parseClaudeLike,
  render: renderClaudeLike,
  ...userLevelInstall({
    name: 'codex',
    label: 'Codex',
    file: codexHooksFile,
    groups: codexHookGroups,
    options: { appendOnly: true },
    installNotes: [
      'Codex: open /hooks in Codex and trust the 3 teamhandoff hooks; Codex skips them until you do',
    ],
    uninstallNotes: [
      'Codex: if you have hooks of your own after ours, Codex may ask you to trust them again in /hooks (it ties trust to position)',
    ],
  }),
};
