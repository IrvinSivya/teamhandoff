# Repo metadata (set at launch)

Set these on GitHub after the repo goes public: the gear next to **About** on the repo page, and **Settings > General > Social preview**. Or with `gh`, after `npm run launch:owner -- <login>` has filled in the owner:

```bash
gh repo edit IrvinSivya/teamhandoff \
  --description "Share AI coding agent context with your teammates through git. Each person's agent (Claude Code, Codex, Cursor, Gemini CLI, Copilot) keeps .teamhandoff/<name>.md up to date; your teammate sees it on pull. No server, no AI tokens on pull." \
  --homepage "https://irvinsivya.github.io/teamhandoff/" \
  --add-topic claude-code --add-topic codex --add-topic cursor --add-topic gemini-cli \
  --add-topic github-copilot --add-topic agents-md --add-topic claude-md --add-topic ai-agents \
  --add-topic context-handoff --add-topic hackathon --add-topic developer-tools \
  --add-topic agent-skills --add-topic gemini-cli-extension
```

## Description (237 characters, limit 350)

Share AI coding agent context with your teammates through git. Each person's agent (Claude Code, Codex, Cursor, Gemini CLI, Copilot) keeps .teamhandoff/<name>.md up to date; your teammate sees it on pull. No server, no AI tokens on pull.

## Topics

`claude-code`, `codex`, `cursor`, `gemini-cli`, `github-copilot`, `agents-md`, `claude-md`, `ai-agents`, `context-handoff`, `hackathon`, `developer-tools`, `agent-skills`, `gemini-cli-extension`

The last one is needed for the Gemini CLI extension gallery.

## Homepage

`https://irvinsivya.github.io/teamhandoff/` (the docs site, after it is deployed to GitHub Pages).

## Social preview

Upload `docs/launch/social-preview.png` (1280 x 640). Its source is `docs/launch/social-preview.svg`. The same image is in `docs/public/` for the docs site's OpenGraph tags.

## Plugin icon

`plugins/claude/.claude-plugin/icon.png` (512 x 512), source `icon.svg` next to it. Use it for marketplace listings that ask for an icon.
