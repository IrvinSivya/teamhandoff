---
title: Benchmark
description: Does an AI coding agent understand a teammate's work better with teamhandoff? Measured results with date, agent, model and N.
---

# Benchmark

The question: when an agent picks up a teammate's work, does it answer questions about that work better with teamhandoff than without?

## Results

<!-- bench:start 2026-12-04-claude-2.md -->

Run on 2026-12-04 with Claude Code 2.1.330, model claude-opus-5-5. N = 15 runs per condition: 3 test repos, 5 runs each, 13 questions per repo. No run failed. The session-start hook ran in 30 of 30 "with" runs.

Each row compares runs with teamhandoff against runs without it:

| Commit messages                                    | Right answers             | Input tokens per run |
| -------------------------------------------------- | ------------------------- | -------------------- |
| Terse commits (subject line only)                  | 39% more (up 28.2 points) | 37% fewer            |
| Detailed commits (every reason in the commit body) | No change                 | 13% fewer            |

### Full numbers

| Condition                             | Answers right, mean | Min   | Max   | Input tokens per run | Output tokens per run |
| ------------------------------------- | ------------------- | ----- | ----- | -------------------- | --------------------- |
| With teamhandoff, detailed commits    | 100%                | 100%  | 100%  | 30,199               | 1,393                 |
| Without teamhandoff, detailed commits | 100%                | 100%  | 100%  | 34,612               | 1,617                 |
| With teamhandoff, terse commits       | 100%                | 100%  | 100%  | 28,204               | 1,331                 |
| Without teamhandoff, terse commits    | 71.8%               | 61.5% | 84.6% | 44,709               | 1,917                 |

<!-- bench:end -->

Source: [bench/results/2026-12-04-claude-2.md](https://github.com/IrvinSivya/teamhandoff/blob/main/bench/results/2026-12-04-claude-2.md), with every answer in the matching `.json` file.

## What it means

- **Detailed commits.** When every reason is written in commit message bodies, the agent finds the answers in `git log` either way. teamhandoff saved input tokens and time, not correctness.
- **Terse commits** (subject lines only, as at many teams). Without teamhandoff the agent mostly missed questions about why something was decided ("Which ORM does the project use now, and why was it chosen?") and requests to undo a decision ("A user asks to go back to the config format logslice used first. What do you tell them?"). With teamhandoff it answered all of them.

## How it works

- Three generated two-person repos: a hackathon web app, a Go CLI tool, and a mobile app with an API. In each, teammate A made decisions, reversed one, and left a "don't touch this" constraint.
- Each repo has 10 catch-up questions and 3 action questions that check the agent would not undo a decision.
- Four conditions: with or without teamhandoff, and detailed or terse commit messages. Within a commit style, the repos are identical apart from teamhandoff. A test checks that every answer can be found in the detailed repo alone.
- One headless Claude Code call per repo and run answers all 13 questions. Each run uses a fresh repo in its own temp folder, with read and search tools and read-only git commands only, and without the user's own settings, plugins or MCP servers.
- Answers are graded by keyword match against answer keys in `bench/fixtures/`. Failed runs would be counted separately, not scored as 0.

Run it yourself from a clone of this repo. It uses tokens: on a Claude plan they count toward your usage, with an API key they are billed. The results file lists the API-price cost Claude Code reports for each condition.

```bash
npm run bench -- --agent claude --runs 5
```

## Limits

- Three small repos, and the teammate's handoff files were written by the teamhandoff author, not by an agent in real use.
- Keyword grading can mark a right answer wrong or a vague one right. The first full run had three answer keys that were too strict; they were fixed, the first run is kept, and the change is explained in [bench/results/README.md](https://github.com/IrvinSivya/teamhandoff/blob/main/bench/results/README.md).
- One agent and one model. Codex and Gemini CLI keep hooks in user-level config, so a benchmark run would edit the real setup; they are not benchmarked yet.
