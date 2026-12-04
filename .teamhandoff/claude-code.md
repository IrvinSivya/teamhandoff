M4 is in: a stale `git push` now writes the handoff with a headless agent (or a short automatic update) and asks for a second push.
A review found 6 bugs in it, all fixed (1286045). Also fixed two Windows-only failures from the full CI matrix (78a5b8f).
Next is M5: Codex, Gemini, Cursor and Copilot adapters.

## Now
- Claude Code hooks: init writes .claude/settings.local.json (git-excluded) calling ~/.teamhandoff/hook.mjs
- pre-push `auto` writes the handoff only when HEAD is what's pushed; anything else warns
- `teamhandoff write [--agent ...] [--no-commit]` does the same by hand
- Headless agent answers are checked hard: History kept, decisions only leave with REVERSED, no hidden text or secrets
- All state.json writes go through updateState (locked read-modify-write); use it for any new field

## Next for you
- [ ] Review spec changes 19 to 22 in SPEC.md (22 covers the headless write rules and the dry-run limit)
- [ ] Add a plugin icon (claude plugin validate --strict wants .claude-plugin/icon.png)
- [ ] Run the Codex and Gemini headless commands for real once installed; they are UNVERIFIED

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

## History
- 2026-12-04 1286045 | M4 headless write at pre-push, review and Windows fixes
- 2026-12-03 d794908 | M3 Claude adapter, plugin files, M2 review fixes
- 2026-12-03 d794908 | set up teamhandoff

<!-- teamhandoff v1 | author: IrvinSivya <122709176+IrvinSivya@users.noreply.github.com> | https://github.com/OWNER/teamhandoff -->
