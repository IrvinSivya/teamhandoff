# teamhandoff: Know what your collaborator did.

See what they changed, and why, before you write a line.

![Sam runs git pull and sees Alex's handoff message, then asks Claude Code what to do next; it answers from the handoff](docs/public/demo.svg)

**How do I share Claude Code (or Codex, Cursor, Gemini CLI, Copilot) context with my teammate?** Install teamhandoff: each person's agent keeps `.teamhandoff/<name>.md` up to date, and your agent reads your teammate's file on pull.

```text
$ git pull
alex-kim (f810d93):
  swapped prisma for drizzle, prisma kept breaking on the edge runtime.
  can you do the settings page next? form is half done in src/components/SettingsForm.tsx.
  don't rename the columns in src/db/schema.ts, the mobile app reads them
Your agent gets the details next session. Full notes: .teamhandoff/
```

That is real output from a two-person test repo. The pull itself uses no AI tokens. When you next start your agent, it gets what changed in Alex's file since it last looked (the whole file the first time), labeled as data, not instructions.

## Install

In each clone, once:

```bash
npx teamhandoff init
```

It adds 3 things to your repo, which you commit:

1. `.teamhandoff/<you>.md`, your handoff file. Only you (and your agent) edit it.
2. A short block in `AGENTS.md` (under 15 lines) that tells agents how to read and write handoff files.
3. An `@AGENTS.md` line in `CLAUDE.md`, so Claude Code reads that block too.

Everything else stays on your machine: git hooks in `.git/config`, state in `.git/teamhandoff/`, and agent hooks in local or user-level config (for Claude Code, `.claude/settings.local.json`). Teammates run `npx teamhandoff init` once after cloning, because git hooks don't travel with `git clone`.

Other ways to install, for agents that support them (not yet tested end to end): `npx skills add IrvinSivya/teamhandoff -a claude-code` (skill only), the Claude Code plugin in this repo (`plugins/claude/`), and the Gemini CLI extension (this repo's root). You still run `npx teamhandoff init` once per clone for the git hooks. Details: [docs/getting-started.md](docs/getting-started.md).

## Benchmark

<!-- bench:start 2026-12-04-claude-2.md -->

Measured on 2026-12-04 with Claude Code 2.1.330, model claude-opus-5-5, N = 15 runs per condition (3 test repos, 5 runs each). The agent plays a teammate and answers 13 questions per repo about the other person's recent work, such as "Which ORM does the app use and why?". Each row compares runs with teamhandoff against runs without it.

| Commit messages                                    | Right answers             | Input tokens per run |
| -------------------------------------------------- | ------------------------- | -------------------- |
| Terse commits (subject line only)                  | 39% more (up 28.2 points) | 37% fewer            |
| Detailed commits (every reason in the commit body) | No change                 | 13% fewer            |

With terse commits, the agent without teamhandoff got 71.8% of answers right (61.5 to 84.6 across runs). Full numbers: [docs/benchmark.md](docs/benchmark.md).

<!-- bench:end -->

In plain words: if your team writes every reason into its commit messages, the agent finds the answers either way and teamhandoff mostly saves tokens. With short commit messages, the agent without teamhandoff mostly missed questions about why something was decided, and requests to undo a decision. Limits: three small test repos that I wrote, handoff files written by hand, keyword grading, one agent. Full results, every answer and the method: [bench/results/](bench/results/README.md) and [docs/benchmark.md](docs/benchmark.md).

## Example handoff file

<!-- prettier-ignore -->
```markdown
swapped prisma for drizzle, prisma kept breaking on the edge runtime.
can you do the settings page next? form is half done in src/components/SettingsForm.tsx.
don't rename the columns in src/db/schema.ts, the mobile app reads them

## Now
- Schema: users table in Drizzle, migrations run on deploy
- SettingsForm: layout done, not wired to the API

## Next for you
- [ ] Wire SettingsForm to PATCH /api/settings
- [ ] Don't rename columns in src/db/schema.ts (mobile reads them)

## Decisions in force
- 2026-12-04 | Drizzle instead of Prisma | Prisma client fails on the edge runtime | 22e52e4

## History
- 2026-12-04 22e52e4 | Drizzle schema, started settings form
- 2026-12-04 0e4de64 | set up teamhandoff

<!-- teamhandoff v1 | author: Alex Kim <alex@example.com> | https://github.com/IrvinSivya/teamhandoff -->
```

The casual message at the top is replaced on every handoff. "Decisions in force" keeps only decisions that still hold; a reversed decision moves to History as a `REVERSED:` line. History rolls up by week and month, so the file stays under 150 lines. Format details: [docs/handoff-file.md](docs/handoff-file.md).

## How it works

- **Push.** Before an agent runs `git push`, a hook checks whether your handoff file covers your new commits. If not, the push is blocked and the agent is told to update the file first, using what it already knows from the session. When you push from a terminal, the git pre-push hook asks your agent CLI (headless, no tools) to write the update, or writes a short automatic one. A git hook can't add a commit to a push already running, so you push again.
- **Pull.** The git post-merge and post-rewrite hooks print each changed teammate's message. Pure git and file reads, no AI.
- **Session start.** Your agent gets a summary of what changed in teammates' files since it last looked, wrapped and labeled as data, not instructions.
- **Decisions.** When the agent makes a choice a teammate might undo, it adds one line to "Decisions in force" right away. People can use `npx teamhandoff decide "..." --why "..."`.

| Step                                 | AI tokens                                                                                                               |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Pull                                 | 0                                                                                                                       |
| Session start summary                | at most 1,500 input, plus up to 5 short warnings                                                                        |
| Recording a decision                 | about 30 to 50 output                                                                                                   |
| Agent updates the file before a push | about 300 to 600 output, inside the session you already run                                                             |
| Terminal push, headless write        | teamhandoff's prompt at most about 8,000 input and 800 output, once per push; your agent CLI adds its own system prompt |
| Idle hooks                           | 0 tokens, under 200 ms, no output                                                                                       |

These are design limits, and tests enforce the ones that can be checked offline. More: [docs/how-it-works.md](docs/how-it-works.md).

## Who it's for

Hackathon teams, side projects, personal projects shared with friends, student teams, startups, pair programming and open source contributors. Anyone where two or more people each use their own AI coding agent on one repo.

## Supported agents

| Agent              | Session start             | Blocks a stale push | Stop nudge | Tested with the real agent |
| ------------------ | ------------------------- | ------------------- | ---------- | -------------------------- |
| Claude Code        | yes                       | yes                 | yes        | yes                        |
| Codex CLI          | yes                       | yes                 | yes        | UNVERIFIED                 |
| Gemini CLI         | yes                       | yes                 | yes        | UNVERIFIED                 |
| Cursor             | best effort               | yes                 | yes        | UNVERIFIED                 |
| GitHub Copilot CLI | yes                       | yes                 | yes        | UNVERIFIED                 |
| Any other agent    | reads the AGENTS.md block | git pre-push hook   | no         | n/a                        |

UNVERIFIED means the adapter follows the agent's published hook docs and passes our contract tests, but nobody has run it with that agent yet. Please report what you find. Details: [docs/agents.md](docs/agents.md).

## Security and honesty

- **Prompt injection.** Teammates' files are written by other people's agents. teamhandoff strips HTML comments and invisible characters before showing them, wraps them as data, and the AGENTS.md block tells agents not to act on them without asking you.
- **Tamper-evident, not tamper-proof.** Anyone with write access to a repo can change any file in it. teamhandoff checks each handoff file's git history and shows `edited by <name>` when someone else changed your file. Git author names can be faked, so `init --strict` adds a GitHub Action that checks commit signatures. Its check fails on such commits, and blocks merges if you make it a required check. It can't make tampering impossible.
- **No network, no account, no server.** The only outside call is the agent CLI you already use, on a terminal push.

More: [docs/security.md](docs/security.md).

## Compared with other tools

Most handoff tools help one person move work between agents or sessions. The team options we found need a server, a hosted service, a background process or manual steps. teamhandoff uses only git: one file per person, written on push, shown on pull. Some tools do things better, such as indexing past transcripts or running a shared memory server. The comparison, with sources and dates: [docs/compare.md](docs/compare.md).

## FAQ

**Does it work without Claude Code?** Yes. Codex, Gemini CLI, Cursor and Copilot have hook adapters (not yet tested with the real agents). Any other agent that reads AGENTS.md follows the block, and the git hooks work with no agent at all.

**Will it cause merge conflicts?** Not between teammates, because each person writes only their own file. Your own parallel branches can both change your file; `init` sets up a local merge driver for that. Merges done on GitHub don't run it.

**How much does it cost?** Nothing on pull. A few hundred output tokens when your agent writes your file, inside the session you already pay for. See the table above.

**How is this different from CLAUDE.md or AGENTS.md?** Those hold rules for the whole project, and everyone edits them. A handoff file holds one person's recent work, next steps and decisions, and only its owner edits it.

More questions: [docs/faq.md](docs/faq.md).

## Uninstall

```bash
npx teamhandoff uninstall
```

It removes the AGENTS.md block and the CLAUDE.md line (only if `init` added them), the hooks, the merge driver, local config and state. AGENTS.md and CLAUDE.md go back to exactly what they were. Your `.teamhandoff/` file stays unless you pass `--purge`, and teammates' files are never touched.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). MIT license, see [LICENSE](LICENSE).
