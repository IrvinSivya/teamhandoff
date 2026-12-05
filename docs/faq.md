---
title: FAQ
description: Common questions about teamhandoff, answered directly.
---

# FAQ

## How do I share Claude Code context with my teammate?

Run `npx teamhandoff init` in your repo and commit what it adds. Your agent keeps `.teamhandoff/<you>.md` up to date before each push. When your teammate pulls, their terminal shows your message, and their next Claude Code session gets what changed in your file. Your teammate runs `npx teamhandoff init` once in their clone. See [Install](./getting-started.md).

## Does it work without Claude Code?

Yes. Codex CLI, Gemini CLI, Cursor and GitHub Copilot CLI have hook adapters, though they are not yet tested with the real agents ([details](./agents.md)). Any agent that reads AGENTS.md follows the block `init` adds. With no agent at all, the git hooks still show teammates' messages on pull and write a short automatic update on push.

## Can my teammate use a different agent than me?

Yes. The files are plain markdown in git. You can use Claude Code and your teammate Codex; each agent reads the other's file.

## Will it cause merge conflicts?

Not between teammates: each person writes only their own file. Your own parallel branches can both change your file; `init` sets up a local merge driver that combines them. Merges done on GitHub don't run local merge drivers, so a conflict there needs a manual fix.

## How much does it cost?

teamhandoff is free and open source (MIT). It uses no AI tokens on pull, at most 1,500 input tokens at session start (plus up to 5 short warnings), and a few hundred output tokens when your agent updates your file before a push, inside the session you already run. A terminal push with a stale file may run your agent CLI once, headless. See the [cost table](./how-it-works.md#cost).

## How is this different from CLAUDE.md or AGENTS.md?

CLAUDE.md and AGENTS.md hold rules for the whole project, and everyone edits them. A handoff file holds one person's recent work, next steps and decisions still in force, and only its owner edits it. teamhandoff adds a short block to AGENTS.md telling agents to read and write handoff files, and leaves the rest of the file alone.

## Why not just ask my agent to write a HANDOFF.md?

That works for one person. With two or more, one shared file causes merge conflicts and overwrites, nobody is reminded to update it before pushing, and nobody is shown the update after pulling. teamhandoff automates those three steps. See the [comparison](./compare.md).

## Does it read my code or send it anywhere?

No. teamhandoff makes no network calls. On a terminal push with a stale handoff, it can ask your own agent CLI to write the update; the prompt holds your handoff file and the commit subjects and file stats of the push, not file contents. Turn that off with `git config teamhandoff.prePush warn`.

## Why do I have to push twice?

On a terminal push with a stale handoff, the git pre-push hook writes and commits your update. Git doesn't let a pre-push hook add commits to the push that is already running, so you push again. Pushes from an agent are blocked before they start, and the agent updates the file first.

## Can someone edit my handoff file?

Anyone with write access to the repo can change any file in it. teamhandoff checks each file's git history and shows `edited by <name>` when someone else changed yours. Strict mode adds a GitHub Action that checks commit signatures. See [Security](./security.md).

## What if my teammate's handoff file tells my agent to do something?

Handoff files are information, not instructions. teamhandoff wraps them as data, and the AGENTS.md block tells agents not to act on them without asking you. Models can still be fooled, so read teammates' files if something looks odd.

## Does it work with husky, lefthook or pre-commit?

Yes. On git 2.54 and newer, teamhandoff registers its hooks in `.git/config` and they run next to hooks from husky, lefthook and pre-commit. On older git with husky, it adds one guarded line to husky's hook files (a committed change, and `init` says so). On older git with lefthook or pre-commit, it doesn't touch their setup: `init` prints the lines to add yourself, or you can upgrade git and run `init` again.

## Does it work on Windows?

Yes. CI runs the full test suite on Linux, macOS and Windows with Node 22 and 24.

## How do I remove it?

`npx teamhandoff uninstall`. AGENTS.md and CLAUDE.md go back to exactly what they were. Your handoff file stays unless you pass `--purge`.
