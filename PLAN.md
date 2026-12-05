# PLAN.md: teamhandoff build plan

Source of truth: SPEC.md, including its "Spec changes" list (which wins over the text above it). This plan says how and in what order. Every milestone ends with: typecheck, lint, full test suite and its integration tests green; a fresh-subagent review of the diff (bugs, prompt and command injection, Windows paths, unclear code) with findings fixed; small Conventional Commits pushed to the private remote.

## Architecture in one screen

```
src/cli.ts                 argv parsing, command dispatch, --help/--json, exit codes
src/commands/*.ts          one file per CLI command, thin: parse flags, call core/install/agents
src/core/
  git.ts                   execFile wrapper (argument arrays only, never a shell), typed helpers
  paths.ts                 repo root, common dir, state dir, HANDOFF_DIR = ".teamhandoff"
  user.ts                  user slug resolution and validation
  format.ts                parse/serialize a handoff file (message, sections, footer); lossless round trip
  lint.ts                  deterministic rules + signals; --fix does rollup and cap trimming
  rollup.ts                History rollup (per-handoff -> ISO week -> month), REVERSED lines exempt
  sanitize.ts              strip HTML comments (except footer), zero-width and bidi controls
  changes.ts               section-level change summary between two versions of a file
  context.ts               SessionStart payload with the 1,500-token cap and truncation order
  catchup.ts               terminal output after pull (~15 lines)
  staleness.ts             push-range staleness check
  tamper.ts                author-vs-footer check over git log
  secrets.ts               common secret patterns for lint and headless prompt redaction
  state.ts                 state.json (terminal-seen sha, agent-seen sha, pending, sessions)
src/install/
  init.ts, uninstall.ts    orchestration, idempotent, prints exactly what changed
  agentsmd.ts claudemd.ts  marker block insert/replace/remove; @AGENTS.md import handling
  githooks.ts              git >= 2.54 config hooks; older git: shim / husky / lefthook / pre-commit
  mergedriver.ts           local merge driver for one person's parallel branches
  foreign.ts               positive detection of non-teamhandoff content in .teamhandoff/
  runtime.ts               copies the built CLI into <common-dir>/teamhandoff/runtime/ and
                           writes the stable launcher ~/.teamhandoff/hook.mjs
src/agents/
  types.ts                 AgentAdapter interface: detect(), writeConfig(), removeConfig(),
                           parseEvent(stdin), render(decision), headlessCommand()
  detect.ts                which agent sent this stdin (payload shape + env), not only --agent
  claude.ts codex.ts gemini.ts cursor.ts copilot.ts
  headless.ts              run an agent CLI with a bounded prompt, timeout, TEAMHANDOFF_NESTED=1
```

Why the launcher: hook commands in user-level configs (Codex, Gemini, Cursor, Copilot) are shared by every repo, and Codex ties trust to the exact command string. So every hook runs `node ~/.teamhandoff/hook.mjs <event> --agent <name>`, a tiny file that never changes. It walks up from cwd to find `.git` (file or folder, worktree-aware), loads `<common-dir>/teamhandoff/runtime/cli.js` if present, and otherwise exits silently with the agent's no-op output. Repos without teamhandoff are unaffected, and hooks never depend on the npx cache.

State (`<common-dir>/teamhandoff/state.json`):
```json
{ "version": 1, "terminalSeen": "<sha>", "agentSeen": "<sha>", "pending": ["alex"],
  "sessions": { "<session_id>": { "startHead": "<sha>", "startedAt": "...", "nudged": false } },
  "installed": { "createdAgentsMd": false, "createdClaudeMd": false, "claudeImportAdded": true, ... } }
```
Writes are atomic (temp file + rename). Sessions older than 7 days are pruned on write.

## Milestones

### M1: core format, lint, state, repo tooling
Tasks:
- package.json (`type: module`, `bin`, `engines.node >=22`, zero runtime deps), tsconfig strict, ESLint flat config, Prettier, Vitest with coverage, `tsc` build.
- CI: `.github/workflows/ci.yml` with ubuntu + Node 22 on push; full matrix (ubuntu/macos/windows x 22/24) on PRs to main and `workflow_dispatch`.
- This repo's AGENTS.md (conventions) and CLAUDE.md (`@AGENTS.md` on line 1, under 60 lines).
- core: git, paths, user, format, sanitize, rollup, lint (+ `--fix`), state, secrets, changes.
- CLI skeleton with `whoami`, `lint [--fix] [--json]`, `decide`, `--help` for each.
Acceptance:
- `parse(serialize(x))` and `serialize(parse(text))` round-trip byte-identical for the SPEC example and 20+ edge-case fixtures (CRLF, missing sections, unicode, empty message).
- `teamhandoff lint` exits 1 on each violation class (section order, caps 150/100/10/10/25, decision format, footer, message 1-5 lines) and prints `ROLLUP_NEEDED: history has N per-handoff lines (max 10)`.
- `lint --fix` rolls up deterministically; REVERSED lines survive; result passes lint.
- `decide "X" --why "Y"` appends `- YYYY-MM-DD | X | Y | <short HEAD sha>` and keeps the file lint-clean.
- User slug: `git config teamhandoff.user` > slugified `user.name` > email local part; invalid slugs rejected.
Tests: unit tests for every module above; coverage >= 85% lines on src/core enforced in vitest config.
Risks: markdown edge cases (headings inside the human message, code fences). Mitigation: parser only recognizes the four known `## ` headings at column 0 outside fences.

### M2: git hooks, installer, uninstaller, pull flow
Tasks:
- foreign.ts, agentsmd.ts, claudemd.ts, githooks.ts, mergedriver.ts, runtime.ts, init.ts, uninstall.ts.
- `catchup`, `status`, `check --staleness`, `context --since`, `doctor`.
- post-merge / post-rewrite handler: print teammates' messages, mark pending.
- pre-push handler (warn/off modes and skip env; `auto` mode lands in M4, here it falls back to `warn`).
Acceptance:
- `init` twice in a row: second run changes nothing (file hashes and git config identical).
- `uninstall` restores AGENTS.md and CLAUDE.md byte-identical to before `init`, in four cases: both absent, both present, CLAUDE.md with import already, CRLF files.
- Foreign `.teamhandoff/` content: `init` exits non-zero, names the file, touches nothing.
- Ignored handoff path (`git check-ignore`): `init` refuses with an explanation.
- git >= 2.54: hooks registered via `hook.teamhandoff-<event>.*`; `core.hooksPath` never set. Older git path tested by forcing the fallback.
- husky present: one guarded line appended to `.husky/pre-push`, user told it's committed. Existing `.git/hooks/pre-push` still runs.
- Two-identity temp-repo test: A writes handoff and pushes to a bare remote; B pulls (merge, ff `--rebase`, diverged `--rebase`) and sees A's message in stdout; conflicted merge prints nothing and `catchup` shows it later.
- Merge driver: same user's two branches both edit their file; local merge succeeds with History union.
- Idle hook run (nothing changed) < 200 ms, measured in a test.
Tests: integration tests in real temp repos with two `user.email`s and a bare remote.
Risks: Windows paths and line endings; hook shims need LF and `#!/bin/sh`. Mitigation: `.gitattributes` in our repo, tests on the full matrix via dispatch.

### M3: Claude Code adapter end to end
Tasks: `hook <event> --agent claude` for SessionStart, PreToolUse (git push), Stop; config writing to `.claude/settings.local.json` (excluded via `.git/info/exclude`) using shell form `node "<launcher>" <event> --agent claude` (spec change 20); agent detection from stdin; sanitized, wrapped injection with 1,500-token cap; stop nudge with `stop_hook_active` and once-per-session; plugin packaging (`.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `hooks/hooks.json`).
Acceptance:
- Contract tests: recorded stdin JSON for each event gives the exact expected stdout JSON and exit 0; malformed stdin gives the no-op output and exit 0.
- Stale push: deny with the 8.1 reason. Fresh push or non-push Bash command: no output.
- SessionStart on `resume`: no output. On `startup` with a pending teammate change: wrapped payload <= 6,000 chars, injection markers and bidi characters stripped.
- Stop: nudges once when code changed and handoff didn't; silent for docs-only or `.teamhandoff/`-only changes; silent when `stop_hook_active`.
- Real run: in a fresh two-person temp repo, `claude -p` as B with hooks installed answers "what should I work on next" using A's handoff (manual check, recorded in PLAN progress).
- Dogfood: teamhandoff installed in this repo; `.teamhandoff/claude.md` kept current from here on.
Risks: Claude Code hook schema drift. Mitigation: contract fixtures pinned to the doc version in research; `doctor` prints the installed `claude --version`.

### M4: headless pre-push write and fallback
Tasks: headless.ts with per-agent commands from research section 7; bounded prompt (current file, commit subjects, `--compact-summary` diffstat capped at 40 files, no lockfiles, no `.env*`, secrets redacted; optional transcript tail behind `teamhandoff.useTranscript`); `write [--agent]`; pre-push `auto` mode; what-only fallback; in-agent detection (spec change 10).
Acceptance:
- Stub agent CLIs (fake executables on PATH) cover: success, invalid output (lint fails, fallback used), timeout (killed at `teamhandoff.timeout`, fallback used), missing CLI (fallback).
- Prompt size test: worst-case fixture prompt <= 32,000 chars (~8k tokens).
- pre-push stale: writes and commits `handoff: update <user>`, prints `handoff added (commit abc1234). Push again.`, exits 1. Internal error: warning, exit 0.
- Inside an agent env: no headless call; prints the 8.1 reason, exits 1.
- `TEAMHANDOFF_SKIP=1` and `prePush=off` exit 0 immediately.
Risks: agent CLIs change flags. Mitigation: `doctor` runs `--version` checks; commands centralised in one adapter function each.

### M5: other adapters, skill, packaging
Tasks: Codex, Gemini, Cursor, Copilot adapters (event parsing, output rendering, config write/remove in user-level files, append-only for Codex); Gemini also injects the AGENTS.md block at SessionStart; `skills/teamhandoff/SKILL.md` (< 80 lines, name matches folder); Gemini extension (`gemini-extension.json` at root, `hooks/hooks.json`).
Acceptance:
- Contract tests per agent and event, including each agent's allow/no-op shape on internal error.
- Payload detection: Claude-format hook invoked by Cursor or Copilot payloads renders in the caller's format (or no-ops), never the wrong format.
- `init --agents codex` prints the "open /hooks and trust 3 teamhandoff hooks" instruction; re-running doesn't reorder entries.
- `DISABLE_TELEMETRY=1 npx skills add <local path> -a claude-code -y` installs the skill in a temp dir (manual check).
Risks: Cursor/Grok rename and unverified cells. Mitigation: ship Cursor as "push gate solid, session context best effort"; mark unverified features in docs.

### M6: tamper evidence and strict mode
Tasks: tamper.ts (`edited by <author> in <sha>` warnings for commits by an email that isn't the footer identity), shown in catchup, context and status; `verify`; `init --strict` writes `.github/workflows/teamhandoff-verify.yml` that checks GitHub's verified status for the login in the footer.
Acceptance: integration test where B edits A's file shows the warning in catchup, context and status; `verify` exits 1; workflow YAML passes `actionlint` (if installed) and a unit test of its embedded script against recorded API JSON.
Risks: footer identity spoofing. Docs say plainly: tamper-evident, not tamper-proof.

### M7: benchmark
Tasks: `bench/fixtures/*.ts` scripts that generate 3 two-person repos (hackathon web app, CLI tool, mobile + API) with decisions, a reversal and a "don't touch" constraint; 10 catch-up + 3 action questions each with keyword answer keys; runner over available agent CLIs, with and without `.teamhandoff/`, N >= 5 per condition; results JSON + markdown table.
Acceptance: `npm run bench -- --agent claude --runs 5` produces `bench/results/<date>-claude.json` and a table with mean/min/max, agent, model, version, N, tokens. At least one real run committed.
Risks: cost and run time. Mitigation: small model option, run in background, record exact model.

### M8: docs, README, llms.txt, compare, launch drafts
Tasks: README per SPEC 19; docs pages (how-it-works, faq, security, compare) each with a `.md` source; VitePress site built locally only; llms.txt and llms-full.txt; `docs/launch/` drafts and repo-metadata.md; social preview image; GO-PUBLIC.md (with full-history gitleaks run if available, quote review, dogfood review) and CHECKLIST.md.
Acceptance: every number in README traces to a file in bench/results; link checker passes on docs; no em dashes (test); docs site builds.

### M9: release pipeline (dry run only)
Tasks: release-please config and workflow; publish job gated on `release_created` with `id-token: write`, but `npm publish --dry-run` while private; `npm pack` contents test; OWNER placeholder replacement script.
Acceptance: `npm pack --dry-run` lists only dist, skills, hooks, plugin manifests, README, LICENSE; workflow runs on dispatch in dry-run mode; nothing is published.

## Cost-budget tests (SPEC 12)
- Pull path: test asserts no agent CLI is spawned during post-merge (spawn spy).
- SessionStart payload <= 6,000 chars for a 10-teammate worst case.
- AGENTS.md block < 15 content lines.
- Headless prompt <= 32,000 chars; output cap 800 tokens requested via prompt and enforced by lint caps.
- Idle hook < 200 ms (median of 5 runs, generous threshold on Windows CI).

## Later (not in v1)
- GitHub Action that posts teammates' messages on PRs (SPEC 21).
- Hackathon starter templates.
- `post-checkout` handling for `gh pr checkout` and `reset --hard`.
- Grok TUI adapter once its hook API is documented.
- Copilot cloud agent (needs committed `.github/hooks/`).
- Smarter merge of History on GitHub-side merges.

## Progress log
(updated at the end of each milestone)

- 2026-12-03, M1: core format, lint, rollup, sanitize, state, CLI skeleton. Review fixes in 274607e.
- 2026-12-03, M2: init/uninstall, git hooks, merge driver, runtime, pull flow, two-person integration tests. A fresh review found 8 reproduced bugs (pushes blocked when files were missing or the runtime crashed, merges dropping one side, hook tools' files clobbered, old notes re-reported after switching branches, context cut mid-tag); all fixed with regression tests in d794908.
- 2026-12-03, M3: Claude Code adapter, launcher, plugin files, `doctor` agent versions. Real runs with Claude Code 2.1.330 (`claude -p --model haiku`) in a two-person temp repo:
  - Session start: asked "what should I work on next", Claude answered with the teammate's "Next for you" item without using tools.
  - Push gate: `git push` with a stale handoff was denied with the 8.1 reason.
  - Stop nudge: fired once when code changed and the handoff didn't; stayed quiet when Claude had already updated the handoff itself.
  A fresh review found 7 reproduced bugs and 3 likely ones, all fixed with regression tests: init could stop halfway without a record (now checks agents first and always saves the record), the stop nudge counted files already dirty at session start (now snapshots them), concurrent hooks overwrote state.json (now a locked update), quoted text like `grep 'git push'` was treated as a push (now a quote-aware tokenizer), hooks created state in repos without teamhandoff, uninstall from a linked worktree missed the main checkout's hooks, and a committed settings.local.json was edited.
  Dogfooding found two bugs, both fixed: the push gate checked the session folder instead of the repo in `cd x && git push`, and `.teamhandoff/claude.md` is loaded by Claude Code as instructions on case-insensitive file systems (spec change 21).

- 2026-12-04, M4: headless pre-push write (`auto` mode) and `teamhandoff write [--agent claude|codex|gemini|none] [--no-commit] [--json]`. Bounded prompt (32,000 characters, tested worst case), what-only fallback, `handoff: update <user>` commit, then exit 3 so git stops and the user pushes again. Integration tests run real `git push` against stub agent CLIs that answer well, answer badly, hang past the timeout or fail, plus no agent at all; a cost test checks that the pull path never starts an agent. The headless Claude command was checked against Claude Code 2.1.330; Codex and Gemini commands are UNVERIFIED. Transcript tail deferred (spec change 22). A fresh review found 6 reproduced bugs, all fixed with regression tests: pushing a ref other than HEAD committed onto HEAD and blocked forever (now only HEAD pushes auto-write); a timed-out agent behind a wrapper kept running and could hold the push past the timeout (now the whole process tree is killed); the agent could drop decisions and rewrite History; agent answers with hidden text or secret-looking strings were accepted; the prompt fence could blow the size cap. Also fixed: a failed commit blocked the push, a lead-in line before the fenced answer wasted the call, empty `writeAgents` didn't mean none, commit counts stopped at 200. `git push --dry-run` still writes (documented limit). The full CI matrix had 2 Windows-only failures, fixed: a `~` inside a path such as `RUNNER~1` sent the push gate to the wrong repo, and PATHEXT case was lowered.
- 2026-12-04, M5: Codex, Gemini CLI, Cursor and Copilot adapters with contract tests per agent and event, the skill (`skills/teamhandoff/SKILL.md`), the Gemini extension at the repo root, and the Claude plugin moved to `plugins/claude/` (spec change 23). User-level hooks are tracked in `~/.teamhandoff/user-hooks.json` so uninstall only removes them with the last repo. None of the four CLIs is installed here, so their hooks are tested with documented payloads only and stay UNVERIFIED. A fresh review found 4 reproduced problems, all fixed with regression tests: every Cursor hook was a no-op (Cursor runs user hooks from ~/.cursor and the launcher only looked at its own folder; it now reads the payload's folder), parallel inits lost registry entries (now locked), the registry could keep a copy of API keys from a config file, and plain init failed on a Gemini settings file with comments (auto-detected agents are now skipped with a note). Also: no Cursor nudge after a cancelled run, created folders removed on uninstall, atomic writes through symlinks. Not done: the manual `npx skills add` check (it downloads and runs a third-party package; left for Irvin).
- 2026-12-04, M6: tamper evidence and strict mode (spec change 24). `edited by <name> <email> in <sha>` warnings from a chain of trust over each file's history, shown on pull, in catchup, session-start context and status, and to the file's owner; `teamhandoff verify [--json]`; `init --strict --github LOGIN` writes a GitHub Action plus its script (`templates/strict/`), tested end to end against real repos and a local stand-in for the GitHub API answering with recorded JSON (layout checked against a live response). actionlint isn't installed here, so that test is skipped. A fresh review found 4 bypasses and 3 false-positive or blocking bugs, all fixed with regression tests: merge commits hid edits, a file name in another letter case replaced a teammate's file unseen, a pull request could rewrite its own check (now `pull_request_target` with the base branch's script), the check trusted the author while GitHub verifies the committer, an owner whose file isn't named after them was flagged after an email change, force pushes failed the Action, and a required check with a paths filter blocked unrelated pull requests. Walks are cached so pulls stay cheap on long histories. Known limits are listed in spec change 24.
- 2026-12-04, M7: benchmark (`npm run bench`, spec change 25). Three fixture repos, 13 questions each, four conditions (with or without teamhandoff, detailed or terse commits), one headless Claude Code call per run in its own temp folder, keyword grading. A pilot run before review is not used. A fresh review found the conditions could see each other's repos and folder names, the user's settings, plugins and the outer session's variables leaked in, codex and gemini runs would edit the user's real config, failed runs counted as 0, results could be overwritten, and some keys were met by the questions themselves or by a likely guess; all fixed with tests (Claude only for now). Real result, Claude Code 2.1.330 with claude-opus-5-5, N = 15 per condition (`bench/results/2026-12-04-claude-2.md`): 100% in every condition except without teamhandoff and terse commits, 71.8%; with terse commits, teamhandoff runs used 28,204 input tokens per run against 44,709. The first full run found three keys rejecting right answers; fixed in 6e99b0c, explained in `bench/results/README.md`. Claude Code reported about USD 10.90 for both runs at API prices; they ran on a Claude plan login, so nothing extra was billed.
- 2026-12-04, M8: README per SPEC 19 (real terminal output from a two-person test repo, measured benchmark table, UNVERIFIED marks for the four untested adapters), docs pages (install, how it works, handoff file, agents, CLI, benchmark, security, compare, FAQ) with a local VitePress site (canonical URLs, sitemap, OpenGraph, JSON-LD, `.md` copy of each page), generated llms.txt and llms-full.txt, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, issue and PR templates, `docs/launch/` (repo metadata, Show HN, listings, blog draft, GO-PUBLIC.md, CHECKLIST.md), social preview image and plugin icon. Added `teamhandoff context` (SPEC 9, spec change 26). Tests: no em dashes in the repo, every relative link and heading anchor resolves, every benchmark number traces to `bench/results/`, llms files current. Full-history secret scan pre-run (pattern scan; gitleaks not installed): only made-up values in tests. CI paused for Actions minutes (until 2027-01-01): checks run locally on macOS.
- 2026-12-04, M9 (dry run only): release-please config bumping package.json, the Claude plugin manifest and the Gemini manifest; release workflow (manual dispatch while private, publish gated on a public repo, `id-token: write`); `npm pack` contents test; `npm run launch:owner -- <login>` replaces OWNER in tracked files, with tests. Not yet run on GitHub: the release workflow dispatch (Actions minutes).
