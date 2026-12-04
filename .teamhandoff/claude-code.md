M5 is in: Codex, Gemini CLI, Cursor and Copilot hooks, the skill, and the Gemini extension (3190edd).
None of those four CLIs is installed here, so their hooks are tested with documented payloads only (UNVERIFIED).
Heads up: the Claude plugin moved to plugins/claude/; the repo root is now the Gemini extension.

## Now
- All 5 agents have adapters; Claude hooks go in .claude/settings.local.json, the other 4 in user-level files
- ~/.teamhandoff/user-hooks.json tracks which repos use the shared user-level hooks; uninstall removes them with the last repo
- The launcher finds the repo from the payload's cwd (Cursor runs user hooks from ~/.cursor)
- pre-push `auto` writes the handoff only when HEAD is what's pushed; anything else warns
- All state.json writes go through updateState (locked read-modify-write); use it for any new field

## Next for you
- [ ] Review spec changes 19 to 23 in SPEC.md (23 covers the plugin move and the shared user-level hooks)
- [ ] Run the manual skill check: DISABLE_TELEMETRY=1 npx skills add ~/teamhandoff -a claude-code -y (in an empty temp folder)
- [ ] Try the Codex, Gemini, Cursor or Copilot hooks for real if you have one installed; they are UNVERIFIED
- [ ] Add a plugin icon (plugins/claude/.claude-plugin/icon.png)

## Decisions in force
- 2026-12-03 | Hook commands are shell form `node "<launcher>" <event> --agent <name>` | older Claude versions lack exec-form args (spec change 20) | d794908
- 2026-12-03 | Our JSON hook entries are recognized by command shape, not by folder name | TEAMHANDOFF_HOME can point anywhere | d794908
- 2026-12-03 | run.sh blocks git only on exit 3; merge driver falls back to git merge-file | a crash must never block a push or drop the other side | d794908
- 2026-12-03 | Agent-facing text says `npx teamhandoff ...` | most users have no teamhandoff on PATH (spec change 19) | d794908
- 2026-12-03 | Slugs claude, agents, gemini are reserved; dogfood file is claude-code.md | agents load CLAUDE.md-named files as instructions on case-insensitive disks (spec change 21) | d794908
- 2026-12-04 | Headless write tries only the first installed agent in teamhandoff.writeAgents, then the what-only fallback | one agent keeps the push wait under one timeout (spec change 22) | 1286045
- 2026-12-04 | The handoff commit uses --no-verify and commits only the handoff file | a formatter or commit-msg hook would break the second push (spec change 22) | 1286045
- 2026-12-04 | Transcript tail (teamhandoff.useTranscript) deferred past v1 | private data, agent-specific paths, commit-based prompt is enough so far (spec change 22) | 1286045
- 2026-12-04 | Push gate treats `~` as unknown only at the start of a cd target | Windows short paths like RUNNER~1 sent the gate to the wrong repo | 78a5b8f
- 2026-12-04 | Claude plugin lives in plugins/claude/; repo root is the Gemini extension | both load hooks/hooks.json from their root in different formats (spec change 23) | 3190edd
- 2026-12-04 | User-level hook files are shared per machine and tracked in ~/.teamhandoff/user-hooks.json | one repo's uninstall must not break another repo (spec change 23) | 3190edd
- 2026-12-04 | Cursor gates pushes only through beforeShellExecution; Claude-config preToolUse calls from Cursor always allow | that event's output schema is unverified and malformed output blocks | 3190edd

## History
- 2026-12-04 3190edd | M5 adapters for Codex, Gemini, Cursor, Copilot; skill; packaging
- 2026-12-04 1286045 | M4 headless write at pre-push, review and Windows fixes
- 2026-12-03 d794908 | M3 Claude adapter, plugin files, M2 review fixes
- 2026-12-03 d794908 | set up teamhandoff

<!-- teamhandoff v1 | author: IrvinSivya <122709176+IrvinSivya@users.noreply.github.com> | https://github.com/OWNER/teamhandoff -->
