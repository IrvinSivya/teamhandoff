M3 (Claude Code adapter) is done and checked against real Claude Code 2.1.330.
Session start, the push gate and the stop nudge all work end to end. M2 review fixes are in d794908.
Next is M4: headless handoff writing at pre-push for people who push from a terminal.

## Now
- Claude Code hooks: init writes .claude/settings.local.json (git-excluded) calling ~/.teamhandoff/hook.mjs
- Plugin files in .claude-plugin/ and hooks/hooks.json, kept in step with init by a test
- The push gate follows `cd dir &&` and `git -C dir` to check the repo actually being pushed
- All state.json writes go through updateState (locked read-modify-write); use it for any new field

## Next for you
- [ ] Review spec changes 19 to 21 in SPEC.md (npx wording, shell-form hooks, reserved instruction-file names)
- [ ] Add a plugin icon (claude plugin validate --strict wants .claude-plugin/icon.png)

## Decisions in force
- 2026-12-03 | Hook commands are shell form `node "<launcher>" <event> --agent <name>` | older Claude versions lack exec-form args (spec change 20) | d794908
- 2026-12-03 | Our JSON hook entries are recognized by command shape, not by folder name | TEAMHANDOFF_HOME can point anywhere | d794908
- 2026-12-03 | run.sh blocks git only on exit 3; merge driver falls back to git merge-file | a crash must never block a push or drop the other side | d794908
- 2026-12-03 | Agent-facing text says `npx teamhandoff ...` | most users have no teamhandoff on PATH (spec change 19) | d794908
- 2026-12-03 | Slugs claude, agents, gemini are reserved; dogfood file is claude-code.md | agents load CLAUDE.md-named files as instructions on case-insensitive disks (spec change 21) | d794908

## History
- 2026-12-03 d794908 | M3 Claude adapter, plugin files, M2 review fixes
- 2026-12-03 d794908 | set up teamhandoff

<!-- teamhandoff v1 | author: IrvinSivya <122709176+IrvinSivya@users.noreply.github.com> | https://github.com/OWNER/teamhandoff -->
