/** `teamhandoff doctor`: diagnose the setup (git, hooks, runtime, launcher, agent CLIs). */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { gitConfig, gitVersion, supportsConfigHooks } from '../core/git.js';
import { readState } from '../core/state.js';
import { findExecutable } from '../core/which.js';
import { resolveRepo } from '../core/paths.js';
import { launcherPath } from '../install/agents.js';
import { dispatcherPath, runtimeDir } from '../install/runtime.js';
import { VERSION } from '../version.js';
import { parse } from './args.js';
import { printJson, type Command } from './types.js';

const AGENT_CLIS = ['claude', 'codex', 'gemini', 'cursor-agent', 'copilot'] as const;

export const doctorCommand: Command = {
  name: 'doctor',
  summary: 'Diagnose git, hooks, runtime and agent CLIs',
  help: `Usage: teamhandoff doctor [--json]

Examples:
  teamhandoff doctor
`,
  run(args, ctx) {
    const { values } = parse(args, { json: { type: 'boolean' } });
    const repo = resolveRepo(ctx.cwd);
    const version = gitVersion(repo.root);
    const state = readState(repo.stateDir);
    const report = {
      teamhandoff: VERSION,
      node: process.version,
      git: version ? version.join('.') : null,
      gitConfigHooks: supportsConfigHooks(version),
      coreHooksPath: gitConfig('core.hooksPath', repo.root),
      installed: state.install !== null,
      hookMode: state.install?.hookMode ?? null,
      runtime: fs.existsSync(runtimeDir(repo.stateDir)),
      dispatcher: fs.existsSync(dispatcherPath(repo.stateDir)),
      launcher: fs.existsSync(launcherPath(ctx.env)),
      configuredAgents: state.install?.agents ?? [],
      agents: Object.fromEntries(
        AGENT_CLIS.map((name) => {
          const exe = findExecutable(name, ctx.env);
          return [name, exe === null ? null : (versionOf(exe) ?? 'found')];
        }),
      ) as Record<(typeof AGENT_CLIS)[number], string | null>,
    };
    if (values.json) {
      printJson(ctx, report);
      return Promise.resolve(0);
    }
    const ok = (flag: boolean): string => (flag ? 'ok' : 'missing');
    ctx.stdout(
      [
        `teamhandoff ${report.teamhandoff}, node ${report.node}, git ${report.git ?? 'not found'}`,
        `git config hooks (2.54+): ${report.gitConfigHooks ? 'supported' : 'not supported, using fallback'}`,
        `core.hooksPath: ${report.coreHooksPath ?? 'unset'}`,
        `installed: ${report.installed ? `yes (hooks: ${report.hookMode ?? 'none'})` : 'no, run: npx teamhandoff init'}`,
        `runtime: ${ok(report.runtime)}, dispatcher: ${ok(report.dispatcher)}, agent hook launcher: ${ok(report.launcher)}`,
        `agents with hooks: ${report.configuredAgents.join(', ') || 'none'}`,
        ...AGENT_CLIS.map((name) => `  ${name}: ${report.agents[name] ?? 'not found'}`),
        'Note: IDEs that bundle their own git (GitHub Desktop, some JetBrains setups) may be older than 2.54 and skip config hooks.',
      ].join('\n') + '\n',
    );
    return Promise.resolve(0);
  },
};

/**
 * First line of `<exe> --version`, or null. Runs without a shell and with a short
 * timeout; Windows .cmd shims can't start this way and simply report "found".
 */
function versionOf(exe: string): string | null {
  const result = spawnSync(exe, ['--version'], { encoding: 'utf8', timeout: 5000 });
  if (result.status !== 0 || typeof result.stdout !== 'string') return null;
  return result.stdout.split(/\r?\n/)[0]?.trim() || null;
}
