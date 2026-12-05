---
title: Install teamhandoff
description: How to install teamhandoff in a git repo, what it adds, and how to remove it.
---

# Install teamhandoff

teamhandoff needs Node.js 22 or newer and git. It has no runtime dependencies.

## Set up a repo

Run this in each clone, once:

```bash
npx teamhandoff init
```

`init` prints every change it makes. Running it again changes nothing. A real first run in a new repo, with Claude Code installed:

```text
teamhandoff: created .teamhandoff/jo-park.md
teamhandoff: created AGENTS.md with the teamhandoff block
teamhandoff: created CLAUDE.md importing AGENTS.md
teamhandoff: git hooks: registered in .git/config (hook.teamhandoff-*), alongside any existing hooks
teamhandoff: merge driver: .teamhandoff/*.md merges locally without conflicts (.git/info/attributes)
teamhandoff: Claude Code: hooks in .claude/settings.local.json (personal, not committed)
teamhandoff: you are "jo-park" (from user.name); change with: teamhandoff init --user <name>
teamhandoff: Commit .teamhandoff/, AGENTS.md and CLAUDE.md. Teammates run `npx teamhandoff init` once after cloning.
```

Then commit the shared files:

```bash
git add .teamhandoff AGENTS.md CLAUDE.md
git commit -m "chore: add teamhandoff"
```

## What it adds

Committed, shared with the team:

| File                    | What changes                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.teamhandoff/<you>.md` | Your handoff file, created from a template                                                                                                           |
| `AGENTS.md`             | A block between `<!-- teamhandoff:start -->` and `<!-- teamhandoff:end -->`. Nothing outside the markers is touched. The file is created if missing. |
| `CLAUDE.md`             | An `@AGENTS.md` import on line 1, only if no such import exists. The file is created if missing.                                                     |

Local, never committed:

| Where                                    | What                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.git/config`                            | Git hooks as `hook.teamhandoff-*` entries (git 2.54 and newer). They run next to husky, lefthook or pre-commit. On older git: a small hook file that calls any hook you already had; with husky, one guarded line in its hook files; with lefthook or pre-commit, `init` prints the lines to add instead. |
| `.git/info/attributes` and `.git/config` | A merge driver for `.teamhandoff/*.md`                                                                                                                                                                                                                                                                    |
| `.git/teamhandoff/`                      | State: which teammate changes you and your agent have seen                                                                                                                                                                                                                                                |
| `~/.teamhandoff/hook.mjs`                | A small launcher the agent hooks call. Set `TEAMHANDOFF_HOME` to put it elsewhere.                                                                                                                                                                                                                        |
| Agent config                             | Claude Code: `.claude/settings.local.json` (added to `.git/info/exclude`). Codex, Gemini CLI, Cursor and Copilot: their user-level hook files. See [Supported agents](./agents.md).                                                                                                                       |

## Your name

Your file is named after `git config teamhandoff.user`, else your git `user.name` as a slug (`Alex Kim` becomes `alex-kim`), else the part of your email before the `@`. Check it with:

```bash
npx teamhandoff whoami
```

To pick another name: `npx teamhandoff init --user alex`.

## Choose agents

By default `init` sets up every supported agent it finds on your machine. To choose:

```bash
npx teamhandoff init --agents claude,codex
npx teamhandoff init --agents none
```

With `none`, the AGENTS.md block and the git hooks still work.

## Other install paths

These add the agent side only, and are not yet tested end to end. Run `npx teamhandoff init` once per clone too, for the git hooks.

- **Skill**: `npx skills add IrvinSivya/teamhandoff -a claude-code` installs `skills/teamhandoff/SKILL.md`, which teaches the agent how to read and write handoff files.
- **Claude Code plugin**: the marketplace file is `.claude-plugin/marketplace.json` and the plugin is in `plugins/claude/`. In Claude Code: `/plugin marketplace add IrvinSivya/teamhandoff`, then `/plugin install teamhandoff@teamhandoff`.
- **Gemini CLI extension**: `gemini extensions install https://github.com/IrvinSivya/teamhandoff`.

## Strict mode

```bash
npx teamhandoff init --strict --github your-login
```

This also writes `.github/workflows/teamhandoff-verify.yml` and `.github/teamhandoff/verify.mjs` for you to commit. The Action fails when a handoff file changes in a commit GitHub doesn't mark as verified for the file owner's account. It needs signed commits, which `init` can't turn on for you; it prints how. See [Security](./security.md#strict-mode).

## Uninstall

```bash
npx teamhandoff uninstall
```

It removes the AGENTS.md block and the CLAUDE.md line (only if `init` added them), the git hooks, the merge driver, agent hooks, local config and state. If `init` edited an existing AGENTS.md or CLAUDE.md, it goes back to exactly its earlier bytes; a test checks this. If `init` created the file and nobody added anything else to it, it is deleted.

- `--keep-files` leaves AGENTS.md and CLAUDE.md alone, for when teammates still use teamhandoff.
- `--purge` also deletes your own `.teamhandoff/<you>.md`. Teammates' files are never touched.

User-level agent hook files are shared by every repo on your machine, so they are removed only when no other repo still uses them.
