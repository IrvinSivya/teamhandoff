/**
 * Install and uninstall for agents whose hooks live in a user-level config file
 * (Codex, Gemini CLI, Cursor, Copilot). The file is shared by every repo on the
 * machine; src/install/user-hooks.ts keeps track of which repos use it.
 */
import path from 'node:path';
import { installUserHooks, uninstallUserHooks } from '../install/user-hooks.js';
import { launcherCommand, readJsonFile, type JsonHookOptions } from './json-config.js';
import type { AgentAdapter, AgentInstallContext, AgentName, HookEvent } from './types.js';

export interface UserLevelSpec {
  name: AgentName;
  /** Human name for notes, e.g. "Codex". */
  label: string;
  /** Absolute path of the config file. */
  file: (ctx: AgentInstallContext) => string;
  /** Hook groups by the agent's own event names, given each event's command. */
  groups: (command: (event: HookEvent) => string) => Record<string, unknown[]>;
  options?: JsonHookOptions;
  /** Extra lines for the user after install (trust steps, known limits). */
  installNotes?: readonly string[];
  /** Extra lines after the hooks were removed. */
  uninstallNotes?: readonly string[];
}

export function userLevelInstall(
  spec: UserLevelSpec,
): Pick<AgentAdapter, 'check' | 'install' | 'uninstall'> {
  const target = (ctx: AgentInstallContext) => ({
    home: path.dirname(ctx.launcher),
    agent: spec.name,
    commonDir: ctx.commonDir,
    file: spec.file(ctx),
  });
  return {
    check(ctx) {
      launcherCommand(ctx.launcher, 'stop', spec.name); // throws on an unsafe launcher path
      readJsonFile(spec.file(ctx)); // throws on invalid JSON
    },
    install(ctx) {
      const file = spec.file(ctx);
      const groups = spec.groups((event) => launcherCommand(ctx.launcher, event, spec.name));
      installUserHooks(target(ctx), groups, spec.options);
      return [`${spec.label}: hooks in ${file} (user-level)`, ...(spec.installNotes ?? [])];
    },
    uninstall(ctx) {
      const removed = uninstallUserHooks(target(ctx), spec.options);
      if (!removed) {
        return [
          `${spec.label}: kept the user-level hooks; other repos on this machine still use teamhandoff`,
        ];
      }
      return [
        `${spec.label}: removed teamhandoff hooks from ${spec.file(ctx)}`,
        ...(spec.uninstallNotes ?? []),
      ];
    },
  };
}
