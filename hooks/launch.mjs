#!/usr/bin/env node
/**
 * teamhandoff hook launcher.
 *
 * Agent hook configs (Claude Code, Codex, Gemini CLI, Cursor, Copilot) call this
 * file: `node launch.mjs <event> --agent <name>`. It finds the teamhandoff runtime
 * that `teamhandoff init` installed in the current repo's git folder
 * (`<git common dir>/teamhandoff/runtime/`) and hands over to it.
 *
 * In a repo that doesn't use teamhandoff, or on any error, it prints the agent's
 * "allow / no-op" output and exits 0, so it never blocks an agent. It is plain
 * JavaScript with no dependencies and no build step, and its command line never
 * changes, because some agents (Codex) tie hook trust to the exact command.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);

/**
 * Output that means "no opinion" for each agent and event. Cursor treats empty
 * output on pre-tool as malformed, and Codex requires JSON on stop. Mirrors
 * src/agents/noop.ts (a test keeps them in step).
 */
function noop() {
  const agentIndex = args.indexOf('--agent');
  const agent = agentIndex >= 0 ? args[agentIndex + 1] : '';
  if (agent === 'cursor' && args[0] === 'pre-tool') {
    process.stdout.write('{"permission":"allow"}\n');
  } else if ((agent === 'codex' || agent === 'claude') && args[0] === 'stop') {
    process.stdout.write('{}\n');
  }
  process.exitCode = 0;
}

/** Walk up from `start` to the nearest `.git` and return the git common dir, or null. */
function findCommonDir(start) {
  let dir = path.resolve(start);
  for (;;) {
    const dotGit = path.join(dir, '.git');
    let stat;
    try {
      stat = fs.statSync(dotGit);
    } catch {
      stat = undefined;
    }
    if (stat?.isDirectory()) return dotGit;
    if (stat?.isFile()) {
      // Linked worktree or submodule: ".git" is a file containing "gitdir: <path>".
      const match = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'));
      if (!match) return null;
      const gitDir = path.resolve(dir, match[1].trim());
      const commonFile = path.join(gitDir, 'commondir');
      return fs.existsSync(commonFile)
        ? path.resolve(gitDir, fs.readFileSync(commonFile, 'utf8').trim())
        : gitDir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Read all of stdin (the agent's JSON). Empty when stdin is a terminal. */
async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * The folder the agent is working in, from its payload. Hooks from user-level
 * config may run somewhere else entirely (Cursor runs them from ~/.cursor), so
 * the payload wins over our own working directory.
 */
function payloadDir(input) {
  try {
    const payload = JSON.parse(input);
    const roots = Array.isArray(payload.workspace_roots) ? payload.workspace_roots : [];
    for (const dir of [payload.cwd, roots[0]]) {
      if (typeof dir === 'string' && dir && fs.statSync(dir).isDirectory()) return dir;
    }
  } catch {
    // not JSON, or the folder is gone: use our own working directory
  }
  return null;
}

async function run() {
  if (process.env.TEAMHANDOFF_NESTED === '1' || process.env.TEAMHANDOFF_SKIP === '1') return noop();
  const input = await readStdin();
  const start = payloadDir(input) ?? process.cwd();
  const commonDir = findCommonDir(start);
  const entry = commonDir && path.join(commonDir, 'teamhandoff', 'runtime', 'cli.js');
  if (!entry || !fs.existsSync(entry)) return noop();
  process.chdir(start);
  const { main, processContext } = await import(pathToFileURL(entry).href);
  // We already consumed stdin, so hand the runtime the text we read.
  await main(['hook', ...args], { ...processContext(), readStdin: async () => input });
  // Agents read decisions from the JSON on stdout. A non-zero exit means "block" to
  // Claude (2) and Copilot (any), so a teamhandoff error must never produce one.
  process.exitCode = 0;
}

run().catch(() => noop());
