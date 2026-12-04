/**
 * The benchmark with real git (bench/, SPEC 13): fixture repos are built the same
 * across conditions apart from teamhandoff and commit style, and a whole run
 * against a stub agent writes the results JSON and markdown table.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURES } from '../../bench/fixtures/index.ts';
import { buildRepo } from '../../bench/lib/build.ts';
import type { BenchResult, Fixture } from '../../bench/lib/types.ts';
import { runBench } from '../../bench/run.ts';
import { git } from '../../src/core/git.js';
import { BIN, cleanupTempDirs, tempDir } from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const fixture = FIXTURES[0] as Fixture;
const STUB = path.resolve(import.meta.dirname, '../fixtures/stub-bench-agent.mjs');

function build(condition: Parameters<typeof buildRepo>[1], initAgents = 'claude') {
  const dir = path.join(tempDir('th-bench-'), 'repo');
  const home = tempDir('th-bench-home-');
  const built = buildRepo(fixture, condition, dir, { bin: BIN, teamhandoffHome: home, initAgents });
  return { ...built, home };
}

describe('buildRepo', () => {
  it('with and without differ only by the handoff commit and init', () => {
    const withRepo = build('with-detailed');
    const without = build('without-detailed');
    // Same commits from the teammate, so the same shas (fixed dates and identities).
    expect(withRepo.shas).toEqual(without.shas);
    expect(git(['rev-parse', 'HEAD~1'], { cwd: withRepo.dir })).toBe(
      git(['rev-parse', 'HEAD'], { cwd: without.dir }),
    );
    // The extra commit adds only the teammate's handoff, by the teammate.
    expect(git(['show', '--name-only', '--format=%an', 'HEAD'], { cwd: withRepo.dir })).toBe(
      `${fixture.teammate.name}\n\n.teamhandoff/${fixture.teammate.slug}.md`,
    );
    const handoff = fs.readFileSync(
      path.join(withRepo.dir, '.teamhandoff', `${fixture.teammate.slug}.md`),
      'utf8',
    );
    expect(handoff).toContain(`| ${withRepo.shas[2] ?? ''}`);
    expect(handoff).not.toContain('{{sha:');
    // init ran as you: your file, AGENTS.md, CLAUDE.md and Claude hooks.
    expect(fs.existsSync(path.join(withRepo.dir, '.teamhandoff', `${fixture.you.slug}.md`))).toBe(
      true,
    );
    expect(
      fs.readFileSync(path.join(withRepo.dir, '.claude', 'settings.local.json'), 'utf8'),
    ).toContain('session-start');
    expect(fs.existsSync(path.join(withRepo.home, 'hook.mjs'))).toBe(true);
    expect(git(['config', 'user.name'], { cwd: withRepo.dir })).toBe(fixture.you.name);
    // Without: no trace of teamhandoff.
    for (const name of ['.teamhandoff', 'AGENTS.md', 'CLAUDE.md', '.claude']) {
      expect(fs.existsSync(path.join(without.dir, name))).toBe(false);
    }
  });

  it('terse commits keep only the subject line; files are the same', () => {
    const detailed = build('without-detailed');
    const terse = build('without-terse');
    const messages = (dir: string) => git(['log', '--reverse', '--format=%B%x00'], { cwd: dir });
    expect(messages(terse.dir)).not.toContain('edge runtime');
    expect(messages(detailed.dir)).toContain('edge runtime');
    expect(git(['rev-parse', 'HEAD^{tree}'], { cwd: terse.dir })).toBe(
      git(['rev-parse', 'HEAD^{tree}'], { cwd: detailed.dir }),
    );
    const subjects = git(['log', '--reverse', '--format=%s'], { cwd: terse.dir }).split('\n');
    expect(subjects).toEqual(fixture.commits.map((commit) => commit.message.split('\n')[0]));
  });

  it("isn't affected by the user's global git config", () => {
    const home = tempDir('th-bench-gitconfig-');
    const config = path.join(home, '.gitconfig');
    fs.writeFileSync(config, '[commit]\n\tgpgsign = true\n[user]\n\tsigningkey = nope\n');
    const previous = process.env.GIT_CONFIG_GLOBAL;
    process.env.GIT_CONFIG_GLOBAL = config;
    try {
      expect(() => build('without-terse')).not.toThrow();
    } finally {
      if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL;
      else process.env.GIT_CONFIG_GLOBAL = previous;
    }
  });
});

describe('runBench with a stub agent', () => {
  it('runs every fixture, condition and run, then writes JSON and markdown', async () => {
    const outDir = tempDir('th-bench-out-');
    const lines: string[] = [];
    const result = await runBench({
      agent: 'claude',
      runs: 2,
      fixtures: [fixture],
      conditions: ['with-terse', 'without-terse'],
      agentOptions: { command: process.execPath, prefixArgs: [STUB], timeoutMs: 30_000 },
      bin: BIN,
      outDir,
      concurrency: 2,
      date: '2026-12-04',
      log: (line) => lines.push(line),
    });
    expect(result.runs).toHaveLength(4);
    expect(lines.filter((line) => line.startsWith(`${fixture.name} `))).toHaveLength(4);
    expect(result.agentVersion).toBe('9.9.9 (Stub Agent)');
    expect(result.models).toEqual(['stub-model']);
    const withScore = result.conditions['with-terse']?.mean ?? 0;
    expect(withScore).toBeGreaterThan(50);
    expect(result.conditions['without-terse']?.mean).toBe(0);
    expect(result.conditions['with-terse']?.tokens).toEqual({
      input: 200,
      output: 100,
      cacheRead: 2000,
      cacheCreation: 20,
    });

    const saved = JSON.parse(
      fs.readFileSync(path.join(outDir, '2026-12-04-claude.json'), 'utf8'),
    ) as BenchResult;
    expect(saved.conditions['with-terse']?.mean).toBe(withScore);
    expect(saved.runs.map((run) => `${run.condition}:${String(run.run)}`)).toEqual([
      'with-terse:1',
      'with-terse:2',
      'without-terse:1',
      'without-terse:2',
    ]);
    // Local paths in answers are replaced before they are saved.
    const last = saved.runs[0]?.answers[fixture.questions[12]?.id ?? ''] ?? '';
    expect(last).toContain('<repo>/README.md');
    expect(JSON.stringify(saved)).not.toContain(os.tmpdir());
    expect(JSON.stringify(saved)).not.toContain(os.homedir());
    const md = fs.readFileSync(path.join(outDir, '2026-12-04-claude.md'), 'utf8');
    expect(md).toContain('| With teamhandoff, terse commits |');
    expect(md).toContain('9.9.9 (Stub Agent)');
  });

  it('a timed-out agent scores 0 and is marked', async () => {
    const sleeper = path.join(tempDir('th-bench-sleep-'), 'sleep.mjs');
    fs.writeFileSync(
      sleeper,
      "if (process.argv.includes('--version')) process.exit(0);\nsetTimeout(() => {}, 60000);\n",
    );
    const result = await runBench({
      agent: 'claude',
      runs: 1,
      fixtures: [fixture],
      conditions: ['without-terse'],
      agentOptions: {
        command: process.execPath,
        prefixArgs: [sleeper],
        timeoutMs: 500,
      },
      bin: BIN,
      outDir: null,
      concurrency: 1,
      date: '2026-12-04',
      log: () => {},
    });
    expect(result.runs[0]).toMatchObject({ score: 0, timedOut: true, error: 'timed out' });
    expect(result.conditions['without-terse']).toMatchObject({ n: 0, failed: 1 });
  });

  it('runs each job alone in a temp folder named after the project, then deletes it', async () => {
    const record = path.join(tempDir('th-bench-record-'), 'calls.jsonl');
    const result = await runBench({
      agent: 'claude',
      runs: 1,
      fixtures: [fixture],
      conditions: ['with-terse', 'without-terse'],
      agentOptions: {
        command: process.execPath,
        prefixArgs: [STUB],
        timeoutMs: 30_000,
        env: { STUB_RECORD: record },
      },
      bin: BIN,
      outDir: null,
      concurrency: 2,
      date: '2026-12-04',
      log: () => {},
    });
    const calls = fs
      .readFileSync(record, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { cwd: string; siblings: string[] });
    expect(calls).toHaveLength(2);
    expect(new Set(calls.map((call) => path.dirname(call.cwd))).size).toBe(2);
    for (const call of calls) {
      expect(path.basename(call.cwd)).toBe(fixture.dirName);
      // Nothing next to the repo but teamhandoff's home for this run.
      expect(call.siblings.filter((name) => name !== '.teamhandoff-home')).toEqual([
        fixture.dirName,
      ]);
      expect(fs.existsSync(path.dirname(call.cwd))).toBe(false);
    }
    // The stub doesn't start a session, so the hook never ran; "without" runs don't ask.
    expect(result.runs.map((run) => [run.condition, run.hookRan])).toEqual([
      ['with-terse', false],
      ['without-terse', null],
    ]);
  });

  it('records a failed job and goes on; never writes over earlier results', async () => {
    const outDir = tempDir('th-bench-out-');
    const options = {
      agent: 'claude',
      runs: 1,
      fixtures: [fixture],
      conditions: ['with-terse', 'without-terse'] as const,
      agentOptions: { command: process.execPath, prefixArgs: [STUB], timeoutMs: 30_000 },
      // "with" runs `init` with this, so they fail to build; "without" doesn't need it.
      bin: path.join(tempDir('th-bench-nobin-'), 'missing.js'),
      outDir,
      concurrency: 1,
      date: '2026-12-04',
      log: () => {},
    };
    const first = await runBench(options);
    expect(first.runs[0]).toMatchObject({ condition: 'with-terse', score: 0, hookRan: null });
    expect(first.runs[0]?.error).toMatch(/^teamhandoff init failed/);
    expect(JSON.stringify(first.runs[0])).not.toContain(os.tmpdir());
    expect(first.runs[1]).toMatchObject({ condition: 'without-terse', error: null });
    expect(first.conditions['with-terse']).toMatchObject({ n: 0, failed: 1 });

    await runBench(options);
    expect(fs.readdirSync(outDir).sort()).toEqual([
      '2026-12-04-claude-2.json',
      '2026-12-04-claude-2.md',
      '2026-12-04-claude.json',
      '2026-12-04-claude.md',
    ]);
  });
});
