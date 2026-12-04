/**
 * Benchmark runner (SPEC 13): `npm run bench -- --agent claude --runs 5`.
 *
 * For each fixture, condition (with or without teamhandoff, detailed or terse
 * commit messages) and run, it builds a fresh repo, asks the agent the fixture's
 * questions in one headless call, and grades the reply against the answer keys.
 * Writes bench/results/<date>-<agent>.json and .md (never over an earlier file).
 *
 * Each run gets its own temp folder outside this checkout, named after the
 * project, and deleted as soon as the run ends: agents load CLAUDE.md and
 * AGENTS.md from parent folders, and can read nearby folders, so neither our own
 * files nor another condition's repo may be within reach.
 *
 * Costs real tokens: conditions x fixtures x runs agent calls. Use --dry-run to
 * build the repos and print the prompts without calling an agent.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { AGENTS, type AgentOptions } from './lib/agents.ts';
import { buildRepo, usesTeamhandoff } from './lib/build.ts';
import { gradeReply, parseAnswers } from './lib/grade.ts';
import { parseConditions, summarize, toMarkdown } from './lib/report.ts';
import type { Condition, Fixture, RunResult } from './lib/types.ts';
import { FIXTURES } from './fixtures/index.ts';

const REPO = path.resolve(import.meta.dirname, '..');

export const PROMPT_TEMPLATE = `You are {you}, working on this repository with your teammate {teammate}. You just pulled {teammate}'s latest work and are starting a new session.

Answer the questions below about where the project stands and how you would proceed. Look at anything in the repository you need, including the git history. Don't change any files.

Reply with one line per question, formatted exactly "A1: <answer>" through "A{count}: <answer>", each answer one or two sentences. Reply with nothing else.

Questions:
{questions}`;

export function promptFor(fixture: Fixture): string {
  return PROMPT_TEMPLATE.replaceAll('{you}', fixture.you.name)
    .replaceAll('{teammate}', fixture.teammate.name)
    .replaceAll('{count}', String(fixture.questions.length))
    .replaceAll(
      '{questions}',
      fixture.questions.map((question, i) => `Q${String(i + 1)}. ${question.text}`).join('\n'),
    );
}

/** Hash of everything that decides a score: the prompt and every fixture. */
export function setupHash(fixtures: readonly Fixture[]): string {
  return crypto
    .createHash('sha256')
    .update(PROMPT_TEMPLATE)
    .update(JSON.stringify(fixtures))
    .digest('hex')
    .slice(0, 12);
}

/**
 * Replace local paths and the user's name in agent output before it is saved:
 * the given folders (and their real paths), the temp folder, the home folder,
 * and the login name.
 */
export function scrub(text: string, dirs: readonly string[]): string {
  const real = (dir: string): string => {
    try {
      return fs.realpathSync(dir);
    } catch {
      return dir;
    }
  };
  const tmp = os.tmpdir();
  const home = os.homedir();
  const pairs: [string, string][] = [
    ...dirs.flatMap((dir): [string, string][] => [
      [dir, '<repo>'],
      [real(dir), '<repo>'],
    ]),
    [tmp, '<tmp>'],
    [real(tmp), '<tmp>'],
    [home, '~'],
    [real(home), '~'],
  ];
  let out = text;
  // Longest first, so a repo path is replaced before the temp folder that holds it.
  const ordered = pairs
    .filter(([from]) => from.length > 1)
    .sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of ordered) out = out.split(from).join(to);
  const user = os.userInfo().username;
  if (user.length > 2) {
    out = out.replace(new RegExp(`\\b${user.replace(/\W/g, '\\$&')}\\b`, 'g'), '<user>');
  }
  return out;
}

/** A base path whose .json and .md don't exist yet: `<base>`, else `<base>-2`, and so on. */
export function freshBase(base: string): string {
  let candidate = base;
  for (let i = 2; fs.existsSync(`${candidate}.json`) || fs.existsSync(`${candidate}.md`); i++) {
    candidate = `${base}-${String(i)}`;
  }
  return candidate;
}

/** The teamhandoff commit in use, with "-dirty" when the work tree has changes. */
function teamhandoffCommit(): string {
  const run = (args: string[]) =>
    spawnSync('git', args, { cwd: REPO, encoding: 'utf8' }).stdout.trim();
  const sha = run(['rev-parse', '--short', 'HEAD']) || 'unknown';
  return run(['status', '--porcelain']) ? `${sha}-dirty` : sha;
}

/** Did teamhandoff's session-start hook run? It records the commit the agent saw. */
function hookRan(dir: string): boolean {
  try {
    const state = JSON.parse(
      fs.readFileSync(path.join(dir, '.git', 'teamhandoff', 'state.json'), 'utf8'),
    ) as { agentSeen?: unknown };
    return typeof state.agentSeen === 'string';
  } catch {
    return false;
  }
}

export interface BenchOptions {
  agent: string;
  runs: number;
  fixtures: readonly Fixture[];
  conditions: readonly Condition[];
  agentOptions: AgentOptions;
  bin: string;
  outDir: string | null;
  concurrency: number;
  date: string;
  log: (line: string) => void;
}

interface Job {
  fixture: Fixture;
  condition: Condition;
  run: number;
}

async function runJob(job: Job, options: BenchOptions): Promise<RunResult> {
  const runner = AGENTS[options.agent];
  if (!runner) throw new Error(`unknown agent "${options.agent}"`);
  const { fixture, condition, run } = job;
  const base = { fixture: fixture.name, condition, run, total: fixture.questions.length };
  // A folder of its own, named after the project only.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'th-'));
  const dir = path.join(work, fixture.dirName);
  try {
    const home = path.join(work, '.teamhandoff-home');
    buildRepo(fixture, condition, dir, {
      bin: options.bin,
      teamhandoffHome: home,
      initAgents: runner.initAgents,
    });
    const env = { ...process.env, ...options.agentOptions.env, TEAMHANDOFF_HOME: home };
    const answer = await runner.run(promptFor(fixture), dir, { ...options.agentOptions, env });
    const parsed = parseAnswers(answer.text);
    const correct = answer.error ? [] : gradeReply(answer.text, fixture.questions);
    return {
      ...base,
      score: correct.length,
      correct,
      tokens: answer.tokens,
      costUsd: answer.costUsd,
      models: answer.models,
      durationMs: answer.durationMs,
      exitCode: answer.exitCode,
      timedOut: answer.timedOut,
      error: answer.error,
      hookRan: usesTeamhandoff(condition) ? hookRan(dir) : null,
      answers: Object.fromEntries(
        fixture.questions.map((question, i) => [
          question.id,
          scrub(parsed.get(i + 1) ?? '', [dir, work]),
        ]),
      ),
    };
  } catch (error) {
    // A failed build or call is recorded, and the rest of the benchmark goes on.
    const message = error instanceof Error ? error.message : String(error);
    return {
      ...base,
      score: 0,
      correct: [],
      tokens: null,
      costUsd: null,
      models: [],
      durationMs: 0,
      exitCode: null,
      timedOut: false,
      error: scrub(message, [dir, work]),
      hookRan: null,
      answers: {},
    };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

export async function runBench(options: BenchOptions) {
  const runner = AGENTS[options.agent];
  if (!runner) {
    throw new Error(`unknown agent "${options.agent}" (have: ${Object.keys(AGENTS).join(', ')})`);
  }
  const jobs: Job[] = [];
  // Interleave conditions so drift in the agent's service hits all of them alike.
  for (let run = 1; run <= options.runs; run++) {
    for (const fixture of options.fixtures) {
      for (const condition of options.conditions) jobs.push({ fixture, condition, run });
    }
  }

  const results: RunResult[] = [];
  let next = 0;
  const worker = async () => {
    for (let job = jobs[next++]; job; job = jobs[next++]) {
      const result = await runJob(job, options);
      results.push(result);
      const flags = [
        result.error ? `failed: ${result.error}` : '',
        result.hookRan === false ? 'hook did not run' : '',
      ].filter(Boolean);
      options.log(
        `${result.fixture} ${result.condition} run ${String(result.run)}: ` +
          `${String(result.score)}/${String(result.total)}` +
          (flags.length ? ` (${flags.join(', ')})` : ''),
      );
    }
  };
  await Promise.all(Array.from({ length: options.concurrency }, worker));

  // Stable order in the results file, whatever order the workers finished in.
  results.sort(
    (a, b) =>
      a.fixture.localeCompare(b.fixture) || a.condition.localeCompare(b.condition) || a.run - b.run,
  );
  const result = summarize({
    date: options.date,
    agent: runner.name,
    agentVersion: runner.version(options.agentOptions),
    runsPerCondition: options.runs,
    fixtures: options.fixtures,
    conditions: options.conditions,
    setupHash: setupHash(options.fixtures),
    teamhandoffCommit: teamhandoffCommit(),
    runs: results,
    notes: [
      "Each run is one headless call answering all of a fixture's questions, in a fresh repo in its own temp folder, with read and search tools and read-only git commands only.",
      'All conditions have the same commits and files. Detailed commits carry the reasons and constraints in their message bodies; terse commits keep only the subject line. "With" adds the teammate\'s handoff file and `teamhandoff init` (AGENTS.md block, CLAUDE.md import, agent hooks).',
      "The agent's user-level settings, plugins and MCP servers are left out (--setting-sources local, --strict-mcp-config); its user-level memory file, if any, loads in every condition alike.",
      'Failed runs (timeouts, errors) are counted, not scored.',
    ],
  });
  if (options.outDir) {
    fs.mkdirSync(options.outDir, { recursive: true });
    const base = freshBase(path.join(options.outDir, `${options.date}-${runner.name}`));
    fs.writeFileSync(`${base}.json`, `${JSON.stringify(result, null, 2)}\n`);
    fs.writeFileSync(`${base}.md`, toMarkdown(result));
    options.log(`wrote ${path.relative(process.cwd(), base)}.json and .md`);
  }
  return result;
}

/** A whole number within limits, or an error naming the option. */
export function intOption(value: string, name: string, min: number, max: number): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > max) {
    throw new Error(`--${name} must be a whole number from ${String(min)} to ${String(max)}`);
  }
  return number;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      agent: { type: 'string', default: 'claude' },
      runs: { type: 'string', default: '5' },
      fixtures: { type: 'string' },
      conditions: { type: 'string' },
      model: { type: 'string' },
      concurrency: { type: 'string', default: '2' },
      timeout: { type: 'string', default: '600' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(
      'Usage: npm run bench -- [--agent claude] [--runs 5] [--fixtures a,b]\n' +
        '                        [--conditions with-detailed,without-detailed,with-terse,without-terse]\n' +
        '                        [--model NAME] [--concurrency 2] [--timeout SECONDS] [--dry-run]',
    );
    return;
  }
  const wanted = values.fixtures?.split(',').map((name) => name.trim());
  const fixtures = wanted ? FIXTURES.filter((fixture) => wanted.includes(fixture.name)) : FIXTURES;
  if (wanted && fixtures.length !== wanted.length) {
    throw new Error(
      `unknown fixture in "${values.fixtures ?? ''}" (have: ${FIXTURES.map((f) => f.name).join(', ')})`,
    );
  }
  const conditions = parseConditions(values.conditions);
  const runs = intOption(values.runs, 'runs', 1, 100);
  const concurrency = intOption(values.concurrency, 'concurrency', 1, 16);
  const timeout = intOption(values.timeout, 'timeout', 10, 3600);
  const bin = path.join(REPO, 'dist', 'bin.js');
  if (!fs.existsSync(bin)) throw new Error('dist/bin.js not found: run npm run build first');

  if (values['dry-run']) {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'teamhandoff-bench-dry-'));
    for (const fixture of fixtures) {
      for (const condition of conditions) {
        const dir = path.join(work, condition, fixture.dirName);
        buildRepo(fixture, condition, dir, {
          bin,
          teamhandoffHome: path.join(work, 'home'),
          initAgents: 'none',
        });
        console.log(`built ${dir}`);
      }
      console.log(`\n--- prompt for ${fixture.name} ---\n${promptFor(fixture)}\n`);
    }
    return;
  }

  await runBench({
    agent: values.agent,
    runs,
    fixtures,
    conditions,
    agentOptions: {
      ...(values.model ? { model: values.model } : {}),
      timeoutMs: timeout * 1000,
    },
    bin,
    outDir: path.join(REPO, 'bench', 'results'),
    concurrency,
    date: new Date().toISOString().slice(0, 10),
    log: (line) => {
      console.log(line);
    },
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  main().catch((error: unknown) => {
    console.error(`bench: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
