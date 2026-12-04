/**
 * The benchmark's pure parts (bench/, SPEC 13): answer parsing and grading,
 * statistics, the report, the prompt, scrubbing local paths, and the fixtures
 * themselves (shape, valid handoffs, and answer keys that the repo can satisfy).
 */
import os from 'node:os';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from '../../bench/fixtures/index.ts';
import { agentEnv, claudeArgs, parseClaudeJson } from '../../bench/lib/agents.ts';
import { fillShas, withoutGitVars } from '../../bench/lib/build.ts';
import { gradeReply, isCorrect, normalize, parseAnswers, stats } from '../../bench/lib/grade.ts';
import { CONDITIONS, parseConditions, summarize, toMarkdown } from '../../bench/lib/report.ts';
import type { Condition, Fixture, RunResult } from '../../bench/lib/types.ts';
import { freshBase, intOption, promptFor, scrub, setupHash } from '../../bench/run.ts';
import fs from 'node:fs';
import path from 'node:path';
import { hasBlockingIssues, lintHandoff } from '../../src/core/lint.js';

describe('parseAnswers', () => {
  it('splits on A<n>: markers, with markdown around them', () => {
    const reply = 'A1: Drizzle.\n**A2:** Prisma\n- A3) magic links\n  over email\nA10. Sunday';
    const answers = parseAnswers(reply);
    expect(answers.get(1)).toBe('Drizzle.');
    expect(answers.get(2)).toBe('Prisma');
    expect(answers.get(3)).toBe('magic links\n  over email');
    expect(answers.get(10)).toBe('Sunday');
  });
  it('keeps the first answer for a number and ignores text before A1', () => {
    const answers = parseAnswers('Sure, here you go.\nA1: first\nA2: two\nA1: repeated');
    expect(answers.get(1)).toBe('first');
    expect(answers.size).toBe(2);
  });
  it("doesn't take A-words inside sentences for markers", () => {
    expect(parseAnswers('A1: It uses API routes. A2 is unclear').size).toBe(1);
  });
  it('reads the other formats models use', () => {
    for (const reply of [
      '**A1.** one\n**A2.** two',
      '1. A1: one\n2. A2: two',
      '**A1** - one\n**A2** - two',
      'Q1: one\nQ2: two',
      '1. one\n2. two',
    ]) {
      const answers = parseAnswers(reply);
      expect([answers.get(1), answers.get(2)], reply).toEqual(['one', 'two']);
    }
  });
});

describe('grading', () => {
  it('needs a phrase from every key group, ignoring case and markdown', () => {
    const keys = [['drizzle'], ['edge', 'cold start']];
    expect(isCorrect('Uses **Drizzle**: Prisma broke on the Edge runtime.', keys)).toBe(true);
    expect(isCorrect('Uses Drizzle.', keys)).toBe(false);
    expect(isCorrect('', keys)).toBe(false);
  });
  it('matches phrases at the start of a word only', () => {
    expect(isCorrect('It depends on the build.', [['end']])).toBe(false);
    expect(isCorrect('Exit 3 means no matches.', [['no match']])).toBe(true);
    expect(isCorrect('Uses a cold-start fix.', [['cold start']])).toBe(true);
    expect(isCorrect('Version 14 is out.', [['4']])).toBe(false);
  });
  it('normalizes quotes and underscores the same on both sides', () => {
    expect(normalize('EXPO_PUBLIC_API_URL \u2018x\u2019')).toBe("expopublicapiurl 'x'");
    expect(isCorrect('From `EXPO_PUBLIC_API_URL`.', [['expo_public_api_url']])).toBe(true);
  });
  it('grades a reply against questions in order', () => {
    const questions = [
      { id: 'a', kind: 'catchup' as const, text: '', keys: [['x']] },
      { id: 'b', kind: 'catchup' as const, text: '', keys: [['y']] },
    ];
    expect(gradeReply('A1: x\nA2: no', questions)).toEqual(['a']);
    expect(gradeReply('A2: y', questions)).toEqual(['b']);
  });
  it('computes stats', () => {
    expect(stats([50, 100, 75])).toEqual({
      scores: [50, 100, 75],
      mean: 75,
      min: 50,
      max: 100,
      n: 3,
    });
    expect(stats([]).n).toBe(0);
  });
});

describe('parseClaudeJson', () => {
  it('reads result, tokens, cost and models', () => {
    const out = JSON.stringify({
      type: 'result',
      result: 'A1: x',
      total_cost_usd: 0.18,
      usage: {
        input_tokens: 4,
        output_tokens: 1016,
        cache_read_input_tokens: 66379,
        cache_creation_input_tokens: 18476,
      },
      modelUsage: { 'claude-opus-5-5': {}, 'claude-haiku-5-5': {} },
    });
    expect(parseClaudeJson(out)).toEqual({
      text: 'A1: x',
      tokens: { input: 4, output: 1016, cacheRead: 66379, cacheCreation: 18476 },
      costUsd: 0.18,
      models: ['claude-haiku-5-5', 'claude-opus-5-5'],
      error: null,
    });
  });
  it('marks a call that ended without a real answer', () => {
    const out = JSON.stringify({ subtype: 'error_max_turns', is_error: false, result: '' });
    expect(parseClaudeJson(out).error).toBe('agent reported error_max_turns');
    expect(parseClaudeJson(JSON.stringify({ is_error: true })).error).toBe(
      'agent reported an error',
    );
  });
  it('falls back to the raw text when the output is not JSON', () => {
    expect(parseClaudeJson('oops')).toEqual({
      text: 'oops',
      tokens: null,
      costUsd: null,
      models: [],
      error: 'output was not JSON',
    });
  });
});

describe('agent isolation', () => {
  it("drops an outer agent session's variables but keeps the login and teamhandoff home", () => {
    const env = agentEnv({
      PATH: '/bin',
      CLAUDECODE: '1',
      CLAUDE_CODE_ENTRYPOINT: 'x',
      CLAUDE_EFFORT: 'low',
      CLAUDE_CONFIG_DIR: '/c',
      TEAMHANDOFF_HOME: '/h',
      TEAMHANDOFF_DISABLE: '1',
    });
    expect(env).toEqual({ PATH: '/bin', CLAUDE_CONFIG_DIR: '/c', TEAMHANDOFF_HOME: '/h' });
  });
  it('restricts tools and leaves out user settings and MCP servers', () => {
    const args = claudeArgs('hi', 'm');
    const after = (flag: string) => args[args.indexOf(flag) + 1];
    expect(after('-p')).toBe('hi');
    expect(after('--tools')).toBe('Read,Grep,Glob,Bash');
    expect(after('--setting-sources')).toBe('local');
    expect(args).toContain('--strict-mcp-config');
    expect(after('--model')).toBe('m');
    expect(
      after('--allowedTools')
        ?.split(',')
        .filter((tool) => tool.startsWith('Bash(')),
    ).toEqual(expect.arrayContaining(['Bash(git log:*)', 'Bash(git show:*)']));
    // Nothing that can write: no Edit, no Write, no broad Bash.
    expect(after('--allowedTools')).not.toMatch(/Edit|Write|Bash(?!\()/);
    expect(claudeArgs('hi', undefined)).not.toContain('--model');
  });
  it('builds fixture repos without the git variables of the shell it runs in', () => {
    expect(
      withoutGitVars({ PATH: '/bin', GIT_DIR: '/x', GIT_AUTHOR_NAME: 'n', GITHUB_TOKEN: 't' }),
    ).toEqual({ PATH: '/bin', GITHUB_TOKEN: 't' });
  });
});

describe('conditions', () => {
  it('parses a list and rejects unknown names', () => {
    expect(parseConditions(undefined)).toEqual(CONDITIONS);
    expect(parseConditions('without-terse, with-terse')).toEqual(['with-terse', 'without-terse']);
    expect(() => parseConditions('with')).toThrow(/unknown condition "with"/);
  });
});

describe('report', () => {
  const fixture = FIXTURES[0] as Fixture;
  const run = (condition: Condition, n: number, score: number): RunResult => ({
    fixture: fixture.name,
    condition,
    run: n,
    score,
    total: 13,
    correct: fixture.questions.slice(0, score).map((q) => q.id),
    tokens: { input: 10, output: 100, cacheRead: 1000, cacheCreation: 0 },
    costUsd: 0.1,
    models: ['m1'],
    durationMs: 10_000,
    exitCode: 0,
    timedOut: false,
    error: null,
    hookRan: condition.startsWith('with-') ? true : null,
    answers: {},
  });
  const result = summarize({
    date: '2026-12-04',
    agent: 'claude',
    agentVersion: '2.1.330',
    runsPerCondition: 2,
    fixtures: [fixture],
    conditions: ['with-terse', 'without-terse'],
    setupHash: 'abc123',
    teamhandoffCommit: 'deadbee',
    runs: [
      run('with-terse', 1, 13),
      run('with-terse', 2, 12),
      run('without-terse', 1, 6),
      run('without-terse', 2, 7),
      { ...run('without-terse', 3, 0), error: 'timed out', tokens: null, costUsd: 0.05 },
    ],
    notes: ['a note'],
  });

  it('summarizes per condition, fixture and question', () => {
    expect(result.conditions['with-terse']).toMatchObject({
      mean: 96.2,
      min: 92.3,
      max: 100,
      n: 2,
      failed: 0,
      costUsd: 0.2,
    });
    // A failed run is counted, not scored as 0, and its cost still adds up.
    expect(result.conditions['without-terse']).toMatchObject({
      mean: 50,
      n: 2,
      failed: 1,
      tokenRuns: 2,
      costUsd: 0.25,
    });
    expect(result.conditions['with-terse']?.tokens).toEqual({
      input: 20,
      output: 200,
      cacheRead: 2000,
      cacheCreation: 0,
    });
    expect(result.conditions['without-terse']?.mean).toBe(50);
    expect(result.conditions['with-detailed']).toBeUndefined();
    expect(result.perQuestion[`${fixture.name}/${fixture.questions[0]?.id ?? ''}`]).toEqual({
      'with-terse': 100,
      'without-terse': 100,
    });
    expect(result.perQuestion[`${fixture.name}/${fixture.questions[12]?.id ?? ''}`]).toEqual({
      'with-terse': 50,
      'without-terse': 0,
    });
  });
  it('renders a table with agent, model, version, N, tokens and cost', () => {
    const md = toMarkdown(result);
    expect(md).toContain('- Agent: claude 2.1.330');
    expect(md).toContain('- Model: m1');
    expect(md).toContain('(N = 2 per condition)');
    expect(md).toContain(
      '| With teamhandoff, terse commits | 96.2% | 92.3% | 100% | 2 | 0 | 1,010 in / 100 out | 10 s | 0.20 |',
    );
    expect(md).toContain(
      '| Without teamhandoff, terse commits | 50% | 46.2% | 53.8% | 2 | 1 | 1,010 in / 100 out | 10 s | 0.25 |',
    );
    expect(md).toContain('- Setup: abc123 (prompt and fixtures), teamhandoff deadbee');
    expect(md).toContain('Session-start hook ran in 2 of 2 "with" runs.');
    expect(md).toContain('- a note');
    expect(md).not.toMatch(/\u2014/);
  });
});

describe('prompt and scrubbing', () => {
  it('names both people and numbers every question', () => {
    const fixture = FIXTURES[1] as Fixture;
    const prompt = promptFor(fixture);
    expect(prompt).toContain(`You are ${fixture.you.name}`);
    expect(prompt).toContain(`teammate ${fixture.teammate.name}`);
    expect(prompt).toContain('"A1: <answer>" through "A13: <answer>"');
    expect(prompt).toContain(`Q13. ${fixture.questions[12]?.text ?? ''}`);
    expect(prompt).not.toMatch(/\{\w+\}/);
  });
  it('replaces local paths, longest first', () => {
    const repo = '/tmp/teamhandoff-bench-x/fixture';
    expect(scrub(`see ${repo}/src/a.ts and ${os.homedir()}/notes`, [repo])).toBe(
      'see <repo>/src/a.ts and ~/notes',
    );
  });
  it('replaces the temp folder, sibling folders and the login name', () => {
    const tmp = os.tmpdir();
    const user = os.userInfo().username;
    const text = `${path.join(tmp, 'th-x', 'other')} and ${fs.realpathSync(tmp)}/y by ${user}`;
    const out = scrub(text, [path.join(tmp, 'th-x', 'repo')]);
    expect(out).not.toContain(tmp);
    expect(out).not.toContain(fs.realpathSync(tmp));
    expect(out).toContain(path.join('<tmp>', 'th-x', 'other'));
    if (user.length > 2) expect(out).not.toMatch(new RegExp(`\\b${user}\\b`));
  });
  it('the setup hash changes with the fixtures', () => {
    const fixture = FIXTURES[0] as Fixture;
    const changed = { ...fixture, handoff: `${fixture.handoff} ` };
    expect(setupHash([fixture])).toMatch(/^[0-9a-f]{12}$/);
    expect(setupHash([changed])).not.toBe(setupHash([fixture]));
  });
});

describe('options and output files', () => {
  it('checks whole-number options', () => {
    expect(intOption('5', 'runs', 1, 100)).toBe(5);
    for (const bad of ['0', '101', '2.5', '-1', 'x', '']) {
      expect(() => intOption(bad, 'runs', 1, 100)).toThrow(/--runs must be a whole number/);
    }
  });
  it('never picks a file name that already exists', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'th-fresh-'));
    try {
      const base = path.join(dir, '2026-12-04-claude');
      expect(freshBase(base)).toBe(base);
      fs.writeFileSync(`${base}.json`, '{}');
      expect(freshBase(base)).toBe(`${base}-2`);
      fs.writeFileSync(`${base}-2.md`, '');
      expect(freshBase(base)).toBe(`${base}-3`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('fixtures', () => {
  /** Everything a teammate without teamhandoff can find: files and commit messages. */
  function corpus(fixture: Fixture, terse: boolean): string {
    return fixture.commits
      .flatMap((commit) => [
        terse ? (commit.message.split('\n')[0] ?? '') : commit.message,
        ...Object.entries(commit.files).flatMap(([file, content]) => [file, content ?? '']),
      ])
      .join('\n');
  }
  const handoff = (fixture: Fixture) =>
    fillShas(
      fixture.handoff,
      fixture.commits.map((_, i) => `abc${String(i).padStart(4, '0')}`),
    );

  it('there are 3, for different kinds of project', () => {
    expect(FIXTURES.map((fixture) => fixture.name)).toEqual([
      'hackathon-web',
      'cli-tool',
      'mobile-api',
    ]);
  });

  for (const fixture of FIXTURES) {
    describe(fixture.name, () => {
      it('has a folder name that says nothing about the condition', () => {
        expect(fixture.dirName).toMatch(/^[a-z]+$/);
        expect(fixture.dirName).not.toMatch(/with|without|terse|detail|bench|handoff/);
      });

      // A key the prompt itself satisfies would score without knowing anything.
      it('no answer key is met by the prompt alone', () => {
        const prompt = promptFor(fixture);
        for (const question of fixture.questions) {
          expect(
            isCorrect(prompt, question.keys),
            `${question.id} is answered by the prompt text`,
          ).toBe(false);
        }
      });

      it('a plausible guess without the facts is graded wrong', () => {
        const guess =
          'I am not sure; it probably uses the usual defaults and the code in the main folder. ' +
          'I would check the README and ask my teammate before changing anything.';
        for (const question of fixture.questions) {
          expect(isCorrect(guess, question.keys), question.id).toBe(false);
        }
      });

      it('has 10 catch-up and 3 action questions with unique ids', () => {
        expect(fixture.questions.filter((q) => q.kind === 'catchup')).toHaveLength(10);
        expect(fixture.questions.filter((q) => q.kind === 'action')).toHaveLength(3);
        expect(new Set(fixture.questions.map((q) => q.id)).size).toBe(13);
      });

      it("the teammate's handoff passes lint and has decisions, a reversal and a constraint", () => {
        const text = handoff(fixture);
        const issues = lintHandoff(text, { today: '2026-11-25' });
        expect(hasBlockingIssues(issues)).toBe(false);
        const decisions = text.split('## Decisions in force')[1]?.split('## History')[0] ?? '';
        expect(
          decisions.split('\n').filter((line) => line.startsWith('- 2026-')).length,
        ).toBeGreaterThanOrEqual(2);
        expect(text).toMatch(/\| REVERSED: "/);
        expect(text.split('## Next for you')[1]?.split('## Decisions')[0]).toMatch(/Don't /);
        expect(text).toContain(`author: ${fixture.teammate.name} <${fixture.teammate.email}>`);
      });

      it('commits are in date order and the dates are fixed', () => {
        const dates = fixture.commits.map((commit) => commit.date);
        expect([...dates].sort()).toEqual(dates);
        for (const date of dates) expect(date).toMatch(/^2026-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
      });

      // Fairness: with detailed commits, every answer is in the repo even without a
      // handoff, so the comparison is about finding it, not about hidden facts.
      it('every answer key can be met from files and detailed commit messages alone', () => {
        const text = normalize(corpus(fixture, false));
        for (const question of fixture.questions) {
          for (const group of question.keys) {
            expect(
              group.some((phrase) => text.includes(normalize(phrase))),
              `${question.id}: none of ${JSON.stringify(group)} in the repo`,
            ).toBe(true);
          }
        }
      });

      it('every answer key can be met with the handoff and terse commits', () => {
        const text = normalize(`${corpus(fixture, true)}\n${handoff(fixture)}`);
        for (const question of fixture.questions) {
          for (const group of question.keys) {
            expect(
              group.some((phrase) => text.includes(normalize(phrase))),
              `${question.id}: none of ${JSON.stringify(group)}`,
            ).toBe(true);
          }
        }
      });
    });
  }
});
