# Awesome-list lines and marketplace listings

Drafts only. Irvin submits each one after the repo is public. Disclose authorship wherever a list asks.

## Awesome-list line

Use this line, adjusted to each list's format. If more adapters have been tested by launch, update the agent list here and in repo-metadata.md:

- [teamhandoff](https://github.com/IrvinSivya/teamhandoff): Share coding agent context with teammates through git. Each person's agent keeps `.teamhandoff/<name>.md` current before push; teammates see it on pull. Tested with Claude Code; hooks for Codex, Gemini CLI, Cursor and Copilot.

Where to submit:

| List                                 | How                                    | Section                 |
| ------------------------------------ | -------------------------------------- | ----------------------- |
| awesome-claude-code                  | Its web issue form, not a pull request | Hooks, or Tooling       |
| Awesome AI agent and AI coding lists | Pull request, if the list takes them   | Context or memory tools |

## Claude Code plugin marketplace

This repo is its own marketplace (`.claude-plugin/marketplace.json`). Users add it with:

```text
/plugin marketplace add IrvinSivya/teamhandoff
/plugin install teamhandoff@teamhandoff
```

Short description: Hand off context between teammates' coding agents through git. Injects teammates' handoff notes at session start, asks the agent to update yours before a push, and nudges once at stop.

## Gemini CLI extension gallery

The repo root is the extension (`gemini-extension.json`, `hooks/hooks.json`). The gallery picks up public repos with the `gemini-cli-extension` topic. Install:

```bash
gemini extensions install https://github.com/IrvinSivya/teamhandoff
```

## Skills (skills.sh)

skills.sh lists a skill automatically after people install it with `npx skills add IrvinSivya/teamhandoff`. Nothing to submit.

## claudemarketplaces.com and the tessl registry

Submit through their own forms. Use the plugin description above and `plugins/claude/.claude-plugin/icon.png`.
