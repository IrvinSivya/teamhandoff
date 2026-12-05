# Show HN draft

Draft only. Irvin posts. Post between 12:00 and 17:00 UTC; that window correlated with more stars in the HN launch study (see `docs/research/geo-seo-launch.md`). Answer every comment that day.

Before posting, re-check every number against `bench/results/` and update it if a newer run exists.

## Title

Show HN: teamhandoff, your teammate's AI agent knows what you did

## URL

https://github.com/IrvinSivya/teamhandoff

## Text

When two people each use their own coding agent on one repo, each agent starts from zero about the other person's work. Decisions get undone ("why is this Drizzle? switching back to Prisma"), and one shared HANDOFF.md turns into merge conflicts.

teamhandoff gives each person one small markdown file, `.teamhandoff/<name>.md`. Your agent updates it before you push: a hook blocks `git push` until the file covers your new commits, and the agent writes it from what it already knows in the session. When your teammate pulls, a git hook prints your short message in their terminal (no AI tokens), and their next agent session gets only what changed in your file, labeled as data, not instructions.

It is git only: no server, account, background process or MCP server. It has hooks for Claude Code, Codex, Gemini CLI, Cursor and Copilot CLI, plus a short AGENTS.md block for other agents. Only the Claude Code adapter is tested with the real agent so far; the other four follow their hook docs and pass contract tests.

<!-- bench:start 2026-12-04-claude-2.md -->

I benchmarked it on 2026-12-04 with Claude Code 2.1.330 (claude-opus-5-5), N = 15 runs per condition: 3 small generated repos, 13 questions each about a teammate's recent work. With subject-line-only commits, teamhandoff got the agent 39% more right answers (up 28.2 points from 71.8%) and used 37% fewer input tokens. With detailed commit messages, accuracy didn't change and it used 13% fewer input tokens. The repos and handoff files are mine and grading is keyword based, so treat it as a sanity check, not proof. Everything, including a first run where my answer keys were too strict, is in `bench/results/`.

<!-- bench:end -->

What it doesn't do: it doesn't capture context in the background or read your transcripts (deja-vu and claude-mem do that well), and it can't stop someone with write access from editing your file. It shows "edited by" from git history, and an optional GitHub Action checks commit signatures.

Install: `npx teamhandoff init` in each clone. MIT.

I'd like to hear from people using Codex, Gemini CLI, Cursor or Copilot: does the adapter work for you?
