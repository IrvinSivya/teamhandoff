/** `teamhandoff doctor`: diagnose the setup (git, hooks, runtime, agent CLIs). */
import fs from 'node:fs';
import { gitConfig, gitVersion, supportsConfigHooks } from '../core/git.js';
import { readState } from '../core/state.js';
import { findExecutable } from '../core/which.js';
import { resolveRepo } from '../core/paths.js';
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
      agents: Object.fromEntries(
        AGENT_CLIS.map((name) => [name, findExecutable(name, ctx.env) !== null]),
      ),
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
        `runtime: ${ok(report.runtime)}, dispatcher: ${ok(report.dispatcher)}`,
        `agent CLIs: ${AGENT_CLIS.map((name) => `${name} ${report.agents[name] ? 'found' : '-'}`).join(', ')}`,
      ].join('\n') + '\n',
    );
    return Promise.resolve(0);
  },
};
