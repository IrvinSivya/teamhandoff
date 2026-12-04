M6 is in: tamper warnings, `teamhandoff verify`, and `init --strict` with a GitHub Action (aa446e2, 9128a2d).
A fresh review found ways around the checks (merges, file name case, PRs editing the check, author vs committer); all fixed with tests.
Spec change 24 lists the limits strict mode still has. First CI run failed on formatting only (fixed in c797a8a).
Next is M7, the benchmark.

## Now
- Tamper check walks each handoff file's history as a chain of trust (src/core/tamper.ts) and caches it in .git/teamhandoff/tamper-cache.json
- Only lowercase slugs are handoff files; other names in .teamhandoff/ are reported as odd
- Strict mode: templates/strict/ holds the workflow and verify.mjs that init --strict copies into a repo
- All 5 agents have adapters; Claude hooks go in .claude/settings.local.json, the other 4 in user-level files
- All state.json writes go through updateState (locked read-modify-write); use it for any new field

## Next for you
- [ ] Review spec changes 19 to 24 in SPEC.md (24 covers tamper rules and strict mode limits)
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
- 2026-12-04 | Tamper check: chain of trust over the file's history, merges count only when they change the file beyond combining both sides | footer-email matching let anyone take over a file by rewriting its footer (spec change 24) | aa446e2
- 2026-12-04 | Strict Action runs on push and pull_request_target, script from the base branch, committer must be the owner | a PR could rewrite its own check, and GitHub verifies the committer (spec change 24) | 9128a2d
- 2026-12-04 | Handoff files are lowercase slugs only; other names in .teamhandoff/ are reported | Alex-Kim.md overwrites alex-kim.md on macOS and Windows | aa446e2

## History
- 2026-12-04 c797a8a | format fix after M6 CI failure
- 2026-12-04 9128a2d | M6 tamper evidence, verify, init --strict, review fixes
- 2026-12-04 3190edd | M5 adapters for Codex, Gemini, Cursor, Copilot; skill; packaging
- 2026-12-04 1286045 | M4 headless write at pre-push, review and Windows fixes
- 2026-12-03 d794908 | M3 Claude adapter, plugin files, M2 review fixes
- 2026-12-03 d794908 | set up teamhandoff

<!-- teamhandoff v1 | author: IrvinSivya <122709176+IrvinSivya@users.noreply.github.com> | https://github.com/OWNER/teamhandoff -->
