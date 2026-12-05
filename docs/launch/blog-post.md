# Blog post draft

Draft only. The working title in SPEC section 20 is "How we stopped our AI agents undoing each other's work at a hackathon". Use that title only after a real team has used teamhandoff at a real hackathon, and replace the bracketed parts with what actually happened. Until then, use the second title. Don't invent quotes or events.

## Title

Option 1 (after a real hackathon): How we stopped our AI agents undoing each other's work at a hackathon

Option 2 (now): Your teammate's AI agent doesn't know what you did. Here's a fix that's just git.

## Draft

Two people, two coding agents, one repo. You switch the ORM from Prisma to Drizzle because Prisma breaks on the edge runtime. You push. Your teammate pulls, opens their agent, and asks it to add a field. Their agent sees Drizzle, has no idea why, and suggests going back to Prisma "for consistency with the docs".

The context was in your agent's session, and your session isn't in the repo.

[Real story from a hackathon or a team, if there is one: what broke, how long it took to notice.]

### What people do today

- Put everything in CLAUDE.md or AGENTS.md. That file is for project rules, everyone edits it, and it goes stale.
- Ask the agent to write a HANDOFF.md. Works for one person. With two, the shared file conflicts on merge, and nobody remembers to update it before pushing or to read it after pulling.
- Write detailed commit messages. This works well, and in our benchmark an agent with detailed commits answered as well as one with teamhandoff. Most teams don't write them.

### What teamhandoff does

Each person gets one file, `.teamhandoff/<name>.md`: a short casual message on top, then "Now", "Next for you", "Decisions in force" and a History that rolls up by week and month.

- Before you push, a hook checks whether your file covers your new commits. If not, your agent is asked to update it, from what it already knows in the session.
- When your teammate pulls, their terminal prints your message. No AI tokens.
- Their next agent session gets only what changed in your file, labeled as data, not instructions.

Nobody edits anyone else's file, so teammates never conflict on it.

### Does it help?

<!-- bench:start 2026-12-04-claude-2.md -->

[Quote the latest run from bench/results/ with date, agent, model and N. As of 2026-12-04: Claude Code 2.1.330, claude-opus-5-5, N = 15 per condition. With subject-line-only commits: 39% more right answers with teamhandoff (up 28.2 points from 71.8%) and 37% fewer input tokens. With detailed commits: no change in right answers and 13% fewer input tokens.]

<!-- bench:end -->

The limits: small generated repos, handoff files written by hand, keyword grading, one agent.

### Try it

```bash
npx teamhandoff init
```

[Link to the repo and docs.]
