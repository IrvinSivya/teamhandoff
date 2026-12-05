---
title: Supported agents
description: Which coding agents teamhandoff supports, which hooks it uses for each, and which ones are tested with the real agent.
---

# Supported agents

| Agent              | Session start                            | Blocks a stale push                 | Stop nudge   | Config written by init                        | Tested with the real agent |
| ------------------ | ---------------------------------------- | ----------------------------------- | ------------ | --------------------------------------------- | -------------------------- |
| Claude Code        | `SessionStart`                           | `PreToolUse` on `git push`          | `Stop`       | `.claude/settings.local.json` (not committed) | yes                        |
| Codex CLI          | `SessionStart`                           | `PreToolUse` on shell commands      | `Stop`       | `~/.codex/hooks.json`                         | UNVERIFIED                 |
| Gemini CLI         | `SessionStart`, plus the AGENTS.md block | `BeforeTool` on `run_shell_command` | `AfterAgent` | `~/.gemini/settings.json`                     | UNVERIFIED                 |
| Cursor             | `sessionStart`, best effort              | `beforeShellExecution`              | `stop`       | `~/.cursor/hooks.json`                        | UNVERIFIED                 |
| GitHub Copilot CLI | `sessionStart`                           | `preToolUse` on shell commands      | `agentStop`  | `~/.copilot/hooks/teamhandoff.json`           | UNVERIFIED                 |
| Any other agent    | reads the AGENTS.md block                | git pre-push hook                   | none         | nothing                                       | n/a                        |

**What UNVERIFIED means.** The adapter follows the agent's published hook docs (checked 2026-12-03), and contract tests feed it inputs written from the documented payloads and check its exact output. Nobody has run it with that agent yet. If you use one of these agents, please try it and open an issue with what happened.

## Notes per agent

**Claude Code.** Hooks go in `.claude/settings.local.json`, which `init` adds to `.git/info/exclude`, so teammates who don't use teamhandoff are not affected. The plugin in `plugins/claude/` has the same hooks.

**Codex CLI.** Codex asks you to trust each new hook in `/hooks` before it runs.

**Gemini CLI.** Gemini doesn't read AGENTS.md by default, so the session-start hook adds the AGENTS.md block too. Gemini skips user hooks in folders it doesn't trust.

**Cursor.** Session-start context is often dropped by Cursor and never reaches cloud agents, so treat it as best effort; the AGENTS.md block covers the rest. Cursor also runs hooks from `.claude/settings*.json`. When it runs teamhandoff's Claude hook as `preToolUse`, teamhandoff answers "allow", because Cursor blocks on output it doesn't understand; the push check runs through Cursor's own `beforeShellExecution` hook. `teamhandoff.stopNudge=message` shows nothing in Cursor.

**Copilot CLI.** Copilot also reads `.claude/settings*.json`. `teamhandoff.stopNudge=message` shows nothing in Copilot.

## User-level hook files

Codex, Gemini CLI, Cursor and Copilot keep hooks in files in your home folder, shared by every repo on your machine. teamhandoff records which repos use them in `~/.teamhandoff/user-hooks.json`, along with each file's text before the first install. `uninstall` removes the hooks only when no other repo still uses them, and then restores the file exactly. The hooks do nothing in repos without teamhandoff.

## Hooks fail open

Every hook prints the agent's "allow" or "nothing to add" answer and exits 0 on any internal error. A teamhandoff bug never blocks your agent or your push.

## Headless writes on terminal push

On a stale terminal push, teamhandoff can ask `claude`, `codex` or `gemini` (in that order, set by `teamhandoff.writeAgents`) to write the update. It tries only the first one installed. Each runs headless with no tools (Codex in its read-only sandbox). Cursor and Copilot are not used for this.
