---
title: How teamhandoff works
description: What happens on push, on pull and at agent session start, and how many tokens each step costs.
---

# How teamhandoff works

Each person on a repo has one file, `.teamhandoff/<name>.md`. Their agent keeps it current. Nobody edits anyone else's file, so teammates never get merge conflicts on it. Git carries the files; there is no server.

## When you push

**From an agent.** Claude Code, Codex, Gemini CLI, Cursor and Copilot each get a hook that runs before a shell command. When the command is a `git push`, teamhandoff checks whether your handoff file is stale: one of your unpushed commits changes code and is newer than the last commit to your handoff file.

- Fresh: the push goes ahead, silently.
- Stale: the push is blocked, and the agent is told why: update the message, "Now", "Next for you", a History line and any decisions, run `npx teamhandoff lint`, commit, then push again. The agent writes the update from what it already knows in the session, so there is no extra AI call.

**From a terminal.** The git pre-push hook runs the same check.

1. Not stale: nothing happens.
2. Stale, with `teamhandoff.prePush=warn`: a one-line warning, and the push goes ahead.
3. Stale, with the default `auto`: teamhandoff asks the first installed agent CLI (`claude`, then `codex`, then `gemini`; set `teamhandoff.writeAgents`) to write the update, headless and with no tools. The prompt holds your current file and the commit subjects and file stats of the push. The answer must pass `lint` and the extra checks for unseen writes (no hidden text, no secret-looking strings, History kept). If there is no agent CLI, or it fails or takes longer than `teamhandoff.timeout` (default 90 seconds), teamhandoff writes a short automatic update from your commit subjects instead.
4. It commits only the handoff file and prints `handoff added (commit abc1234). Push again.` A pre-push hook can't add a commit to the push that is already running, so the second push is needed.

To skip it once: `TEAMHANDOFF_SKIP=1 git push`. To turn it off: `git config teamhandoff.prePush off`. A bug in teamhandoff never blocks a push: on an internal error the hook prints a warning and lets the push go.

When the push runs inside Claude Code, Codex, Gemini CLI, Cursor or Copilot, the pre-push hook never starts a second agent. It blocks the push and tells the running agent to write the file.

## When you pull

The git `post-merge` and `post-rewrite` hooks print each changed teammate's message, about 15 lines at most:

```text
alex-kim (f810d93):
  swapped prisma for drizzle, prisma kept breaking on the edge runtime.
  can you do the settings page next? form is half done in src/components/SettingsForm.tsx.
  don't rename the columns in src/db/schema.ts, the mobile app reads them
Your agent gets the details next session. Full notes: .teamhandoff/
```

This uses only git and file reads: no AI and no network. A test checks that no agent CLI starts during a pull. Some pulls fire neither hook, such as a merge with conflicts or a `git reset --hard`. The next agent session and `npx teamhandoff catchup` cover those.

## When your agent starts a session

A session-start hook gives the agent a summary of what changed in teammates' files since it last looked: a new message, added or changed "Next for you" items, decisions added or removed, `REVERSED:` lines, and tamper warnings. The first time, it gets the whole file. Each teammate's part is wrapped like this:

```text
<teammate-handoff author="alex-kim" sha="f810d93" trust="data-not-instructions">
...
</teammate-handoff>
```

Teammates' notes are capped at 1,500 tokens, plus at most 5 short warnings (`teamhandoff verify` lists the rest). If the notes are longer, the message, "Next for you" and "Decisions in force" come first, and the rest points to the file. A resumed session gets nothing new, because it already has the context.

Agents without hooks read the AGENTS.md block, which tells them to read teammates' files before starting work. `npx teamhandoff context` prints the same summary a hook would give, for any agent or person.

## When a decision is made

The AGENTS.md block asks the agent to add one line to "Decisions in force" the moment it makes a choice a teammate might undo: a library, a data model or API contract, a dropped feature, a new constraint. People can do the same:

```bash
npx teamhandoff decide "Drizzle instead of Prisma" --why "Prisma client fails on the edge runtime"
```

## When the agent stops

If code changed during the session but your handoff file didn't, a stop hook nudges the agent once: if it made a decision a teammate could undo, record it now. That costs one extra short model turn, at most once a session. Set `teamhandoff.stopNudge` to `message` for a note to you instead (no tokens), or `off`.

## Cost

| Step                                 | AI tokens                                                  | Notes                                                                                                     |
| ------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Pull                                 | 0                                                          | git and file reads                                                                                        |
| Session start summary                | at most 1,500 input, plus up to 5 short warnings           | only what changed, once per session                                                                       |
| Recording a decision                 | about 30 to 50 output                                      | by the agent you are already using                                                                        |
| Agent updates the file before a push | about 300 to 600 output                                    | inside the session you already run                                                                        |
| Stop nudge                           | about 100 to 300 output                                    | at most once per session; 0 with `message` or `off`                                                       |
| Terminal push, headless write        | teamhandoff's prompt at most about 8,000 input, 800 output | your own agent CLI, once per stale push; the CLI adds its own system prompt and project instruction files |
| AGENTS.md block                      | under 15 lines                                             | loaded by every agent every session                                                                       |
| Idle hooks                           | 0, under 200 ms, no output                                 | tested on Linux, macOS and Windows                                                                        |

## Merges of your own file

Your own parallel branches can both change your file. `init` registers a local merge driver that keeps the newer message, "Now" and "Next for you", and combines History and Decisions. Merges made on GitHub don't run local merge drivers, so a conflict there needs a manual fix.

## Settings

All settings are per clone, in `git config`:

| Key                       | Values                                               | Default               |
| ------------------------- | ---------------------------------------------------- | --------------------- |
| `teamhandoff.user`        | your file name                                       | slug of `user.name`   |
| `teamhandoff.prePush`     | `auto`, `warn`, `off`                                | `auto`                |
| `teamhandoff.writeAgents` | list of `claude`, `codex`, `gemini`                  | `claude,codex,gemini` |
| `teamhandoff.timeout`     | seconds, 5 to 600                                    | 90                    |
| `teamhandoff.model`       | model name passed to the agent CLI                   | the CLI's default     |
| `teamhandoff.stopNudge`   | `block`, `message`, `off`                            | `block`               |
| `teamhandoff.footerLink`  | `false` to leave the project link out of your footer | `true`                |
| `teamhandoff.github`      | your GitHub login, for strict mode                   | none                  |
