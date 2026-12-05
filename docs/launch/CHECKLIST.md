# Checklist

Status of the build brief's "done means" list, and what is left for Irvin. Updated 2026-12-04.

## Done means

- [x] **M1 to M9 meet their acceptance criteria.** See the progress log in `PLAN.md`.
- [x] **CI green, full OS matrix passed by manual dispatch.** Dispatch run 47475905557 on commit f7890cd passed ubuntu, macOS and Windows on Node 22 and 24 (after the repo went public, so Actions minutes are free).
- [x] **Release workflow dry run passed on GitHub** (run 47475907564, commit f7890cd), including `npm publish --dry-run`.
- [x] **Published to npm:** `teamhandoff@0.1.0`, published by Irvin by hand. The registry checksum matches the local `npm pack` (e0d7ed3a).
- [x] **`init` works from npm in a fresh two-person repo with no agent** (2026-12-04): `npx teamhandoff@0.1.0 init --agents none` in two clones, with a clean environment, a fresh HOME and an empty npm cache. The teammate's message showed on `git pull`; a stale terminal push wrote a short automatic update, then the second push went through.
- [x] **`init` works from npm in a fresh two-person repo with Claude Code** (2026-12-04, claude-haiku-5-5): after `init --agents claude` and a pull, a headless session with no tools answered "what should you do next, and which file must you not change, and why" correctly from the session-start summary alone. `.claude/settings.local.json` stayed out of git, and uninstall removed it.
- [x] **Uninstall leaves AGENTS.md and CLAUDE.md byte-identical.** Integration tests check it, and the npm run above matched byte for byte on files with Windows line endings and no final newline.
- [x] **Benchmark run with real results.** `bench/results/2026-12-04-claude-2.*`, quoted in the README and docs with date, agent, model and N.
- [x] **GO-PUBLIC.md and CHECKLIST.md ready.**

## Only Irvin can do these

- [x] **Security settings**: private vulnerability reporting, secret scanning, Dependabot alerts, code scanning (done by Irvin 2026-12-04).
- [x] **Trusted publishing** on npmjs.com: GitHub Actions, `IrvinSivya/teamhandoff`, `release.yml`, staging only (no direct `npm publish`). It must complete one publish before 2026-12-07 04:53 UTC to be validated.
- [ ] **Allow GitHub Actions to create pull requests** (Settings > Actions > General > Workflow permissions), so release-please can open release pull requests.
- [ ] **Release 0.1.1 and approve it**: merge the release pull request, then approve the staged version on npmjs.com (Account > Staged Packages). This validates trusted publishing.
- [x] **Repo metadata**: description, topics and homepage (npm page until the docs site is online) set by the build agent; social preview uploaded by Irvin.
- [ ] **Skill install check.** In an empty temp folder: `DISABLE_TELEMETRY=1 npx skills add IrvinSivya/teamhandoff -a claude-code -y`, then check that `.claude/skills/teamhandoff/SKILL.md` exists.
- [ ] **Try the UNVERIFIED adapters** if you have Codex, Gemini CLI, Cursor or Copilot. Mark each one tested in `README.md` and `docs/agents.md` only after a real run.
- [ ] **Claude Code plugin install check**: `/plugin marketplace add IrvinSivya/teamhandoff`, then `/plugin install teamhandoff@teamhandoff`, then start a session in a repo with teamhandoff.
- [x] **Demo** at the top of the README: animated SVG from real output (spec change 28). A screen recording of a real Claude Code session could replace it later.
- [ ] **Read the docs once** for anything wrong or unclear: `npm run docs:build && npm run docs:preview`.
- [ ] **Review spec changes 19 to 28** in `SPEC.md`.
- [ ] **Launch posts** from the drafts in this folder (SPEC section 21).
