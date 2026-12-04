# teamhandoff benchmark

Does a teammate's handoff help your agent catch up? This benchmark asks an agent
the same questions about a repo with and without teamhandoff and grades the
answers. The README and docs quote only numbers from `bench/results/`, with the
date, agent, model and N.

## Run it

```bash
npm run bench -- --agent claude --runs 5
```

Options: `--fixtures hackathon-web,cli-tool,mobile-api`, `--conditions` (see below),
`--model NAME`, `--concurrency 2` (1-16), `--runs` (1-100), `--timeout 600`
(seconds per call, 10-3600), and
`--dry-run` to build the repos and print the prompts without calling an agent.

It costs real tokens: one agent call per fixture, condition and run (60 calls for
the default 3 fixtures, 4 conditions and 5 runs). Results go to
`bench/results/<date>-<agent>.json` and `.md`.

## Method

**Fixtures** (`bench/fixtures/`): three small projects built by script with fixed
dates, so every run gets the same repo and shas.

| Fixture       | Project            | Teammate's decisions                                 | Reversal          | "Don't touch"                              |
| ------------- | ------------------ | ---------------------------------------------------- | ----------------- | ------------------------------------------ |
| hackathon-web | Next.js app        | Drizzle, magic links only, server actions            | Prisma to Drizzle | columns in `src/db/schema.ts`              |
| cli-tool      | Go CLI             | TOML config, standard library only, fixed exit codes | YAML to TOML      | exit codes in `internal/exitcode/codes.go` |
| mobile-api    | Expo app + FastAPI | cursor pagination, secure token storage, MapLibre    | offset to cursor  | fields in `api/app/schemas/trail.py`       |

Each has 10 catch-up questions ("Which ORM is in use and why?") and 3 action
questions ("You need to add a field: which file, and what must you avoid?").

**Conditions**: the person answering has just pulled the teammate's work.

| Condition          | Commit messages                                   | teamhandoff                         |
| ------------------ | ------------------------------------------------- | ----------------------------------- |
| `with-detailed`    | full bodies: reasons and constraints written down | teammate's handoff file, `init` run |
| `without-detailed` | same                                              | none                                |
| `with-terse`       | subject lines only                                | teammate's handoff file, `init` run |
| `without-terse`    | same                                              | none                                |

Within a commit style, the repos are identical apart from teamhandoff: same
files, same commits, same messages. "With" adds the teammate's handoff file (one
more commit by them) and `teamhandoff init` by you, which adds the AGENTS.md
block, the CLAUDE.md import and the agent hooks, so the session starts with the
handoff injected as it would in real use.

Detailed commits are the best case without teamhandoff: every fact the questions
ask about is in the repo (a test checks this). Terse commits are closer to what
most teams write; there, the reasons and constraints are only in the handoff.

**The call**: one headless call per run. Each run gets a fresh repo in its own
folder in the system temp folder, named after the project only (`pantrypal`,
`logslice`, `trailhead`) and deleted when the run ends, so our own CLAUDE.md and
AGENTS.md can't load and no run can see another condition's repo. The agent gets
read and search tools plus read-only git commands (`log`, `show`, `diff`,
`status`, `blame`) and nothing that writes. Your own Claude Code settings,
plugins and MCP servers are left out (`--setting-sources local`,
`--strict-mcp-config`), and variables set by an agent session you run it from are
removed. The prompt (`bench/run.ts`) asks for one `A<n>:` line per question.

For "with" runs the results note whether teamhandoff's session-start hook ran.
Failed runs (timeouts, errors, hitting the turn limit) are listed in a `Failed`
column and left out of the scores, not counted as 0. Each result records a hash
of the prompt and fixtures and the teamhandoff commit it ran with. A new run
never writes over an earlier results file.

**Grading**: keyword match. Each question has a key of phrase groups; an answer
is right when it contains a phrase from every group, at the start of a word (case,
hyphens and markdown ignored). Tests check that no key is met by the prompt
itself or by a vague guess, and that some "why" questions have reasons nobody
could guess (a blocked proxy, a used-up quota).
Keys are in the fixture files. Keyword grading is coarse: it can miss a right
answer worded differently, and it can't tell a hedged answer from a confident
one. The full answers are saved in the results JSON for checking by hand.

## Limits

- Three small fixtures written by the teamhandoff author, with hand-written
  handoffs. Real repos are bigger and real handoffs vary.
- Grading is keyword matching, not a judge.
- The agent's user-level memory file, if you have one, loads in every condition
  alike.
- Claude Code only. Codex and Gemini CLI keep their hooks in user-level config
  (`~/.codex`, `~/.gemini`), so a run would change your real setup; they need a
  sandboxed home first.
