README now opens with an animated SVG demo built from real output (npm run docs:demo; a test keeps it current).
Releases: on push to main, release-please opens the release PR; after merge, the publish job runs npm stage publish and Irvin approves on npmjs.com with 2FA (spec change 28).
867cb49 carries Release-As: 0.1.1 so the first automated release validates trusted publishing before 2026-12-07 04:53 UTC.
Needs Irvin: allow GitHub Actions to create pull requests (Settings > Actions > General), then merge the release PR and approve the staged version.

## Now
- Tamper check walks each handoff file's history as a chain of trust (src/core/tamper.ts) and caches it in .git/teamhandoff/tamper-cache.json
- Only lowercase slugs are handoff files; other names in .teamhandoff/ are reported as odd
- Strict mode: templates/strict/ holds the workflow and verify.mjs that init --strict copies into a repo
- All 5 agents have adapters; Claude hooks go in .claude/settings.local.json, the other 4 in user-level files
- All state.json writes go through updateState (locked read-modify-write); use it for any new field
- Benchmark lives in bench/ (not in the npm package); results in bench/results/, docs quote only those files
- Agent context and pull output show at most 5 warnings (capWarnings in src/core/catchup.ts)
- Docs pages are docs/*.md; benchmark numbers sit inside bench:start/bench:end markers and a test checks them, and the with-versus-without figures, against bench/results/
- After editing a docs page run npm run docs:llms (a test fails when llms.txt is stale); after changing scripts/demo.ts run npm run docs:demo

## Next for you
- [ ] Work through docs/launch/CHECKLIST.md (skill install check, plugin install check, demo GIF, read the docs)
- [ ] Allow GitHub Actions to create pull requests, merge the 0.1.1 release PR, approve the staged version on npmjs.com before 2026-12-07 04:53 UTC
- [ ] Settings > Security: private vulnerability reporting, secret scanning, push protection
- [ ] Review spec changes 19 to 28 in SPEC.md (27 tagline and benchmark wording; 28 demo and staged releases)
- [ ] Try the Codex, Gemini, Cursor or Copilot hooks for real if you have one installed; they are UNVERIFIED
- [ ] Go public only by following docs/launch/GO-PUBLIC.md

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
- 2026-12-04 | Benchmark runs Claude Code only, with --setting-sources local and --strict-mcp-config | Codex and Gemini hooks are user-level and a run would edit the real config (spec change 25) | 2e8eb2b
- 2026-12-04 | Answer keys changed only with the reason recorded and the old run kept | changing keys after seeing results must stay checkable | 6e99b0c
- 2026-12-04 | Timing tests live in *.timing.test.ts and run as a separate Vitest group after the rest | parallel test files slowed the idle hook past its budget on CI | 86023cc
- 2026-12-04 | The pull hook returns early when HEAD equals the last seen commit | M6 folder checks pushed the idle hook past 200 ms on CI (SPEC 12) | a4b14c2
- 2026-12-04 | Docs site uses VitePress 2.0.0-alpha.21, pinned | 1.6.4 brings a Vite with high-severity advisories (spec change 26) | 3b4ccd5
- 2026-12-04 | Release workflow is manual dispatch only and never publishes from a private repo | release PRs would run the full CI matrix (spec change 26) | 4c2b93f
- 2026-12-04 | Public docs quote the benchmark as with-versus-without changes per commit style, raw table only on the benchmark page | Irvin asked to lead with improvements, not 100% scores (spec change 27) | b1b6a45
- 2026-12-04 | npm releases are staged by the workflow and approved by Irvin on npmjs.com; the trusted publisher cannot publish directly | a compromised workflow cannot put a version live (npm recommends it, spec change 28) | 867cb49

## History
- 2026-12-04 867cb49 | README demo, staged npm releases on push, Release-As 0.1.1
- 2026-12-04 d3776ba | 0.1.0 on npm, end-to-end checks from npm, full CI on every push, dependabot on
- 2026-12-04 839f15a | repo public, version 0.1.0, release dry run green, CI matrix dispatched
- 2026-12-04 b1b6a45 | new one-liner, benchmark quoted as improvements, test checks the worked-out figures
- 2026-12-04 f63d212 | OWNER replaced with IrvinSivya, benchmark cost wording, pre-public safety re-check
- 2026-12-04 c8c4340 | M8 docs and launch files, M9 release dry run, context command, review fixes
- 2026-12-04 b2d0cfe | CI paused until 2027-01-01 (Actions minutes)
- 2026-12-04 d4c9b34 | idle pull hook down to 2 git calls
- 2026-12-04 a4b14c2 | idle pull hook skips folder checks when HEAD hasn't moved (M6 slowdown)
- 2026-12-04 86023cc | idle hook timing test runs alone after the others (CI fix)
- 2026-W49 | 8 handoffs: bench repos build on Windows (CI fix); M7 benchmark, review fixes, two real runs; format fix after M6 CI failure; M6 tamper evidence...

<!-- teamhandoff v1 | author: IrvinSivya <122709176+IrvinSivya@users.noreply.github.com> | https://github.com/IrvinSivya/teamhandoff -->
