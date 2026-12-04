/**
 * Shapes shared by the benchmark (SPEC 13): fixtures, questions and results.
 * The benchmark is a repo tool, not part of the published package.
 */

export interface Person {
  name: string;
  email: string;
  /** Handoff file name (`.teamhandoff/<slug>.md`). */
  slug: string;
}

/** One commit by the teammate. `null` deletes a file. */
export interface FixtureCommit {
  /** ISO date-time, so the repo (and its shas) come out the same every time. */
  date: string;
  message: string;
  files: Record<string, string | null>;
}

/**
 * A question and its answer key. The answer is right when, for every group in
 * `keys`, it contains at least one of the group's phrases (case is ignored).
 */
export interface Question {
  id: string;
  /** catchup: what is true now; action: what you would do, given that. */
  kind: 'catchup' | 'action';
  text: string;
  keys: string[][];
}

export interface Fixture {
  name: string;
  /** The repo's folder name: the project's own name, so it says nothing about the condition. */
  dirName: string;
  /** One line: what the project is. */
  title: string;
  /** Wrote the commits (and, with teamhandoff, the handoff file). */
  teammate: Person;
  /** The person whose agent answers the questions. */
  you: Person;
  commits: FixtureCommit[];
  /**
   * The teammate's handoff file, used only in the "with" condition. `{{sha:N}}`
   * becomes the short sha of commit N (0-based).
   */
  handoff: string;
  questions: Question[];
}

/**
 * with/without: the teammate used teamhandoff or not. detailed/terse: commit
 * messages with full bodies (reasons and constraints written down), or subject
 * lines only. Within a commit style, with and without are otherwise identical.
 */
export type Condition = 'with-detailed' | 'without-detailed' | 'with-terse' | 'without-terse';

export type CommitStyle = 'detailed' | 'terse';

export interface Tokens {
  input: number;
  output: number;
  cacheRead: number;
  cacheCreation: number;
}

/** What one agent call returned. */
export interface AgentAnswer {
  text: string;
  /** null when the agent CLI doesn't report them. */
  tokens: Tokens | null;
  costUsd: number | null;
  models: string[];
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  /** Why the call failed (timeout, exit code, error result), or null. */
  error: string | null;
}

export interface RunResult {
  fixture: string;
  condition: Condition;
  run: number;
  /** Questions answered right, out of `total`. */
  score: number;
  total: number;
  correct: string[];
  tokens: Tokens | null;
  costUsd: number | null;
  models: string[];
  durationMs: number;
  exitCode: number | null;
  timedOut: boolean;
  /** Why the run failed, or null. Failed runs are counted, not scored. */
  error: string | null;
  /**
   * "With" runs: whether teamhandoff's session-start hook ran (it records what the
   * agent has seen). null for "without" runs.
   */
  hookRan: boolean | null;
  /** The parsed answers, with local paths replaced. */
  answers: Record<string, string>;
}

export interface Stats {
  /** Percent of questions right, per run. */
  scores: number[];
  mean: number;
  min: number;
  max: number;
  n: number;
}

/** Stats over the runs that didn't fail; tokens and cost over the runs that report them. */
export interface ConditionSummary extends Stats {
  failed: number;
  tokens: Tokens | null;
  /** How many runs the token sum covers. */
  tokenRuns: number;
  costUsd: number | null;
}

export interface BenchResult {
  date: string;
  agent: string;
  agentVersion: string;
  models: string[];
  runsPerCondition: number;
  fixtures: string[];
  questionsPerFixture: Record<string, number>;
  /** sha256 of the prompt template and every fixture, so different setups aren't compared. */
  setupHash: string;
  /** The teamhandoff commit the run used, with "-dirty" when it had local changes. */
  teamhandoffCommit: string;
  /** The conditions that ran, in order. */
  conditionsRun: Condition[];
  conditions: Partial<Record<Condition, ConditionSummary>>;
  perFixture: Record<string, Partial<Record<Condition, Stats>>>;
  /** Percent of runs that got each question right, per condition. */
  perQuestion: Record<string, Partial<Record<Condition, number>>>;
  runs: RunResult[];
  notes: string[];
}
