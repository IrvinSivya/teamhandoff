---
title: CLI reference
description: Every teamhandoff command, its options and examples.
---

# CLI reference

Run any command with `npx teamhandoff <command>`. Every command has `--help` with examples. Commands with structured output take `--json`.

| Command                                                        | What it does                                                                                                                                          |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init [--user NAME] [--agents LIST] [--strict --github LOGIN]` | Set up teamhandoff in this clone. Safe to re-run. See [Install](./getting-started.md).                                                                |
| `uninstall [--keep-files] [--purge]`                           | Remove teamhandoff from this clone. Keeps `.teamhandoff/` unless `--purge`.                                                                           |
| `status [--json]`                                              | Who has handoff files, when they changed, whether yours is stale, and tamper warnings.                                                                |
| `catchup [--all]`                                              | Print teammates' new messages, the same output as after a pull. `--all` prints every teammate's current message.                                      |
| `context [--since COMMIT] [--all] [--json]`                    | Print what your agent gets at session start: teammates' changes, wrapped as data. For agents without hooks, and for debugging. Marks nothing as seen. |
| `decide "<decision>" --why "<reason>"`                         | Add a line to "Decisions in force" with today's date and HEAD.                                                                                        |
| `write [--agent claude\|codex\|gemini\|none] [--no-commit]`    | Update your handoff from commits it doesn't cover yet, with your agent CLI or a short automatic update.                                               |
| `lint [file] [--fix]`                                          | Check a handoff file. Exit 1 on errors and signals. `--fix` rolls up History.                                                                         |
| `check --staleness`                                            | Exit 0 if your handoff covers your unpushed commits, 3 if it is stale.                                                                                |
| `verify [--json]`                                              | List commits that changed someone's handoff file but weren't made by its owner, and odd file names. Exit 1 if any.                                    |
| `whoami`                                                       | Print the name of your handoff file.                                                                                                                  |
| `doctor`                                                       | Check git, hooks, Node and agent CLIs.                                                                                                                |
| `hook`                                                         | Internal entry point for git and agent hooks.                                                                                                         |

## Examples

```bash
npx teamhandoff init --agents claude
npx teamhandoff decide "Don't rename columns in src/db/schema.ts" --why "mobile app reads them"
npx teamhandoff catchup --all
npx teamhandoff write --agent none --no-commit
npx teamhandoff lint --fix
TEAMHANDOFF_SKIP=1 git push    # skip the pre-push hook once
```

## Environment variables

| Variable             | Effect                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `TEAMHANDOFF_SKIP=1` | The git pre-push hook does nothing for this command.                                     |
| `TEAMHANDOFF_HOME`   | Folder for the hook launcher and the user-level hook registry. Default `~/.teamhandoff`. |

Settings in `git config` are listed in [How it works](./how-it-works.md#settings).
