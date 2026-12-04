/**
 * Install agent hooks during init (SPEC 11 step 7): the shared launcher in the
 * user's home folder, then each chosen adapter's config. Uninstall removes each
 * adapter's entries; the launcher stays because other repos may use it, and it is
 * inert where teamhandoff isn't installed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ADAPTERS } from '../agents/registry.js';
import { AGENT_NAMES, type AgentInstallContext, type AgentName } from '../agents/types.js';
import { UserError } from '../core/errors.js';
import { emptyInstallRecord, type InstallRecord } from '../core/state.js';
import { findExecutable } from '../core/which.js';
import type { InitStepContext } from './init.js';
import { defaultRuntimeSource } from './runtime.js';

/** Folder for the user-level launcher; override with TEAMHANDOFF_HOME. */
export function teamhandoffHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.TEAMHANDOFF_HOME ?? path.join(os.homedir(), '.teamhandoff');
}

export function launcherPath(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(teamhandoffHome(env), 'hook.mjs');
}

/** The launcher source shipped in the package: `<package>/hooks/launch.mjs`. */
export function launcherSource(runtimeSource = defaultRuntimeSource()): string {
  return path.resolve(runtimeSource, '..', 'hooks', 'launch.mjs');
}

/** Copy the launcher into place (overwriting older versions; it is backward compatible). */
export function installLauncher(source: string, env: NodeJS.ProcessEnv = process.env): string {
  const target = launcherPath(env);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const content = fs.readFileSync(source);
  if (!fs.existsSync(target) || !fs.readFileSync(target).equals(content))
    fs.writeFileSync(target, content);
  return target;
}

/** Parse `--agents claude,codex` (or `none`). */
export function parseAgentList(value: string): AgentName[] {
  if (value.trim() === 'none') return [];
  const names = value
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  for (const name of names) {
    if (!(AGENT_NAMES as readonly string[]).includes(name)) {
      throw new UserError(
        `Unknown agent "${name}". Choose from: ${AGENT_NAMES.join(', ')}, or none.`,
      );
    }
  }
  return names as AgentName[];
}

/** Agents that look installed: their CLI is on PATH or their config folder exists. */
export function detectInstalledAgents(env: NodeJS.ProcessEnv = process.env): AgentName[] {
  const home = os.homedir();
  const configDirs: Record<AgentName, string> = {
    claude: '.claude',
    codex: '.codex',
    gemini: '.gemini',
    cursor: '.cursor',
    copilot: '.copilot',
  };
  return AGENT_NAMES.filter((name) => {
    const adapter = ADAPTERS[name];
    return (
      adapter.executables.some((exe) => findExecutable(exe, env)) ||
      fs.existsSync(path.join(home, configDirs[name]))
    );
  });
}

export interface AgentStepOptions {
  agents: AgentName[] | null;
  runtimeSource?: string | undefined;
  env?: NodeJS.ProcessEnv;
}

/**
 * A check init runs before changing anything: every agent named with --agents must
 * be able to install (safe launcher path, readable config files). Throws a
 * UserError if not. Auto-detected agents are checked in the install step instead,
 * where a problem skips that agent with a note: the user didn't ask for it, so it
 * shouldn't stop init.
 */
export function agentPreflight(options: AgentStepOptions) {
  return (repo: { root: string; commonDir: string }): void => {
    const env = options.env ?? process.env;
    const agents = options.agents ?? [];
    const ctx = makeContext(
      repo.root,
      repo.commonDir,
      launcherPath(env),
      emptyInstallRecord(),
      env,
    );
    for (const name of agents) ADAPTERS[name].check(ctx);
  };
}

/** An init step that installs the launcher and the chosen agents' hooks. */
export function agentInstallStep(options: AgentStepOptions) {
  return (ctx: InitStepContext): string[] => {
    const env = options.env ?? process.env;
    const agents = options.agents ?? detectInstalledAgents(env);
    if (agents.length === 0) {
      return ['agents: none configured; the AGENTS.md block and git pre-push still work'];
    }
    const launcher = installLauncher(launcherSource(options.runtimeSource), env);
    const installCtx = makeContext(ctx.repo.root, ctx.repo.commonDir, launcher, ctx.record, env);
    const notes: string[] = [];
    for (const name of agents) {
      if (options.agents === null) {
        try {
          ADAPTERS[name].check(installCtx);
        } catch (error) {
          if (!(error instanceof UserError)) throw error;
          notes.push(`${name}: skipped. ${error.message}`);
          continue;
        }
      }
      notes.push(...ADAPTERS[name].install(installCtx));
      if (!ctx.record.agents.includes(name)) ctx.record.agents.push(name);
    }
    return notes;
  };
}

/** An uninstall step that removes every recorded agent's hooks. */
export function agentUninstallStep(env: NodeJS.ProcessEnv = process.env) {
  return (ctx: { repo: { root: string; commonDir: string }; record: InstallRecord }): string[] => {
    const installCtx = makeContext(
      ctx.repo.root,
      ctx.repo.commonDir,
      launcherPath(env),
      ctx.record,
      env,
    );
    // The record comes from state.json, so check each name before trusting it.
    return ctx.record.agents.flatMap((name) =>
      (AGENT_NAMES as readonly string[]).includes(name)
        ? ADAPTERS[name as AgentName].uninstall(installCtx)
        : [],
    );
  };
}

function makeContext(
  root: string,
  commonDir: string,
  launcher: string,
  record: InstallRecord,
  env: NodeJS.ProcessEnv,
): AgentInstallContext {
  return { root, commonDir, launcher, record, home: os.homedir(), env };
}
