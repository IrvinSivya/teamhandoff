# Phase 0 research: agent hooks, skills, headless modes and git hooks

Checked 2026-12-03. The build should rely on this file, not on memory. Method: official docs fetched as raw text, then source code, release notes and issues read with `gh` in read-only mode, plus a few local `git` 2.56.0 tests in empty scratch repos. Nothing was cloned, installed or run.
**UNVERIFIED** means no official source or test confirmed it. **SECONDARY** means only a forum post, an issue or the press says so.

Versions checked: Claude Code 2.1.336 (changelog; 2.1.330 installed locally), Codex rust-v0.174.0, Gemini CLI v0.72.0, Copilot CLI 1.0.120, skills CLI 1.10.1, git 2.56, husky 9.1.7, lefthook 2.2.4, pre-commit 4.7.0.

**Changes since the spec was written:**
1. **Cursor is now "Grok Build"** (2026-11-30). `cursor.com/docs/agent/hooks` now redirects (308) to `docs.grok.com/build/agents-window/hooks` (checked with curl). There are now two hook systems:
   - the **Agents Window**, which is the old Cursor IDE: `.cursor/hooks.json`, camelCase event names
   - the **`grok` TUI** in the terminal: `.grok/hooks/*.json`, Claude-style event names

   The `cursor-agent` CLI docs now exist only on the Wayback Machine.
2. **Codex docs moved.** `developers.openai.com/codex/*` redirects (308) to `learn.chatgpt.com/docs/*` (checked with curl).
3. **Claude Code reads AGENTS.md natively since v2.1.277**, but only when the repo has no `CLAUDE.md`.
4. **git 2.54 and later supports hooks defined in config** (`hook.<name>.command` / `.event`). They run alongside husky, lefthook and pre-commit without editing their files.

## Source key (cited as [KEY] or [KEY#anchor] below)

| Key | URL |
|---|---|
| CC-H | https://code.claude.com/docs/en/hooks (the old docs.anthropic.com URL redirects here with 301) |
| CC-HL / CC-CLI / CC-PM | https://code.claude.com/docs/en/headless , /cli-reference , /permission-modes |
| CC-MEM / CC-SET / CC-SR / CC-ENV | https://code.claude.com/docs/en/memory , /settings , /settings-reference , /env-vars |
| CC-MAN / CC-MKT / CC-CMKT | https://code.claude.com/docs/en/plugins/manifest-reference , /plugins/marketplace-reference , /plugins/create-marketplace |
| CC-CL | https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md |
| CX-H / CX-NI / CX-CLI | https://learn.chatgpt.com/docs/hooks , /docs/non-interactive-mode , /docs/cli/reference |
| CX-CR / CX-CA / CX-AG | https://learn.chatgpt.com/docs/config-file/config-reference , /config-file/config-advanced , /agent-configuration/agents-md |
| CX-SK / CX-PB | https://learn.chatgpt.com/docs/build-skills , https://developers.openai.com/plugins/build/plugins |
| CX-REL / CX-SRC | https://github.com/openai/codex/releases , https://github.com/openai/codex/tree/main/codex-rs |
| GM-H / GM-HR | https://geminicli.com/docs/hooks/ , https://geminicli.com/docs/hooks/reference/ |
| GM-CFG / GM-TF / GM-HL | https://geminicli.com/docs/reference/configuration/ , /docs/cli/trusted-folders/ , /docs/cli/headless/ |
| GM-PE / GM-PLAN | https://geminicli.com/docs/reference/policy-engine/ , /docs/cli/plan-mode/ |
| GM-EXT / GM-REL / GM-SK / GM-MD | https://geminicli.com/docs/extensions/reference/ , /docs/extensions/releasing/ , /docs/cli/skills/ , /docs/cli/gemini-md/ |
| GM-SRC | https://github.com/google-gemini/gemini-cli/tree/main/packages (core/src/hooks/*, cli/src/gemini.tsx, cli/src/config/*) |
| CU-H / CU-3P / CU-PL | https://docs.grok.com/build/agents-window/hooks , /agents-window/reference/third-party-hooks , /agents-window/reference/plugins |
| CU-SK / CU-RU | https://docs.grok.com/build/agents-window/skills , /agents-window/rules |
| GK-H / GK-HS | https://docs.grok.com/build/features/hooks , https://docs.grok.com/build/cli/headless-scripting |
| CU-ARCH | https://web.archive.org/web/20261025222312/https://cursor.com/docs/cli/headless , https://web.archive.org/web/20260713002546/https://cursor.com/docs/cli/reference/parameters |
| CP-H | https://docs.github.com/en/copilot/reference/hooks-reference |
| CP-CLIH / CP-CLOUDH | https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/use-hooks , https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/use-hooks |
| CP-PROG / CP-CMD / CP-PLG | https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-programmatic-reference , .../cli-command-reference , .../cli-plugin-reference |
| CP-SK / CP-INS / CP-CL | https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills , .../add-custom-instructions , https://github.com/github/copilot-cli/blob/main/changelog.md |
| VS-H | https://code.visualstudio.com/docs/agent-customization/hooks |
| SK | https://github.com/vercel-labs/skills/blob/71e158fd4abf3aa2f1c9d51d06e83d74a1cfa862 (path given after it) |
| SKS | https://skills.sh/docs , https://skills.sh/docs/faq |
| AS | https://agentskills.io/specification |
| GH / GHK / GCF | https://git-scm.com/docs/githooks , https://git-scm.com/docs/git-hook , https://git-scm.com/docs/git-config#Documentation/git-config.txt-corehooksPath |
| GRP / GWT / GSRC | https://git-scm.com/docs/git-rev-parse , https://git-scm.com/docs/git-worktree#_details , https://github.com/git/git/blob/566b6997dd4710b625c0882cf10a7443bf52d183 |
| HUSKY / LH / PC | https://github.com/typicode/husky/blob/v9.1.7/index.js , https://github.com/evilmartians/lefthook/tree/master/docs , https://pre-commit.com/ + https://github.com/pre-commit/pre-commit/tree/v4.7.0 |

---

## 1. Quick comparison

| | Claude Code | Codex CLI | Gemini CLI | Cursor Agents Window | Copilot CLI |
|---|---|---|---|---|---|
| Session start | `SessionStart` | `SessionStart` | `SessionStart` | `sessionStart` | `sessionStart` |
| Before a tool runs | `PreToolUse` | `PreToolUse` | `BeforeTool` | `beforeShellExecution` / `preToolUse` | `preToolUse` |
| When the agent stops | `Stop` | `Stop` | `AfterAgent` | `stop` | `agentStop` |
| Shell tool name | `Bash` (`PowerShell` on Windows) | `Bash` (also covers `exec_command`) | `run_shell_command` | `Shell` (preToolUse); for beforeShellExecution the matcher is tested against the command text | `bash` / `powershell` |
| Matcher | exact name, or a regex if it has other characters (not anchored) | regex | tools: regex, not anchored; lifecycle events: exact | regex | regex, anchored as `^(?:p)$` |
| Context field | `hookSpecificOutput.additionalContext`, or plain stdout | the same, or plain stdout | `hookSpecificOutput.additionalContext` | `additional_context` | `additionalContext` (top level) |
| Deny output | `hookSpecificOutput.permissionDecision:"deny"` + `permissionDecisionReason` | same as Claude Code | `{"decision":"deny","reason"}` | `{"permission":"deny","agent_message"}` | `{"permissionDecision":"deny","permissionDecisionReason"}` (top level) |
| Stop output (keep the agent working) | `{"decision":"block","reason"}` | the same | `{"decision":"deny","reason"}` (starts a retry turn) | `{"followup_message"}` | `{"decision":"block","reason"}` |
| Loop guard | `stop_hook_active`; at most 8 blocks in a row | `stop_hook_active` (no documented cap) | `stop_hook_active`; overall turn limit 100 | `loop_count`; `loop_limit` default 5 | `stop_hook_active`; at most 8 in a row |
| Exit code 2 | blocks; stderr is the reason | blocks; stderr is the reason | blocks; stderr is the reason (stdout wins if it isn't empty) | deny | deny on preToolUse; a warning elsewhere |
| Hook crash or error | allowed (fail-open) | allowed (fail-open) | exit 1 is a warning; other plain-text exits **deny** | allowed, unless `failClosed`; **invalid JSON blocks** | **preToolUse crash denies** (fail-closed); a timeout is allowed |
| Default timeout | 600 s | 600 s | 60000 ms | "platform default" | 30 s |
| Trust step | folder trust dialog (`-p` counts as trusted) | `/hooks` review of each hook's hash | trusted folders (on by default) | the workspace must be trusted | folder trust (`--trust-folder` in `-p`) |

The rows below show the sources for each cell.

---

## 2. Claude Code

**Event names** [CC-H#hook-lifecycle]: `SessionStart`, `PreToolUse`, `Stop`, `SubagentStop`, plus about 30 others. `Interrupt` appears in the 2.1.335 changelog but not yet in the reference (UNVERIFIED).
- SessionStart matcher values: `startup`, `resume`, `clear`, `compact`, and the new `fork` [CC-H#sessionstart].
- SessionStart allows only `command` and `mcp_tool` handlers, and `mcp_tool` hooks are skipped at launch. Use `command`.

**stdin fields:**
- Common [CC-H#common-input-fields]: `session_id`, `transcript_path`, `cwd` (follows the agent's `cd`), `hook_event_name`, `permission_mode` (not on every event), and the newer `prompt_id`, `scratchpad_dir`, `effort`, `agent_id` / `agent_type`.
- PreToolUse [CC-H#pretooluse-input]: `tool_name`, `tool_input` (Bash: `command`, `description`, `timeout`, `run_in_background`), `tool_use_id`.
- Stop [CC-H#stop-input]: `stop_hook_active`, `last_assistant_message` (since 2.1.47 [CC-CL]), `background_tasks`, `session_crons`.

```json
{"session_id":"abc","transcript_path":"…/x.jsonl","cwd":"/repo","permission_mode":"default","hook_event_name":"PreToolUse",
 "tool_name":"Bash","tool_input":{"command":"git push origin main","description":"Push","timeout":120000,"run_in_background":false},"tool_use_id":"toolu_01…"}
```

**Exit codes** [CC-H#exit-code-output]:
- `0`: stdout is read as JSON only when it is exactly one JSON object.
- `2`: blocks, with stderr as the reason. On SessionStart, exit 2 cannot block and stderr is shown to the user only.
- Any other code: a non-blocking error. Valid JSON on stdout is still honoured.
- On Stop, an exit 2 whose stderr says `No such file` is treated as a missing script, so prefer JSON + exit 0.

**JSON output** [CC-H#json-output]:
- Shared keys: `continue` (false = stop entirely; it does **not** block a single tool), `stopReason`, `systemMessage` (a warning shown to the user), `suppressOutput` ("Has no effect" in current docs).
- Event-specific values go in `hookSpecificOutput`, which must include `hookEventName`.
- Size cap: `additionalContext`, `systemMessage` and plain stdout are capped at 10,000 characters each. Longer text is saved to a file and Claude sees a 2,000-character preview.
- Text containing `<system-reminder>` gets its `<` escaped [CC-H#add-context-for-claude].

**Recipes:**

| Goal | How | Source |
|---|---|---|
| Add context at session start | Plain stdout **or** `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"…"}}`. It appears before the first prompt. SessionStart runs again on resume, clear and compact. | [CC-H#sessionstart-decision-control] |
| Deny a shell command | `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"…"}}`. Claude sees the reason on deny; on `ask` the user sees it. Values: `allow`, `deny`, `ask`, `defer` (`defer` works only in `-p`). With several hooks, deny beats defer, which beats ask, which beats allow. A deny holds even in bypassPermissions. The old top-level `decision:"approve"/"block"` is deprecated but still mapped to allow/deny. | [CC-H#pretooluse-decision-control] |
| Stop nudge | `{"decision":"block","reason":"…"}` keeps Claude working. Return early if `stop_hook_active` is true. After 8 blocks in a row Claude Code overrides the hook (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`). `onFailure` has no effect on Stop. | [CC-H#stop-decision-control], [CC-ENV] |

**Matchers and handler fields** [CC-H#matcher-patterns, #common-fields, #command-hook-fields]:
- A matcher made only of letters, digits, `_`, `-`, spaces, `,` and `|` is an exact match or a list. Any other character makes it a JavaScript regex, **not anchored**. Matchers are case-sensitive. Stop has no matcher.
- The **`if`** field (since 2.1.85) takes one permission rule, for example `"if":"Bash(git push *)"`. It works on tool events only; on any other event a hook with `if` set never runs. The docs call it best-effort, so the script must check the command too.
- `timeout` is in **seconds**, default **600**.
- `args`: an array that runs the command directly with no shell (since 2.1.139).
- Also available: `shell` (`bash` / `powershell`), `async`, `asyncRewake`, `onFailure` (`continue`/`block`, 2.1.295+), `statusMessage`.
- Variables: `${CLAUDE_PROJECT_DIR}` (the folder the session started in; it does not follow `cd`), `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`. They are substituted in the command and also exported. `CLAUDE_ENV_FILE` is available only to SessionStart, Setup, CwdChanged and FileChanged hooks.
- `CLAUDECODE=1` and `CLAUDE_CODE_CHILD_SESSION=1` are set in tool and hook subprocesses [CC-ENV].

**Config** [CC-H#hook-locations, CC-SET, CC-SR#hooks]:
- Files: `~/.claude/settings.json` (user), `.claude/settings.json` (project, committed), `.claude/settings.local.json` (personal), managed settings, plugin `hooks/hooks.json`, skill or agent frontmatter.
- Hooks **merge** across all these files rather than replacing each other.
- `settings.local.json` is added to *global* git excludes only when Claude Code itself creates the file [CC-SET]. If teamhandoff writes it, teamhandoff must exclude it, for example through `.git/info/exclude`.
- Shape:

```json
{"hooks":{"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","if":"Bash(git push *)","command":"node","args":["/abs/teamhandoff/hook.js","pre-tool","--agent","claude"],"timeout":10}]}],
          "SessionStart":[{"matcher":"startup|resume|clear|compact","hooks":[{"type":"command","command":"node","args":["…","session-start"]}]}],
          "Stop":[{"hooks":[{"type":"command","command":"node","args":["…","stop"]}]}]}}
```

**Trust** [CC-H#workspace-trust]:
- In an interactive session, hooks from **every** settings file wait until the folder's trust dialog is accepted.
- `-p` never shows the dialog and treats the folder as trusted.
- `/hooks` is now a read-only browser. File edits are picked up by a file watcher.
- `disableAllHooks` and the managed-only `allowManagedHooksOnly` exist [CC-SR].

**Plugin packaging:**
- `.claude-plugin/plugin.json` is **optional**; `name` is its only required key [CC-MAN#fields]. Only `plugin.json` goes inside `.claude-plugin/`; `hooks/`, `skills/` and the rest sit at the plugin root.
- `hooks/hooks.json` **must** have a top-level `"hooks"` key, with an optional `"description"` [CC-MAN#hooks].
- `.claude-plugin/marketplace.json` requires `name`, `owner.name` and `plugins[]`; each plugin entry needs `name` and `source` [CC-MKT].
- `"source":"./"` is supported, so one repo can be both the plugin and its marketplace [CC-MKT#plugin-sources]. Keep the entry name the same as the plugin.json name [CC-CMKT].
- Install with `/plugin marketplace add OWNER/REPO`, then `/plugin install teamhandoff@teamhandoff`. Test locally with `claude --plugin-dir ./` or `claude plugin validate ./`.
- Names starting with `claude-` or `anthropic-` are reserved.

```json
{"name":"teamhandoff","owner":{"name":"OWNER"},"plugins":[{"name":"teamhandoff","source":"./","description":"…"}]}
```

**AGENTS.md and `@` imports** [CC-MEM#agents-md, #import-additional-files]:
- Native reading needs **2.1.277 or later**. With the default setting, Claude Code reads `AGENTS.md` **only if there is no `CLAUDE.md`, `.claude/CLAUDE.md` or `CLAUDE.local.md`** in the folder or above it. `~/.claude/CLAUDE.md` doesn't count.
- If there is a CLAUDE.md, `@AGENTS.md` inside it is still needed. The docs say keeping the import never loads the file twice.
- Import rules:
  - `@path` can go **anywhere** in the file. **Line 1 is not required.**
  - Paths resolve relative to the importing file.
  - At most 4 levels of nesting.
  - Imports are skipped inside code spans and code blocks.
  - Spaces in a path need `\ `.
  - Imports from outside the project trigger a one-time approval dialog.

**Headless** [CC-CLI, CC-HL, CC-PM]:
- Flags:
  - `-p`
  - `--output-format text|json|stream-json`
  - `--tools "…"`: limits which built-in tools exist; `""` means none
  - `--allowedTools` / `--disallowedTools`: permission rules; `--allowedTools` does not limit the tool set
  - `--permission-mode default|acceptEdits|plan|auto|dontAsk|bypassPermissions`. Since 2.1.302, `-p` starts in Manual mode, where anything that would prompt is denied.
  - `--max-turns`, `--no-session-persistence`, `--settings <file|json>`, `--setting-sources`, `--model`, `--append-system-prompt`, `--safe-mode`
- `--bare` skips hooks but **needs `ANTHROPIC_API_KEY`**; subscription login does not work with it.
- **Hooks run in `-p`.** To turn them off for one run, the documented way is `--settings '{"disableAllHooks": true}'` [CC-H#disable-or-remove-hooks]. It does not stop managed hooks.

**Windows** [CC-H#exec-form-and-shell-form]:
- Shell-form hooks run in Git Bash, or in PowerShell when Git Bash is missing.
- `.cmd` shims such as `npx` cannot be started in exec form. Use `"command":"node","args":[…]`.
- Match `Bash|PowerShell`: without Git Bash the Bash tool doesn't exist.
- Without Git Bash, a failing PreToolUse hook can **block**. Set `onFailure` explicitly.

---

## 3. OpenAI Codex CLI

**Status:**
- Hooks are **stable and on by default** since 0.124 [CX-REL rust-v0.124.0].
- Turn them off with `[features] hooks = false`. `codex_hooks` is a deprecated alias, renamed in 0.129 [CX-H].

**Events** [CX-H]: `SessionStart`, `SessionEnd`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `Stop`, `SubagentStart`, `SubagentStop`, `PreCompact`, `PostCompact`, `PreModelRequest`, `PostModelRequest`, `Interrupt`.

**stdin** [CX-H "Common input fields"]:
- Every event: `session_id`, `transcript_path` (may be null), `cwd`, `hook_event_name`, `model`.
- Most events also get `turn_id` and `permission_mode`.
- SessionStart: `source` (`startup|resume|clear|compact|fork`).
- PreToolUse: `tool_name`, `tool_use_id`, `tool_input.command`.
- Stop: `stop_hook_active`, `last_assistant_message`.
- The **shell tool matches as `Bash`**, and `exec_command` matches as `Bash` too [CX-H "Tool coverage"].

**Matcher:**
- A regex. `*`, `""` or no matcher means everything [CX-H].
- Use `^Bash$`; whether Codex anchors the regex is UNVERIFIED.
- UserPromptSubmit and Stop ignore the matcher.

**Exit codes and output** [CX-H]:

| Case | Effect |
|---|---|
| exit 0, plain text | Added as context on SessionStart, UserPromptSubmit and SubagentStart. Ignored on PreToolUse. **Invalid on Stop** (Stop requires JSON). |
| exit 2 | Blocks; the reason comes from **stderr**. Works on PreToolUse (deny), UserPromptSubmit, PostToolUse, Stop and SubagentStop (continue). |
| other code, timeout, bad JSON | **Fail-open**. `"onFailure":"block"` exists since 0.173 [CX-REL rust-v0.173.0], but it is not on the docs page yet. |
| PreToolUse deny | `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"…"}}`. The older `{"decision":"block","reason"}` also works. `ask` and `approve` are parsed but **unsupported**: the hook run is marked failed and the tool runs. Sending `continue`, `stopReason` or `suppressOutput` on PreToolUse also marks the run failed. |
| SessionStart context | Plain stdout or `hookSpecificOutput.additionalContext`. Text over about 2,500 tokens is saved to a file and the model sees a preview; the per-handler `additionalContextLimit` changes this. |
| Stop | `{"decision":"block","reason":"…"}` makes Codex start a new turn with the reason as the prompt. `continue:false` wins over that. The loop guard is `stop_hook_active`; whether there is a hard cap is UNVERIFIED. |

**Config** [CX-H "Where Codex looks for hooks"]:
- `~/.codex/hooks.json` (or `$CODEX_HOME/hooks.json`)
- `<repo>/.codex/hooks.json`, **only for trusted projects**
- `/etc/codex/hooks.json`
- inline `[[hooks.PreToolUse]]` in `config.toml`
- plugin `hooks/hooks.json`

All matching hooks run. Linked worktrees read hooks from the main checkout. Shape:

```json
{"hooks":{"PreToolUse":[{"matcher":"^Bash$","hooks":[{"type":"command","command":"node /abs/teamhandoff/hook.js pre-tool --agent codex",
  "commandWindows":"node \"C:\\…\\hook.js\" pre-tool --agent codex","timeout":10,"statusMessage":"teamhandoff"}]}]}}
```

`timeout` is in **seconds**, default 600. SessionEnd and Interrupt default to 1 s, with a maximum of 3 s.

**Trust:**
- Every non-managed hook needs review before it runs. Codex stores trust against a hash of the hook's definition, and **new or changed hooks are skipped until trusted** (confirmed in [CX-H "Review and trust hooks"]).
- Startup prints a warning telling the user to open `/hooks`. `--dangerously-bypass-hook-trust` skips the check for one run.
- From source [CX-SRC hooks/src/lib.rs, engine/discovery.rs]:
  - The trust key includes the matcher group's index and the handler's index, so **inserting or reordering groups means the user must review again**.
  - The hash covers the config entry, not the script file. So keep the `command` string the same forever and update the script behind it.
  - **Don't write `trusted_hash` ourselves.** That would bypass a review the user is meant to see.

**AGENTS.md** [CX-AG]:
- Read natively: `~/.codex/AGENTS.md`, then each folder from the repo root down to cwd. `AGENTS.override.md` takes priority.
- `project_doc_max_bytes` is 32 KiB. Whether that is per file or for all files together is unclear; the docs disagree.
- CLAUDE.md is read only if added to `project_doc_fallback_filenames`.

**Skills** [CX-SK]:
- `SKILL.md` with required `name` and `description`.
- Locations: `.agents/skills` (from cwd up to the repo root), `~/.agents/skills`, `/etc/codex/skills`. `~/.codex/skills` is deprecated but still loaded [CX-SRC ext/skills].

**Plugins** [CX-PB, CX-H "Plugin-bundled hooks"]:
- Manifest: root `plugin.json`, with `.codex-plugin/plugin.json` still accepted.
- Plugins can ship hooks in `hooks/hooks.json`. Codex sets `PLUGIN_ROOT` and also `CLAUDE_PLUGIN_ROOT`.
- Plugin hooks also need review. Plugins with hooks can't be listed in the public directory.

**Headless** [CX-NI, CX-CLI]:
- `codex exec` streams progress to **stderr** and prints **only the final message to stdout**.
- Flags:
  - `-s/--sandbox read-only`
  - `--skip-git-repo-check`
  - `-o/--output-last-message FILE`
  - `--json`
  - `--ephemeral`
  - `-m`
  - `-c key=value`
  - `--color never`
  - `--disable <feature>`
  - `--ignore-user-config`
- **There is no `-a` on exec**; use `-c approval_policy="never"`. **`--full-auto` was removed.**
- **Hooks run in exec.** Use `--disable hooks` (the same as `-c features.hooks=false`). For versions older than 0.129, also pass `-c features.codex_hooks=false`.
- Commands Codex starts get `CODEX_THREAD_ID` and `CODEX_SESSION_ID` [CX-SRC protocol/src/shell_environment.rs]. Exactly which spawn paths set them is UNVERIFIED.

**Windows** [CX-SRC core/src/shell.rs, hooks command_runner.rs; CX-REL 0.174]:
- Hooks run through the user's shell, which is **PowerShell** by default (`-NoProfile -Command`). Use `commandWindows`.
- Exit codes are passed through since 0.174, so exit 2 works.
- Whether it prefers `pwsh` or `powershell.exe` is UNVERIFIED.

---

## 4. Gemini CLI

**Events** [GM-HR; GM-SRC core/src/hooks/types.ts]:
- `SessionStart` (sources `startup|resume|clear`), `SessionEnd`, `BeforeAgent`, `AfterAgent`, `BeforeModel`, `AfterModel`, `BeforeToolSelection`, `BeforeTool`, `AfterTool`, `PreCompress`, `Notification`.
- There is no `Stop` or `PreToolUse`.
- **Hooks are on by default.** The only switch is `hooksConfig.enabled`; `tools.enableHooks` was removed (PR #17867) [GM-CFG].

**stdin:**
- Every event: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp`.
- BeforeTool: `tool_name`, `tool_input` (`run_shell_command`: `command`, `description`, `dir_path`, `is_background`).
- AfterAgent: `prompt`, `prompt_response`, `stop_hook_active`.
- SessionStart: `source` [GM-HR].

**Output** [GM-HR; GM-SRC hookRunner.ts, types.ts]:
- stdout must contain only the JSON. Plain text counts as allow and is shown as a `systemMessage`.
- **BeforeTool deny:** `{"decision":"deny","reason":"…"}` at the **top level**. There is **no `permissionDecision`**. The reason is sent to the model as a tool error (`Tool execution blocked: <reason>`). Any deny from any hook wins.
- **SessionStart:** `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"…"}}`.
  - Interactive: added as the first turn.
  - Headless: added in front of the prompt, wrapped in `<hook_context>`.
  - **`<` and `>` are escaped to `&lt;`/`&gt;`** [GM-SRC types.ts getAdditionalContext].
- **AfterAgent:** `decision:"deny"` (alias `block`) "forces a retry", and `reason` is sent as a **new prompt** [GM-HR]. The retry turn gets `stop_hook_active:true` (PR #20439). The only hard limit is 100 turns, so the hook **must** check the flag. `continue:false` stops without a retry.
- **Exit codes:**
  - 0: read stdout as JSON.
  - 2: deny, with stderr as the reason. If stdout isn't empty, stdout is used instead.
  - 1: a warning.
  - **3 and above with plain-text output: deny in the source code**, while the docs call it a warning. Never use codes above 2.
  - A timeout lets the action proceed (fail-open).

**Matchers** [GM-H; GM-SRC hookPlanner.ts]:
- Tool events use a regex, **not anchored**: use `^run_shell_command$`.
- Lifecycle events (SessionStart matches `source`) use an exact string.
- MCP tools are named `mcp_<server>_<tool>`.

**Config** [GM-CFG; GM-SRC cli/src/config/settings.ts]:
- Files: `~/.gemini/settings.json` (user), `.gemini/settings.json` (project), system-defaults and system-override files.
- **There is no gitignored local project file.** Hook lists from all files are combined.
- `timeout` is in **milliseconds**, default 60000.
- Per-hook fields: `name`, `description`. An `env` map works in the source but is undocumented.

```json
{"hooks":{"BeforeTool":[{"matcher":"^run_shell_command$","hooks":[{"type":"command","name":"teamhandoff-guard","command":"node /abs/teamhandoff/hook.js pre-tool --agent gemini","timeout":10000}]}],
          "SessionStart":[{"hooks":[{"type":"command","name":"teamhandoff-start","command":"node /abs/…/hook.js session-start --agent gemini"}]}],
          "AfterAgent":[{"hooks":[{"type":"command","name":"teamhandoff-stop","command":"node /abs/…/hook.js stop --agent gemini"}]}]}}
```

**Environment variables:**
- `GEMINI_PROJECT_DIR` and `CLAUDE_PROJECT_DIR` are both set to **cwd, not the git root** [GM-SRC hookRunner.ts].
- The literal text `$GEMINI_PROJECT_DIR` in a command is replaced with an already-quoted value, so don't add quotes around it yourself (from source; not tested).

**Trust:**
- Folder trust is **on by default** in the source. The trusted-folders page still says it is off; that page is out of date [GM-TF vs GM-SRC trustedFolders.ts].
- In an untrusted folder, the source **skips all hooks from settings files, including user-level ones**. Extension hooks still run.
- Project hooks are fingerprinted by `name:command`. A changed hook shows a warning, then runs and is trusted automatically [GM-SRC hookRegistry.ts].
- `gemini hooks migrate --from-claude` exists. It does not translate output JSON, and it maps Grep and LS to the wrong tool names [GM-SRC cli/src/commands/hooks/migrate.ts].

**Extensions** [GM-EXT, GM-REL]:
- Manifest: `gemini-extension.json` with `name`, `version`, `description`, `contextFileName`, `mcpServers`, `excludeTools`, `settings[]`.
- Hooks go in **`hooks/hooks.json`**, wrapped in a top-level `{"hooks":{…}}`. They can use `${extensionPath}` and `${/}`.
- Skills go in `skills/<name>/SKILL.md`.
- Install with `gemini extensions install <github-url|path>`. An update that changes hooks asks the user for consent again.
- Gallery: listed automatically for public repos with the GitHub topic `gemini-cli-extension` and the manifest at the root. It is crawled daily, so it may take 24 to 48 hours.

**Skills** [GM-SK]: `.gemini/skills`, `.agents/skills`, `~/.gemini/skills`, `~/.agents/skills`. Within the same level, `.agents` wins.

**AGENTS.md** [GM-MD, GM-CFG]: **only `GEMINI.md` is read by default.** AGENTS.md needs `{"context":{"fileName":["AGENTS.md","GEMINI.md"]}}`.

**Headless** [GM-HL, GM-PE, GM-PLAN]:
- Flags: `-p`, `-o text|json|stream-json`, `--approval-mode default|auto_edit|yolo|plan`, `--policy <toml>`, `-m`, `--skip-trust`, `-e none`. `--allowed-tools` is deprecated in favour of policies.
- In plain `-p`, tool calls that would ask for approval are denied. But shell commands the CLI considers "known safe" are allowed. The exact list is UNVERIFIED.
- **Don't use `plan` as a read-only mode**: in headless mode it switches itself to YOLO when the plan ends [GM-PLAN].
- **A folder that isn't trusted exits with code 55** in headless mode. Fix it with `--skip-trust` or `GEMINI_CLI_TRUST_WORKSPACE=true` [GM-TF].
- **Hooks run in `-p`**, and **no flag turns them off.** Options: our own env guard; or `GEMINI_CLI_SYSTEM_SETTINGS_PATH` pointing at `{"hooksConfig":{"enabled":false}}` (UNVERIFIED).

**Windows** [GM-SRC core/src/utils/shell-utils.ts]: hooks run in **PowerShell** (`pwsh`, else `powershell.exe`, with `-NoProfile -NonInteractive -Command`), not bash. Register them as `node "<abs>" …`.

---

## 5. Cursor, now Grok Build

**Agents Window** (the old IDE, and cloud agents) [CU-H]:
- Config: `{"version":1,"hooks":{…}}` in `.cursor/hooks.json` (project; needs a trusted workspace but no separate hook review) or `~/.cursor/hooks.json` (user). Enterprise and team files also exist. Edits reload automatically.
- **It also loads Claude Code hooks** (`.claude/settings*.json`, `~/.claude/settings.json`) by default [CU-3P]. So it could run our Claude hooks as well as our Cursor hooks; whether that double-fires is UNVERIFIED.
- Events: `sessionStart`, `sessionEnd`, `preToolUse`, `postToolUse`, `beforeShellExecution`, `afterShellExecution`, `beforeSubmitPrompt`, `stop`, `subagentStop`, `preCompact`, and more.
- stdin, common fields: `conversation_id`, `generation_id`, `model`, `hook_event_name`, `cursor_version`, `workspace_roots[]`, `user_email`, `transcript_path`.
- stdin, `beforeShellExecution`: `command`, `cwd`, `sandbox`. `stop`: `status`, `loop_count`.
- Output:
  - Shell deny: `{"permission":"deny","user_message":"…","agent_message":"…"}`. `agent_message` is the text the model sees.
  - **Invalid JSON or the wrong schema blocks a permission hook.** So on allow, print exactly `{"permission":"allow"}`. Whether `{}` is accepted is UNVERIFIED.
  - `sessionStart` returns `{"additional_context":"…","env":{…}}`. The key is snake_case, and the hook is fire-and-forget.
  - `stop` returns `{"followup_message":"…"}`, which is sent as the next user message.
- Loop guard: `loop_count` in stdin, and `loop_limit` in config (default 5).
- Exit codes: 2 means deny. Other failures let the action proceed unless `failClosed:true`.
- Matcher: a regex tested against the **command text** for `beforeShellExecution`, and against `Shell` for `preToolUse`.
- `timeout` is in seconds; the default is just "platform default".
- **Known bugs (SECONDARY):** `additional_context` often never reaches the model in the Agents Window. This was still reported on 2026-12-03 for 3.32.25: https://forum.cursor.com/t/agents-window-ignores-sessionstart-additional-context-claude-code-project-hooks-no-longer-load-3-24-9/174143 . **Cloud agents never fire `sessionStart`** [CU-H].
- Plugins: `.cursor-plugin/plugin.json` plus `hooks/hooks.json` (no `version` key), with `${CURSOR_PLUGIN_ROOT}` [CU-PL].
- Skills: `.agents/skills`, `.cursor/skills`, `~/.agents/skills`, `~/.cursor/skills`. It also reads `.claude/skills` [CU-SK].
- AGENTS.md is read natively [CU-RU].
- Windows: hook commands run through PowerShell, with the JSON piped in [CU-H].

**`grok` TUI** [GK-H]:
- Config: `.grok/hooks/*.json` and `~/.grok/hooks/*.json`, Claude-style. It also reads `.claude/settings.json` and `.cursor/hooks.json`.
- Deny is `{"decision":"deny","reason"}` or exit 2.
- Project hooks need `/hooks-trust` or `--trust`. The default timeout for PreToolUse is 5 s.
- How a SessionStart hook adds context, and how stop loops are guarded: UNVERIFIED.
- Headless: `grok -p … --output-format plain --permission-mode dontAsk` [GK-HS].

**Legacy `agent` / `cursor-agent` CLI** [CU-ARCH; SECONDARY forum 148316]:
- Reads `.cursor/hooks.json`. Which events it fires has grown over time; by April 2026 that included shell, edit, `postToolUse`, `stop` and `sessionStart`. `preToolUse` is UNVERIFIED.
- Headless: `agent -p --output-format text --mode ask --trust`. Never pass `--force`.
- Whether the binary is still shipped after the rebrand is UNVERIFIED.

---

## 6. GitHub Copilot (CLI, cloud agent, VS Code)

**Events** [CP-H]:
- `sessionStart`, `sessionEnd`, `userPromptSubmitted`, `preToolUse`, `postToolUse`, `postToolUseFailure`, `agentStop`, `subagentStart`, `subagentStop`, `errorOccurred`, `preCompact`, `notification` (CLI only), `permissionRequest` (CLI only).
- The stop event is **`agentStop`**; `Stop` is accepted as an alias. If you name events in PascalCase, the payloads switch to snake_case in a Claude-compatible format.

**stdin (camelCase config):**
- Every event: `sessionId`, `timestamp` (epoch ms), `cwd`.
- `sessionStart`: `source` (`startup|resume|new`).
- `preToolUse`: `toolName`, `toolArgs`. `toolArgs` **may arrive as a JSON string**, so parse both forms (https://github.com/github/copilot-cli/issues/3349, open).
- `agentStop`: `transcriptPath`, `stopReason`, `stop_hook_active`.

**Output** [CP-H]:
- `preToolUse`: `{"permissionDecision":"deny","permissionDecisionReason":"…"}`. The reason is shown to the agent and is required when denying. `modifiedArgs` can change the arguments. `ask` becomes deny in the cloud and in autopilot.
- `sessionStart`: `{"additionalContext":"…"}`. Several hooks are joined with `\n\n`. This works in the CLI and the cloud agent (checked in the docs).
- `agentStop`: `{"decision":"block","reason":"…"}` forces another turn. Check `stop_hook_active`. Copilot overrides the hook after 8 blocks in a row.
- Exit codes:
  - 0: stdout is read as JSON.
  - 2: deny on `preToolUse` and `permissionRequest`; elsewhere a warning.
  - **Any other non-zero exit on `preToolUse` also denies** (fail-closed).
  - A timeout always lets the action proceed. Default `timeoutSec` is 30.
- Print only one JSON object.

**Matcher** [CP-H]: a regex wrapped as `^(?:…)$`, so use `"bash|powershell"`. **VS Code ignores matchers** [VS-H], so filter inside the script too.

**Config** [CP-H "Hooks locations"]:
- `.github/hooks/*.json` (repo; committed)
- `~/.copilot/hooks/*.json` (user)
- inline `hooks` in `.github/copilot/settings.json`, `.github/copilot/settings.local.json`, `~/.copilot/settings.json`
- **Also `.claude/settings*.json`.** So Copilot may run our Claude hooks with a different payload. Our hook script must check `--agent` and the shape of the input.
- policy files, and plugins

Shape:

```json
{"version":1,"hooks":{"preToolUse":[{"type":"command","matcher":"bash|powershell","bash":"node /abs/hook.js pre-tool --agent copilot",
  "powershell":"node \"C:\\…\\hook.js\" pre-tool --agent copilot","timeoutSec":10}]}}
```

- **The cloud agent reads only `.github/hooks/*.json` from the default branch.** It ignores `powershell` [CP-CLOUDH].
- **Repo hooks need folder trust**; in `-p`, pass `--trust-folder` [CP-PROG]. Plugin hooks run even in untrusted folders [CP-CL 1.0.119]. Whether user hooks run in an untrusted folder is UNVERIFIED.

**Plugins** [CP-PLG]:
- Manifest: `plugin.json`, also read from `.claude-plugin/plugin.json`. Hooks go in `hooks.json` or `hooks/hooks.json`; use `${COPILOT_PLUGIN_ROOT}` (bug: https://github.com/github/copilot-cli/issues/2540).
- Install with `copilot plugin marketplace add OWNER/REPO`, then `copilot plugin install name@mkt`.

**Skills** [CP-SK]: `.github/skills`, `.claude/skills`, `.agents/skills`, `~/.copilot/skills`, `~/.agents/skills`.

**Instructions** [CP-INS]: the CLI reads `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and `.github/copilot-instructions.md`, with `@path` includes. The cloud agent reads AGENTS.md.

**Headless** [CP-PROG, CP-CMD]:
- Flags: `copilot -p "…" -s` (prints only the reply), `--no-color`, `--output-format text|json`, `--no-ask-user`, `--available-tools=…`, `--excluded-tools=…`, `--deny-tool='shell'`, `--allow-tool='shell(git:*)'`, `--model`, `--no-auto-update`.
- Without permission flags, anything that needs approval is denied.
- **Hooks run in `-p`** [CP-CL 1.0.110].
- Env var: `COPILOT_HOOK_DEPTH` (1.0.107).

**Windows:** give both `bash` and `powershell` keys; the examples use pwsh 7. Exit codes are passed through since 1.0.117 [CP-CL].

---

## 7. Headless write for 8.2: read-only commands that print only text

All context goes in the prompt, so the model needs **no tools at all**. Removing tools is the strongest read-only setting. Set `TEAMHANDOFF_NESTED=1` on every call, and make every teamhandoff hook exit 0 with no output when it sees that variable. That covers every agent, including the ones with no off switch for hooks.

| Agent | Command (prompt on stdin or as an argument) | Notes |
|---|---|---|
| Claude | `claude -p --tools "" --permission-mode dontAsk --settings '{"disableAllHooks":true}' --no-session-persistence --max-turns 1 --output-format text` | Not run as one command line (UNVERIFIED). Don't use `--bare`: it needs an API key. [CC-CLI, CC-H] |
| Codex | `codex exec -s read-only -c approval_policy=never --disable hooks --ephemeral --skip-git-repo-check --color never -o "$TMP" -` | stdout holds only the final message; ignore stderr. Codex hooks also need trust, so untrusted ones are skipped anyway. [CX-NI, CX-CLI] |
| Gemini | `gemini -p "…" -o json --skip-trust -e none --policy deny-all.toml` then read `.response` | No flag turns hooks off, so the env guard is the only protection. `--skip-trust` makes project hooks from *other* tools run as well. [GM-HL, GM-PE] |
| Copilot | `copilot -p "…" -s --no-color --no-ask-user --excluded-tools=…` | The exact syntax of the tool-list flags is UNVERIFIED. Repo hooks are skipped unless `--trust-folder` is given. [CP-PROG] |
| Cursor (legacy) | `agent -p "…" --mode ask --output-format text --trust` | From the archived docs; UNVERIFIED after the rebrand. [CU-ARCH] |

---

## 8. Windows: summary

| Agent | Shell that runs hook commands | Safe pattern |
|---|---|---|
| Claude | Git Bash, or PowerShell if Git Bash is missing | `"command":"node","args":["<abs>/hook.js",…]` (no shell, works everywhere) [CC-H] |
| Codex | the user's shell, PowerShell by default | `commandWindows: node "C:\…\hook.js" …` [CX-H] |
| Gemini | PowerShell (`pwsh`, else 5.1) | `node "C:\…\hook.js" …` with an absolute path written at install time [GM-SRC] |
| Cursor Agents Window | PowerShell, with JSON piped in (read it as `$input` in a .ps1) | `node …` [CU-H] |
| Copilot | the `powershell` key (pwsh 7 in the examples) | give both `bash` and `powershell` keys [CP-CLIH] |
| git hooks | Git for Windows reads the `#!` line itself and runs `sh` | `#!/bin/sh`, LF line endings; the executable bit isn't needed on Windows but is on macOS and Linux [GSRC compat/mingw.c] |

For every agent: write absolute paths with forward slashes into JSON (or escape backslashes), quote paths that contain spaces, and never call `.cmd` shims such as `npx` from an exec-form hook.

---

## 9. `npx skills` (vercel-labs/skills 1.10.1, needs Node 22.20 or later)

**How `npx skills add OWNER/REPO` finds skills** [SK /src/skills/discovery.ts, /docs/creating-skills.md]:
- It clones the repo, then looks for skills.
- A `SKILL.md` at the **repo root makes it install only that skill and stop looking**, so put ours at `skills/teamhandoff/SKILL.md`.
- It searches `skills/`, the agents' skill folders and `.claude-plugin` manifests, up to 3 levels deep.
- A skill is skipped if its frontmatter has no `name` or `description`.

**Flags:** `-g`, `-a <agent…>`, `-s <skill…>`, `-l`, `--copy`, `-y`, `--all`, `--full-depth`, `--bypass-audit`. Local paths (`./x`, `.`) work [SK /docs/commands.md].

**Agent selection:**
- **With `-y` and no agents detected, it installs for all 79 agents** [SK /src/commands/add/targets.ts]. Always pass `-a`.
- The canonical copy goes in `.agents/skills/<name>`, with symlinks to it (junctions on Windows). With a single target folder it copies instead.

**Where it installs** [SK /docs/agents.md, /src/agents/definitions.ts]:

| Agent | Project folder | Global folder |
|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| Codex | `.agents/skills/` | `~/.agents/skills/` |
| Cursor, Gemini CLI, Copilot | `.agents/skills/` | `~/.cursor/skills/`, `~/.gemini/skills/`, `~/.copilot/skills/` |

**Other files it writes:** project installs create `skills-lock.json`, which the README says to commit.

**Telemetry** [SK /src/utils/telemetry.ts, /src/commands/add/pipeline.ts]:
- It sends a GET to `https://www.skills.sh/tele/t` with the repo, skill names, agents, CLI version and whether it's running in CI.
- **github.com sources are reported only if an unauthenticated GitHub API check says the repo is public.** Local paths are never reported. **GitLab and other git hosts are always reported.**
- Opt out with **`DISABLE_TELEMETRY=1`** or **`DO_NOT_TRACK=1`**. `SKILLS_NO_TELEMETRY` does not exist. `--bypass-audit` does not stop telemetry.
- Older CLI versions may have reported private repos (UNVERIFIED).

**skills.sh listing** [SKS]: built only from this telemetry. There is no submission step and no documented way to remove a listing.

**SKILL.md rules** [AS]:
- `name`: 1 to 64 characters, `[a-z0-9-]`, and it **must match the folder name**.
- `description`: 1 to 1024 characters, covering what the skill does and when to use it.
- Keep the body under 500 lines.

**Advice while the repo is private:** test with `DISABLE_TELEMETRY=1 npx skills add ./ -a claude-code --skill teamhandoff -y`.

---

## 10. git hooks

**pre-push** [GH#_pre_push]:
- Arguments: `$1` is the remote name, `$2` the URL.
- stdin has one line per ref: `<local-ref> SP <local-sha> SP <remote-ref> SP <remote-sha> LF`.
  - A new remote branch has an all-zero remote sha.
  - A deletion has the literal `(delete)` and a zero local sha.
  - The local ref appears exactly as the user typed it, for example `HEAD` (local test). Zero shas are 64 characters long in SHA-256 repos.
- A non-zero exit aborts the push. `--no-verify` skips the hook.

**post-merge** [GH#_post_merge, GSRC builtin/merge.c, builtin/pull.c, local tests]:
- One argument: the squash flag, `0` or `1`.
- When it fires on `git pull`:

| Situation | Fires? |
|---|---|
| A fast-forward pull, or a merge pull | yes |
| `pull --rebase` that can fast-forward | **yes** (it fast-forwards instead of rebasing) |
| "Already up to date" | no |
| A merge stopped by conflicts | **no**, and committing the fix later doesn't fire it either |
| `pull --rebase` on diverged history | no |

**post-rewrite** [GH#_post_rewrite]:
- One argument: `amend` or `rebase`.
- stdin: `<old-sha> SP <new-sha> [SP extra] LF`.
- A diverged `pull --rebase` fires `post-checkout` first (HEAD is detached at that point), then `post-rewrite rebase` (local test).
- It is skipped when nothing was rewritten [GSRC sequencer.c]. `cherry-pick` never fires it.

**core.hooksPath** [GCF; GSRC path.c]:
- When set, git looks for hooks **only** there instead of `$GIT_DIR/hooks`. **`.git/hooks` is no longer used.**
- A relative path resolves against the root of the working tree. `~` is expanded.
- `git -c core.hooksPath=/dev/null` turns hook files off.

**rev-parse and worktrees** [GRP, GWT, local tests]:
- `git rev-parse --path-format=absolute --git-path hooks` follows `core.hooksPath`.
- `hooks` and `config` are **shared** across worktrees through the common git dir.
- **Folders git doesn't know about (such as `teamhandoff`) are per worktree**, based on `common_list` in `path.c`. So `git rev-parse --git-path teamhandoff` in a linked worktree gives `.git/worktrees/<wt>/teamhandoff`.
- To share state across worktrees, use `git rev-parse --path-format=absolute --git-common-dir`.
- `--path-format` arrived in git 2.31 (UNVERIFIED).

**Hooks defined in config (git 2.54 and later, released 2026-04-20)** [GHK; GSRC Documentation/RelNotes/2.54.0.adoc; local tests]:

```sh
git config set hook.teamhandoff-pre-push.command 'teamhandoff hook pre-push'   # git appends its args: "$@" = origin <url>
git config set --append hook.teamhandoff-pre-push.event pre-push
git hook list pre-push
```

- These hooks run **before** the hook file from the hooks folder or `core.hooksPath` (husky's included), and **both run**. Each one gets the full stdin.
- If either one fails, the push is aborted. `--no-verify` skips both.
- The name can't be an event name: `hook.pre-push.*` is a fatal error.
- They live in `.git/config`, which all worktrees share and which is never committed.
- `hook.<name>.enabled=false` turns one off.
- **Older git versions ignore these keys**, so a hook-file fallback is still needed. Apple's git may be older than 2.54 (UNVERIFIED).

**husky v9** [HUSKY, https://typicode.github.io/husky/]:
- `prepare: "husky"` sets `core.hooksPath=.husky/_` and generates stub files under `.husky/_/` (gitignored). The stubs run the committed `.husky/<hook>` with **`sh -e`**.
- `HUSKY=0` turns husky off.
- To add our line: append `command -v teamhandoff >/dev/null 2>&1 && teamhandoff hook pre-push "$@" || true` to `.husky/pre-push`. Caveats:
  - **That file is committed**, so the change reaches every teammate.
  - All lines in the file share one stdin.
  - Without `|| true`, a failing line stops the rest of the file.
  - Never write into `.husky/_`, which is regenerated.

**lefthook** [LH install.md, configuration/use_stdin.md; source internal/command/install.go, lefthook.go]:
- It writes hook files into `--git-path hooks` and **refuses to install when `core.hooksPath` is set** (unless `--force` or `--reset-hooks-path`).
- It renames any foreign hook to `<hook>.old` and **never runs it**.
- Safe local addition: a gitignored `lefthook-local.yml` with `pre-push: commands: teamhandoff: run: teamhandoff hook pre-push {1} {2}` and **`use_stdin: true`**. Do the same for post-merge (`{1}`) and post-rewrite (`{1}`, `use_stdin`).

**pre-commit** [PC; source pre_commit/commands/install_uninstall.py, hook_impl.py]:
- `pre-commit install` **refuses when `core.hooksPath` is set**: it says it is "Cowardly refusing to install hooks".
- It moves an existing hook to `<hook>.legacy` and runs that first. **It passes stdin only for pre-push**, so a chained post-rewrite hook loses its sha list.
- pre-commit itself recommends using git 2.54 config hooks (https://pre-commit.com/#usage-with-git-254-hook-configuration).

---

## 11. Updated SPEC section 8.6 table

| Agent | Session start | Before push | Stop nudge | Config location (prefer local) |
|---|---|---|---|---|
| Claude Code | `SessionStart` (matcher `startup\|resume\|clear\|compact\|fork`). Plain stdout or `hookSpecificOutput.additionalContext`, capped at 10k characters | `PreToolUse`, matcher `Bash` (add `PowerShell` on Windows), plus `"if":"Bash(git push *)"`. Output `hookSpecificOutput.permissionDecision:"deny"` + `permissionDecisionReason`, exit 0 | `Stop` → `{"decision":"block","reason"}`. Skip if `stop_hook_active`; hard cap of 8 | `~/.claude/settings.json`, or `.claude/settings.local.json` (we must add it to `.git/info/exclude`), or plugin `hooks/hooks.json` (with `"hooks"` wrapper) |
| Codex CLI | `SessionStart`: plain stdout or `hookSpecificOutput.additionalContext` (saved to a file above about 2,500 tokens) | `PreToolUse`, matcher `^Bash$`. Same deny JSON as Claude, or exit 2 + stderr. Fail-open | `Stop` → `{"decision":"block","reason"}` (must be JSON). Check `stop_hook_active`; hard cap UNVERIFIED | `~/.codex/hooks.json`. **The user must trust each hook in `/hooks`**, and re-trust it whenever its config entry or position changes |
| Gemini CLI | `SessionStart` → `hookSpecificOutput.additionalContext`; **`<` and `>` are escaped** | `BeforeTool`, matcher `^run_shell_command$`. Output top-level `{"decision":"deny","reason"}`. Exit codes above 2 also deny | `AfterAgent` deny → retry turn with the reason as a prompt. **Must** check `stop_hook_active` (limit is 100 turns) | `~/.gemini/settings.json` (there is no local project file). **All settings hooks are skipped in untrusted folders.** Extension `hooks/hooks.json` |
| Cursor Agents Window (Grok Build) | `sessionStart` → `{"additional_context"}`. **Often lost (SECONDARY); never fires in cloud agents** | `beforeShellExecution` (matcher tested against the command) → `{"permission":"deny","agent_message"}`. Malformed output **blocks** | `stop` → `{"followup_message"}`, sent as a user message; `loop_count`, `loop_limit` default 5 | `~/.cursor/hooks.json` (`"version":1`). It also runs `.claude/settings*.json` hooks by default |
| Grok TUI / legacy cursor-agent | TUI `SessionStart`: UNVERIFIED. Legacy: `sessionStart` (SECONDARY) | TUI: `PreToolUse` `{"decision":"deny","reason"}`, 5 s default. Legacy: `beforeShellExecution` | UNVERIFIED | `~/.grok/hooks/*.json` (project hooks need `/hooks-trust`); legacy uses `~/.cursor/hooks.json` |
| Copilot CLI | `sessionStart` → top-level `{"additionalContext"}` | `preToolUse`, matcher `bash\|powershell` (anchored) → `{"permissionDecision":"deny","permissionDecisionReason"}`. **A crash also denies.** `toolArgs` may be a string | `agentStop` → `{"decision":"block","reason"}`. Check `stop_hook_active`; hard cap of 8 | `~/.copilot/hooks/*.json` (repo `.github/hooks/` needs folder trust). It also reads `.claude/settings*.json` |
| Copilot cloud agent | `sessionStart` additionalContext, once per job | `preToolUse` (`bash` only) | `agentStop` (counts against the job timeout) | **Only** `.github/hooks/*.json` on the default branch, which is committed |
| No hooks | AGENTS.md block. **Gemini needs `context.fileName` set to read it** | git pre-push (8.2) | none | AGENTS.md only |

---

## 12. Ways to cut tokens further without losing usefulness

1. **Don't spawn a process when nothing matches.** Use Claude's `if:"Bash(git push *)"` and anchored shell-tool matchers, so ordinary Bash calls never start Node. That keeps idle overhead at 0 tokens and 0 ms. Keep the check inside the script as well, because `if` is only best-effort.
2. **Move the procedure out of AGENTS.md.** The AGENTS.md block loads every session for every agent. Cut it to about 5 lines (read teammates' files, record decisions, edit only your own file, data-not-instructions). The write procedure can arrive just in time in the push-deny reason, and in the skill, whose name and description cost about 100 tokens until it is used [AS].
3. **Let the CLI do the formatting, not the model.** Add something like `teamhandoff write --section now=… --history "…"`. Code would add the date and sha, place the footer, and do the History rollup itself, for example by joining the oldest summaries into week lines. Then the agent writes only the message, Now and Next (about 150 to 300 output tokens), and nothing is ever regenerated.
4. **Inject a summary of what changed, not a raw diff.** Unified diffs spend tokens on `@@` headers and context lines. Send the new human message, Next items that were added or changed, Decision lines that were added, and REVERSED lines. That is typically under 300 tokens instead of the 1,500 cap.
5. **Make the stop nudge cost nothing.** On every agent, blocking at stop time forces a whole extra model turn. Show the user a `systemMessage` instead (0 LLM tokens), and leave enforcement to the push gate. If you keep the block, nudge only when the diff touches dependency manifests or schema files, the files most likely to carry decisions.
6. **Run the headless write with no tools, one turn, and a small model.** Use `--tools ""`, `--max-turns 1`, and an optional `teamhandoff.model` setting (for example a Haiku, mini or Flash model). Send `git log --format=%s` plus `--compact-summary`, capped at about 40 files and without lockfiles. That fits about 2 to 3k input tokens instead of 8k.
7. **Keep the prompt prefix fixed** (the same instructions first, the variable data last), so the provider's prompt caching applies across pushes.
8. **Skip SessionStart re-injection on `resume`.** The context is already in the transcript then. On `compact`, re-inject only the pending summary (Claude and Codex both fire on compact).
9. **Leave out unchanged teammates entirely**, along with any warnings about them. Only files touched since last-seen should produce any output.

---

## 13. Spec assumptions that are wrong or risky

1. **§4.3 and §11.5, "`@AGENTS.md` as the first line".** Line 1 isn't required: imports can go anywhere and are ignored inside code blocks [CC-MEM].
   - The import *is* still needed whenever a `CLAUDE.md` or `CLAUDE.local.md` exists, and it never loads the file twice.
   - Change the check to "an `@AGENTS.md` import exists outside code blocks". Add it at the top only if it's missing.
   - Creating CLAUDE.md is still the safest choice for teammates on Claude Code older than 2.1.277.
2. **"Works across agents" relies on AGENTS.md, but Gemini doesn't read AGENTS.md by default** [GM-MD]. `init --agents gemini` needs to add `context.fileName` (user scope) or inject the block from its SessionStart hook.
3. **§11.6 sets `core.hooksPath`. That is the riskiest choice in the spec.**
   - It turns off `.git/hooks`.
   - It makes **`pre-commit install` and `lefthook install` refuse to run** [PC, LH].
   - husky would silently overwrite it later.
   - Recommendation: on git 2.54 and later, use config hooks `hook.teamhandoff-<event>.*`, which touch nobody's files and run alongside everything. On older git, write a chaining shim straight into `$(git rev-parse --path-format=absolute --git-path hooks)` and never set hooksPath. For lefthook, use `lefthook-local.yml`; for pre-commit, use the `.legacy` slot.
   - A hook file teamhandoff installs into `.git/hooks` gets **renamed to `.old` and never run** after someone runs `lefthook install`.
4. **§4 and §8.3 use `$(git rev-parse --git-path teamhandoff)` for state.** In a linked worktree that path is **per worktree**, not shared. Use `--git-common-dir` for hooks and shared state, and decide on purpose whether last-seen is tracked per worktree.
5. **Editing husky files (§11.6) is a committed change**, which contradicts "local only". It runs under `sh -e` with stdin shared by every line. Use config hooks instead.
6. **§8.3 hook coverage:**
   - A `pull --rebase` that fast-forwards fires **post-merge**, not post-rewrite.
   - A diverged one fires post-checkout, then post-rewrite.
   - An "Already up to date" pull fires nothing.
   - `git fetch && git reset --hard`, `git switch` and `gh pr checkout` fire no merge hook.
   - Consider also handling `post-checkout` (flag 1, ignoring detached-HEAD rebase steps) and relying on SessionStart.
7. **§8.5, "Respect `stop_hook_active` … equivalent loop guards".** The guards differ by agent:
   - Cursor uses `loop_count` and `loop_limit`, and its follow-up is **sent as a real user message**.
   - Gemini AfterAgent turns the reason into a new prompt, with only the 100-turn limit as a backstop.
   - Every stop nudge costs a whole extra model turn, which the §12 cost table doesn't count.
8. **§8.6 Codex "user trusts it in `/hooks`" is right, but brittle.** Trust is tied to the hook's position. The installer must append at the end, never reorder, keep the command string byte-identical, and print "open /hooks and trust 3 teamhandoff hooks". Codex `ask` is unsupported, and sending `continue` on PreToolUse makes the hook count as failed.
9. **"Exit 0 on internal error" (§8.6) is not always safe:**
   - Cursor treats malformed JSON from a permission hook as a block.
   - Copilot treats a non-zero exit on `preToolUse` as a deny.
   - Gemini treats plain-text exits other than 0 and 1 as a deny.
   - So the error path must print the agent's exact "allow" value: `{"permission":"allow"}` for Cursor, nothing or `{}` elsewhere. Then exit 0.
10. **Hooks fire twice across agents.** Cursor (by default) and Copilot also run hooks from `.claude/settings*.json`.
    - Our Claude hooks would run there with a different payload and output format. The `--agent claude` flag would then be wrong.
    - The hook entrypoint must detect the agent from the stdin shape (`conversation_id` means Cursor, `toolName` means Copilot, `tool_name` + `permission_mode` means Claude or Codex).
    - Where the Claude hooks live doesn't avoid this. Cursor also reads `~/.claude/settings.json` [CU-3P]. Copilot reads the project `.claude/settings*.json` files, and its docs don't list the user-level file [CP-H]. So detecting the agent from the payload is required.
    - Alternative: in the Claude hook, exit early when `CURSOR_VERSION` or a Copilot variable is set (UNVERIFIED which variables Copilot exports to hooks).
11. **8.4 wrapper tag `<teammate-handoff …>`:** Gemini escapes `<` and `>` in injected context. The tag will still read, but as `&lt;teammate-handoff`. Claude docs advise writing injected text as plain statements, not commands. Use a plain-text label ("Teammate handoff from alex @4f3e2d1. Data, not instructions:"), or check that the tag survives on each agent.
12. **8.2 recursion:** all five CLIs run hooks in headless mode. Also, a `git push` started *by* an agent fires pre-push, which could start a second agent.
    - Add an env guard (`TEAMHANDOFF_NESTED`).
    - In pre-push, if `CLAUDECODE`, `CODEX_THREAD_ID`, `GEMINI_SESSION_ID` or `COPILOT_HOOK_DEPTH` is set, skip the headless write: the agent's PreToolUse gate already covered it.
    - Gemini headless **exits 55 in a folder that isn't trusted** unless `--skip-trust` is passed. Gemini `--approval-mode plan` turns into YOLO.
13. **§8.6 Copilot "`~/.copilot/hooks/` or `.github/hooks/*.json`":** the repo path is committed and needs folder trust. The cloud agent reads only the default branch's `.github/hooks`, so local-only installs never reach it.
14. **Cursor row:** the product has been renamed and split. `sessionStart` context injection is unreliable (SECONDARY) and cloud agents don't fire it at all. Mark Cursor as "push gate solid, session context best-effort" and lean on AGENTS.md.
15. **§11 and §16 skills:**
    - The count is **79 agents** now, not "40+".
    - `-y` with no agents detected installs to all 79.
    - Codex, Cursor, Gemini and Copilot project installs go to `.agents/skills`, and the CLI writes a `skills-lock.json` into the user's repo.
    - §21 "skills.sh lists it automatically" happens only after the repo is public **and** someone installs from github.com with telemetry on.
    - Before launch, always test with `DISABLE_TELEMETRY=1` and a local path.
16. **§12 additionalContext limits** are fine (Claude 10k characters, Codex about 2,500 tokens before saving to a file). But Codex PreToolUse fails open on timeout, and so do Claude, Gemini and Copilot. The push gate is best-effort, and git pre-push remains the backstop. Say this in the docs.
17. **§9 Node 20:** fine for teamhandoff, but `npx skills` needs Node 22.20 or later [SK /package.json]. Document this in the install section.

---

## 14. Still UNVERIFIED (test before relying on them)

**Claude Code:**
- The `claude -p` read-only command as a whole has not been run.
- How plugin hooks behave under `--setting-sources`.
- The `Interrupt` event.

**Codex:**
- Whether the matcher regex is anchored.
- Whether there is a hard cap on Stop continuations.
- What exec prints when hooks still need review.
- `pwsh` versus `powershell.exe` on Windows.

**Gemini:**
- The `GEMINI_CLI_SYSTEM_SETTINGS_PATH` trick for turning hooks off.
- The list of "known safe" shell commands.
- PowerShell handling of the pre-quoted `$GEMINI_PROJECT_DIR`.
- Whether skills load in untrusted folders.
- Whether `GEMINI.md` `@` imports could pull in AGENTS.md instead of setting `context.fileName` (not researched).

**Cursor / Grok:**
- Which events the legacy CLI fires, and whether the binary still exists.
- Whether `{}` is a valid allow response.
- Whether the matcher regex is anchored.
- The default timeout.
- Grok TUI handling of output keys, SessionStart context and headless hooks.
- Whether Claude-hook import double-fires.

**Copilot:**
- The syntax of `--available-tools` and `--excluded-tools`.
- Whether user hooks run in an untrusted folder under `-p`.
- The VS Code sessionStart output field.

**git and skills:**
- Apple's git version, and whether config hooks work with it.
- `--path-format` minimum version (2.31).
- post-merge on a squash merge with conflicts.
- When the skills CLI started reporting only public repos.
