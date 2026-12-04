/**
 * Summarize benchmark runs into the results JSON and a markdown table (SPEC 13).
 */
import type {
  BenchResult,
  Condition,
  ConditionSummary,
  Fixture,
  RunResult,
  Stats,
  Tokens,
} from './types.ts';
import { round, stats } from './grade.ts';

/** All conditions, in run and table order. */
export const CONDITIONS: readonly Condition[] = [
  'with-detailed',
  'without-detailed',
  'with-terse',
  'without-terse',
];

export const LABELS: Record<Condition, string> = {
  'with-detailed': 'With teamhandoff, detailed commits',
  'without-detailed': 'Without teamhandoff, detailed commits',
  'with-terse': 'With teamhandoff, terse commits',
  'without-terse': 'Without teamhandoff, terse commits',
};

/** Parse a comma-separated list of conditions; null means all. */
export function parseConditions(list: string | undefined): Condition[] {
  if (!list) return [...CONDITIONS];
  const wanted = list.split(',').map((item) => item.trim());
  for (const item of wanted) {
    if (!(CONDITIONS as readonly string[]).includes(item)) {
      throw new Error(`unknown condition "${item}" (have: ${CONDITIONS.join(', ')})`);
    }
  }
  return CONDITIONS.filter((condition) => wanted.includes(condition));
}

const percent = (run: RunResult): number => round((100 * run.score) / run.total);

/** Token totals over the runs that report them, and how many runs that is. */
function sumTokens(runs: readonly RunResult[]): { tokens: Tokens | null; tokenRuns: number } {
  const reported = runs.filter((run) => run.tokens !== null);
  if (reported.length === 0) return { tokens: null, tokenRuns: 0 };
  const tokens = reported.reduce<Tokens>(
    (sum, run) => ({
      input: sum.input + (run.tokens?.input ?? 0),
      output: sum.output + (run.tokens?.output ?? 0),
      cacheRead: sum.cacheRead + (run.tokens?.cacheRead ?? 0),
      cacheCreation: sum.cacheCreation + (run.tokens?.cacheCreation ?? 0),
    }),
    { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
  );
  return { tokens, tokenRuns: reported.length };
}

/** Cost over every run that reports one (failed runs cost money too). */
function sumCost(runs: readonly RunResult[]): number | null {
  const reported = runs.filter((run) => run.costUsd !== null);
  if (reported.length === 0) return null;
  return round(
    reported.reduce((sum, run) => sum + (run.costUsd ?? 0), 0),
    4,
  );
}

export interface SummaryInput {
  date: string;
  agent: string;
  agentVersion: string;
  runsPerCondition: number;
  fixtures: readonly Fixture[];
  conditions: readonly Condition[];
  setupHash: string;
  teamhandoffCommit: string;
  runs: readonly RunResult[];
  notes: readonly string[];
}

function perCondition<T>(
  conditions: readonly Condition[],
  value: (condition: Condition) => T,
): Partial<Record<Condition, T>> {
  return Object.fromEntries(conditions.map((condition) => [condition, value(condition)]));
}

export function summarize(input: SummaryInput): BenchResult {
  const { runs, fixtures, conditions } = input;
  const all = (condition: Condition, fixture?: string) =>
    runs.filter((run) => run.condition === condition && (!fixture || run.fixture === fixture));
  // Scores and per-question rates count only runs that produced an answer.
  const select = (condition: Condition, fixture?: string) =>
    all(condition, fixture).filter((run) => run.error === null);

  const perFixture: BenchResult['perFixture'] = {};
  const perQuestion: BenchResult['perQuestion'] = {};
  for (const fixture of fixtures) {
    perFixture[fixture.name] = perCondition(conditions, (condition) =>
      stats(select(condition, fixture.name).map(percent)),
    );
    for (const question of fixture.questions) {
      perQuestion[`${fixture.name}/${question.id}`] = perCondition(conditions, (condition) => {
        const selected = select(condition, fixture.name);
        const right = selected.filter((run) => run.correct.includes(question.id)).length;
        return selected.length ? round((100 * right) / selected.length) : 0;
      });
    }
  }

  return {
    date: input.date,
    agent: input.agent,
    agentVersion: input.agentVersion,
    models: [...new Set(runs.flatMap((run) => run.models))].sort(),
    runsPerCondition: input.runsPerCondition,
    fixtures: fixtures.map((fixture) => fixture.name),
    questionsPerFixture: Object.fromEntries(
      fixtures.map((fixture) => [fixture.name, fixture.questions.length]),
    ),
    setupHash: input.setupHash,
    teamhandoffCommit: input.teamhandoffCommit,
    conditionsRun: [...conditions],
    conditions: perCondition(conditions, (condition): ConditionSummary => {
      const every = all(condition);
      return {
        ...stats(select(condition).map(percent)),
        failed: every.length - select(condition).length,
        ...sumTokens(every),
        costUsd: sumCost(every),
      };
    }),
    perFixture,
    perQuestion,
    runs: [...runs],
    notes: [...input.notes],
  };
}

const fmtTokens = (tokens: Tokens | null, runs: number): string => {
  if (!tokens || runs === 0) return 'not reported';
  const per = (value: number) => Math.round(value / runs).toLocaleString('en-US');
  return `${per(tokens.input + tokens.cacheRead + tokens.cacheCreation)} in / ${per(tokens.output)} out`;
};

const fmtSeconds = (runs: readonly RunResult[]): string => {
  if (runs.length === 0) return '-';
  const mean = runs.reduce((sum, run) => sum + run.durationMs, 0) / runs.length;
  return `${String(Math.round(mean / 1000))} s`;
};

/** The markdown table that docs quote from. */
export function toMarkdown(result: BenchResult): string {
  const n = result.conditions[result.conditionsRun[0] ?? 'with-detailed']?.n ?? 0;
  const lines = [
    `# Benchmark: ${result.agent}, ${result.date}`,
    '',
    `- Agent: ${result.agent} ${result.agentVersion}`,
    `- Model: ${result.models.join(', ') || 'not reported'}`,
    `- Runs: ${String(result.runsPerCondition)} per fixture and condition (N = ${String(n)} per condition)`,
    `- Fixtures: ${result.fixtures.join(', ')} (${Object.values(result.questionsPerFixture).join(' + ')} questions)`,
    '- Score: percent of questions answered right, graded by keyword match against the answer keys in bench/fixtures/',
    '- Tokens: mean per run, input including cache reads and writes',
    `- Setup: ${result.setupHash} (prompt and fixtures), teamhandoff ${result.teamhandoffCommit}`,
    '',
    '| Condition | Mean | Min | Max | N | Failed | Tokens per run | Time per run | Cost (USD, all runs) |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const condition of result.conditionsRun) {
    const c = result.conditions[condition];
    if (!c) continue;
    const runs = result.runs.filter((run) => run.condition === condition && run.error === null);
    const cost = c.costUsd === null ? 'not reported' : c.costUsd.toFixed(2);
    lines.push(
      `| ${LABELS[condition]} | ${String(c.mean)}% | ${String(c.min)}% | ${String(c.max)}% | ${String(c.n)} | ${String(c.failed)} | ${fmtTokens(c.tokens, c.tokenRuns)} | ${fmtSeconds(runs)} | ${cost} |`,
    );
  }
  const header = (first: string) => [
    `| ${first} | ${result.conditionsRun.map((condition) => LABELS[condition]).join(' | ')} |`,
    `|---|${result.conditionsRun.map(() => '---').join('|')}|`,
  ];
  lines.push('', '## Per fixture (mean, min-max)', '', ...header('Fixture'));
  for (const [name, byCondition] of Object.entries(result.perFixture)) {
    const cells = result.conditionsRun.map((condition) => {
      const s: Stats | undefined = byCondition[condition];
      return s ? `${String(s.mean)}% (${String(s.min)}-${String(s.max)})` : '-';
    });
    lines.push(`| ${name} | ${cells.join(' | ')} |`);
  }
  lines.push('', '## Per question (percent of runs right)', '', ...header('Question'));
  for (const [id, byCondition] of Object.entries(result.perQuestion)) {
    const cells = result.conditionsRun.map(
      (condition) => `${String(byCondition[condition] ?? 0)}%`,
    );
    lines.push(`| ${id} | ${cells.join(' | ')} |`);
  }
  const withRuns = result.runs.filter((run) => run.hookRan !== null);
  if (withRuns.length > 0) {
    const ran = withRuns.filter((run) => run.hookRan).length;
    lines.push(
      '',
      `Session-start hook ran in ${String(ran)} of ${String(withRuns.length)} "with" runs.`,
    );
  }
  if (result.notes.length > 0) {
    lines.push('', '## Notes', '', ...result.notes.map((note) => `- ${note}`));
  }
  return `${lines.join('\n')}\n`;
}
