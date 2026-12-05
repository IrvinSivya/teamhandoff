# Checklist

Status of the build brief's "done means" list, and what is left for Irvin. Updated 2026-12-04.

## Done means

- [x] **M1 to M9 meet their acceptance criteria.** See the progress log in `PLAN.md`. M9's release workflow has not run on GitHub yet (next section).
- [x] **CI green, full OS matrix passed by manual dispatch.** Dispatch run 47297263781 on commit b2d0cfe passed ubuntu, macOS and Windows on Node 22 and 24. Later commits (M8, M9, docs) were checked locally on macOS only. See "CI pause" below.
- [x] **`init` works in a fresh two-person repo with no agent** (2026-12-04, local build): `init --agents none` in two clones, a handoff pushed by one person showed on the other's `git pull`; a stale terminal push wrote a short automatic update, then the second push went through.
- [x] **`init` works in a fresh two-person repo with Claude Code** (2026-12-04, Claude Code 2.1.330): after `init --agents claude` and a pull, a headless session with no tools answered "what should you do next, and which file must you not change, and why" correctly from the session-start summary alone.
- [x] **Uninstall leaves AGENTS.md and CLAUDE.md byte-identical.** Integration tests check it, and a manual run on files with Windows line endings and no final newline matched byte for byte.
- [x] **Benchmark run with real results.** `bench/results/2026-12-04-claude-2.*`, quoted in the README and docs with date, agent, model and N.
- [x] **Repo still private.**
- [x] **GO-PUBLIC.md and CHECKLIST.md ready.**

## CI pause (Actions minutes)

On 2026-12-04, 1,802 of the 2,000 free Actions minutes for the month were used. More would be billed, so CI is paused until the minutes reset on 2027-01-01: commits carry `[skip ci]` and nothing is dispatched. Before going public:

- [ ] After 2027-01-01 (or after the repo is public, when Actions minutes are free), run CI by manual dispatch and check that all 6 jobs pass. The commits since b2d0cfe have not run on Linux or Windows.
- [ ] Dispatch the Release workflow with `dry_run` on and check that it passes (M9 acceptance: "workflow runs on dispatch in dry-run mode"). Locally, `npm pack --dry-run` and the release config tests pass.
- [ ] Optional: set a $0 Actions budget (**Settings > Billing and licensing > Budgets and alerts**) so GitHub blocks Actions instead of billing.

## Only Irvin can do these

- [ ] **Skill install check.** In an empty temp folder: `DISABLE_TELEMETRY=1 npx skills add ~/teamhandoff -a claude-code -y`, then check that `.claude/skills/teamhandoff/SKILL.md` exists. The agent didn't run it, because it downloads and runs a third-party package.
- [ ] **Try the UNVERIFIED adapters** if you have Codex, Gemini CLI, Cursor or Copilot. Only Claude Code was available on the build machine. Mark each one tested in `README.md` and `docs/agents.md` only after a real run.
- [ ] **Claude Code plugin install check**: `/plugin marketplace add ~/teamhandoff`, then `/plugin install teamhandoff@teamhandoff`, then start a session in a repo with teamhandoff.
- [ ] **Demo GIF or recording** for the README (SPEC 19 item 3): push, pull, terminal message, agent already knows. The README shows real terminal output for now.
- [ ] **Read the docs once** for anything wrong or unclear: `npm run docs:build && npm run docs:preview`.
- [ ] **Review spec changes 19 to 26** in `SPEC.md` (26 covers the docs site, the `context` command and the release workflow).
- [ ] **Go public** when ready: follow [GO-PUBLIC.md](GO-PUBLIC.md) step by step.
