# Competitor research: AI coding agent context handoff

Checked: 2026-12-03. Stars and licenses come from the GitHub API (`gh api repos/OWNER/NAME`). "Last commit" is the newest commit on the default branch, in UTC, so a few show 2026-12-04. Star counts move fast; re-check before quoting any of them publicly.

Method: read-only `gh repo view`, `gh api .../readme`, `gh search repos`, GitHub code search for `.handoff/`, `npm view`, and web search. Nothing was cloned, installed or run. Quotes are short and linked; everything else is paraphrase. Items marked **(unverified)** come from a single self-published source or could not be confirmed.

## 1. Summary

- The space is crowded: dozens of "handoff" repos appeared in 2026. Almost all of them solve **one person moving work between agents or sessions** (session ends, context fills up, switch from Codex to Claude Code).
- A smaller group targets **teammates**: Ryujin-Labs/agents-handoff (cross-team, manual file transfer), Branxa (`branxa handoff <assignee>`), deja-vu (shared decisions in git), ai-memory (self-hosted team server), claude-mem TeamBrain (hosted), teammate-sync (live daemon), context-teleport (git-backed store) and Cartooli/agent-kit (per-branch files).
- None of them combines: one file per author in git, automatic write on push, automatic display on pull, zero LLM tokens on pull, and no server. That combination is still open.
- Section 2 of SPEC.md says existing tools "target one person switching agents, not teammates". That is now only mostly true. deja-vu and ai-memory both have real team features and large user bases. The claim needs narrowing (see Positioning).

## 2. Main table

Solo = one person moving between agents or sessions. Team = built for other people to read.

| Tool | What it does | Solo / team | Storage | Trigger | License | Stars | Last commit | Weakness vs teamhandoff spec |
|---|---|---|---|---|---|---|---|---|
| [TStansel/handoff](https://github.com/TStansel/handoff) | Rust CLI. Reads local Codex, Claude Code or Cursor transcripts, writes a markdown packet, starts the next agent | Solo | `.agent-handoff/latest.md`, optional `raw/` and history; README suggests gitignoring it | Manual CLI (`handoff codex claude`); optional pointer block in CLAUDE.md/AGENTS.md | MIT | 20 | 2026-05-24 | One latest file, not per person; nothing on push or pull |
| [Ryujin-Labs/agents-handoff](https://github.com/Ryujin-Labs/agents-handoff) | Per-change HANDOFF.md for another team's agent, with a deterministic git brief plus agent prose | Team (cross-team, cross-repo) | `.handoff/<id>/HANDOFF.md`, `.handoff/inbox/<id>/HANDOFF.md`, `.handoff/exports/<id>.md`, root `handoff.config.json` | Skills, MCP server, CLI; human moves the file | MIT | 0 | 2026-10-12 | Manual transport; per change, not per person; MCP server. npm packages in its README badges return 404 (checked 2026-12-03) |
| [WeirdSky924/agent-handoff-skill](https://github.com/WeirdSky924/agent-handoff-skill) | Skill that bootstraps repo continuity docs, with size-capping scripts | Solo (successor agent) | `AGENT_HANDOFF.md` + `.agent-handoff/` (snapshot, decisions, work-log, risks, archive...); rules block in AGENTS.md and `.claude/CLAUDE.md` | Skill (Codex, Claude Code, DSH); optional Claude hook | MIT | 36 | 2026-08-27 | One shared state for everyone, so two people conflict; many files |
| [semiherdogan/handoff](https://github.com/semiherdogan/handoff) | Rust CLI: feature workspace (feature, spec, design, state, session, decisions) that generates the next prompt | Solo (mentions teammates) | `.handoff/config.toml`, `.handoff/current` symlink, `.handoff/features/<name>/*.md`, `.handoff/templates/` | Manual CLI, prompt copied to clipboard | MIT | 9 | 2026-06-07 | Per feature, not per person; `handoff ignore` hides `.handoff/` via `.git/info/exclude` |
| [daystar7777/agent-work-mem](https://github.com/daystar7777/agent-work-mem) | Markdown protocol installed by pasting a prompt; shared log plus handoff messages between agents | Multi-agent, multi-machine | `AIMemory/` with INDEX, PROJECT_OVERVIEW, PROTOCOL, `work.log`, `archive/`, `cold/`, `handoff_<topic>.<model>.md`, optional `sessions/` | Instructions in CLAUDE.md etc.; agent compliance; optional tmux | MIT | 16 | 2026-05-10 | One append-only `work.log` is the conflict pattern the spec avoids; no hooks; install fetches a remote prompt |
| [Lutren/agent-handoff-protocol](https://github.com/Lutren/agent-handoff-protocol) | Docs and templates: AGENTS.md, CLAUDE.md, a skill, `templates/HANDOFF.md` | Shared workspace | No fixed path | Copy files by hand | MIT | 2 | 2026-04-30 | No tooling, no automation; single publish |
| [A2CR](https://github.com/a2cr/a2cr) | MCP server: "WorkBaton" checkpoints, "WorkStash" notes, "WorkThreads" | Solo, agent to agent | Local SQLite; `A2CR.md` template. README says the hosted relay is being retired | MCP tools (save, resume) | Apache-2.0 | 2 | 2026-07-01 | State lives outside git, teammates don't get it on pull; MCP server is a spec non-goal |
| [Branxa](https://github.com/achatt89/branxa) ([docs](https://achatt89.github.io/branxa/cli/collaboration.html)) | Git-aware CLI: `save`, `resume`, `handoff <assignee>`, `share`; MCP resource | Team-capable | `.branxa/config.json`, `sessions/`, `branches/<branch>.json` (append-only JSON per branch); gitignored until `branxa share` | Manual CLI, MCP | MIT | 0 | 2026-02-26 | Per branch, not per author, so two people on one branch write the same file (my inference); manual; inactive since Feb |
| [tkgeeked/Agent-Handoff](https://github.com/tkgeeked/Agent-Handoff) | Skill plus Node script: single `handoff.md` board, log, backups, thin pointer files for many agents | Solo, agent switching | Root `handoff.md`, `docs/handoff-log.md`, `backup/` | Skill, or `node validate-handoff.mjs --init` | None stated | 1 | 2026-09-08 | One shared board; no license, so not reusable |
| [agent-ops](https://github.com/hongphuc5497/agent-ops) | Several agents in one checkout: task lock, file claims, handoff records, kanban | Multi-agent, same checkout | `.ai/state/{active-task.json,file-claims.json,handoffs.jsonl}`, `.ai/tasks/`, `.ai/DECISIONS.md` | CLI, MCP, pre-commit hook | MIT | 0 | 2026-07-07 | Built for agents sharing a folder, not people on separate clones |
| [Handover](https://github.com/geekidharsh/handover) ([Product Hunt](https://www.producthunt.com/products/handover-5)) | Handover doc tied to a commit, with a command that must pass; deterministic linter; trap benchmark | Solo, agent to agent | `HANDOVER_<feature>_<date>.md`, `.handover/policy.json`, `.handover/sessions/` | CLI | Apache-2.0 | 3 | 2026-09-08 | No teammate flow; but see its verification idea in Positioning |
| [CodePet](https://www.producthunt.com/p/codepet/codepet) | Desktop companion that builds "handoff packs" for another agent or teammate | Both | Local-first, details not stated | Desktop app, copy-paste | Not stated **(unverified)** | n/a | n/a | No repo found; closed or unknown |
| [REMvisual/claude-handoff](https://github.com/REMvisual/claude-handoff) | Claude Code skills `/handoff`, `/handoffplan`, plus a `/compact-handoff` mod | Solo | Skills in `~/.claude/skills/`; output location not checked **(unverified)** | Skill, PreCompact hook | MIT | 86 | 2026-11-11 | Single-session continuity only |
| [blader/baton](https://github.com/blader/baton) | Skill that writes one verified markdown "baton" for the next agent | Solo | `.baton/<date>-<slug>.md`, gitignored | Skill | MIT | 62 | 2026-06-14 | Explicitly never committed, so no teammate path |
| [yuzushi-dev/session-handoff](https://github.com/yuzushi-dev/session-handoff) | Handoff docs and session migration between Claude Code and Codex | Solo | Not checked | Skill / CLI | MIT | 67 | 2026-12-02 | Solo |
| [parcadei/Continuous-Claude-v3](https://github.com/parcadei/Continuous-Claude-v3) | Large Claude Code setup: 30 hooks, ledgers, auto-handoffs, agents, optional Postgres | Solo | `thoughts/ledgers/CONTINUITY_<topic>.md`, `thoughts/shared/handoffs/*.yaml` | Hooks, skills | MIT | 3,956 | 2026-01-26 | Replaces `~/.claude`; heavy; Claude-only |
| [AbdurRafay2004/handoff](https://github.com/AbdurRafay2004/handoff) | Claude Code plugin: committed project memory, task backlog, approval gates | Solo, with teammate fallback | `.handoff/` with STATUS, RULES, MAP, CHANGELOG, `context/`, `tasks/`, `handoffs/`, GATE, SENTINELS, VERSION | Plugin hooks and skills; fallback block in CLAUDE.md/AGENTS.md | MIT | 6 | 2026-11-16 | Shared STATUS.md for all; same `.handoff/` folder name |
| [seriousz158/project-continuity](https://github.com/seriousz158/project-continuity) | One state file (JSON plus generated markdown), revision checks, writer lease | Solo, cross-agent | `.relay/CURRENT.md` | Skill, Python CLI | MIT | 93 | 2026-11-07 | Single file with a lease; lease can't span separate clones (my inference) |
| [thedotmack/claude-mem](https://github.com/thedotmack/claude-mem) | Hooks capture tool calls, an observer model writes notes, relevant memory injected later | Solo; optional hosted TeamBrain | `~/.claude-mem`, SQLite, local worker; optional cloud sync | Hooks, worker, MCP search | Apache-2.0 | 121,640 | 2026-12-04 | Background LLM, worker process, telemetry on by default, team via hosted service |
| [akitaonrails/ai-memory](https://github.com/akitaonrails/ai-memory) | Memory server for 20+ agents; typed handoffs claimed once; git-backed markdown wiki | Solo and team | A server you run; markdown wiki plus derived index | Hooks, MCP, `ai-memory run` | MIT | 16,746 | 2026-12-04 | Team mode needs a shared server; not in the repo |
| [vshulcz/deja-vu](https://github.com/vshulcz/deja-vu) | Indexes existing agent transcripts locally; search, restore, blame; repo memory | Solo, plus team repo memory | `~/.cache/deja`; committed `.deja/memory.jsonl` with `merge=union` | MCP, hooks, CLI, TUI | MIT | 1,734 | 2026-12-04 | Team part is curated decision lines, not a per-person "what I did, what you do next" note |
| [Cline Memory Bank](https://docs.cline.bot/prompting/cline-memory-bank) | Prompt convention, not a tool | Shared project files | `memory-bank/` (projectbrief, productContext, activeContext, systemPatterns, techContext, progress) | Custom instructions or `.clinerules/` | Docs | n/a | n/a | Shared files, manual, no automation |
| [Codebaton/teammate-sync](https://github.com/Codebaton/teammate-sync) | Ask a teammate's running Claude Code questions via slash commands | Team | `~/.teammate-sync/` state; GitHub OAuth; background daemon | Slash commands, hooks, MCP | None stated | 2 | 2026-11-17 | Both people online; daemon and network; nothing in git |
| [context-teleport](https://github.com/Mauricio-xx/context-teleport) ([docs](https://mauricio-xx.github.io/context-teleport/guides/team-setup/)) | Git-backed project knowledge store; section-level markdown merge | Team | `.context-teleport/` (manifest, knowledge, ADRs, conventions, session logs) | MCP, CLI, push on session end | NOASSERTION | 0 | 2026-03-04 | MCP server; shared files need merge logic |

Also in the "one person, many sessions" group, not detailed: [pborenstein/handoff](https://github.com/pborenstein/handoff), [romanticamaj/flywheel](https://github.com/romanticamaj/flywheel), [gviiisen/repo-context-ledger](https://github.com/gviiisen/repo-context-ledger), [MaximaLabs/dev-mcp-suite](https://github.com/MaximaLabs/dev-mcp-suite), [moshi-labs/handoff](https://github.com/moshi-labs/handoff), [sahilraut22/Handoff](https://github.com/sahilraut22/Handoff) (npm `handoff-cli`, has its own `handoff decide`), [dazuiba/handoff](https://github.com/dazuiba/handoff) (delegates to DeepSeek, 101 stars). The baseline alternatives remain plain CLAUDE.md / AGENTS.md and "ask the agent to write HANDOFF.md".

Research that helps section 20: [Handoff Debt (KC et al., arXiv 2606.02875)](https://arxiv.org/abs/2606.02875) found that predecessor notes mostly cut rediscovery steps and prompt tokens; gains in solve rate were smaller and varied by model. That is a useful, honest framing for our benchmark.

## 3. The most relevant tools

**vshulcz/deja-vu (closest on decisions).** It already shares project decisions and dead ends through git: you promote lines from your local agent history into `.deja/memory.jsonl`, which is sorted, redacted and set to `merge=union` so parallel branches merge cleanly. Cloned repos load those entries as untrusted data. That overlaps with our "Decisions in force" and our injection framing. Differences: entries are hand-picked with `deja repo add`, there is no per-person status or "next for you" message, and nothing runs on push or pull. Its big install base (1.7k stars, 50+ agents) makes it the tool reviewers will compare us to first.

**akitaonrails/ai-memory (biggest team feature).** It has typed handoffs that are claimed once, per-person attribution, an audit log and team sharing, and its README says "[Knowledge is shared per project; personal handoffs stay personal.](https://github.com/akitaonrails/ai-memory)" The catch for small teams: everyone points at one server you run. Our pitch against it is "no server, it's just git", which matters for hackathons and student teams.

**thedotmack/claude-mem (largest audience).** 121k stars. Solo memory by default, built on hooks, a local worker and an observer model, with telemetry on by default. TeamBrain adds a hosted shared workspace; it appears tied to paid seats **(unverified pricing)**. It is the opposite design to ours (background LLM, hosted team layer), which makes the contrast easy to explain.

**Ryujin-Labs/agents-handoff (closest on "teammate's agent reads it").** Its framing matches ours well: "[Nothing tells the next developer what that change means for them.](https://github.com/Ryujin-Labs/agents-handoff)" It is well designed (deterministic git brief, credential scan, receiver treats the doc as data). But it is per change and cross-repo, and the human exports and sends the file. It also uses `.handoff/`. At 0 stars and with its advertised npm packages not on npm, it is early.

**Branxa (closest CLI shape).** It has `handoff <assignee>`, an MCP resource, and a `share` command that commits `.branxa/` so teammates get context on `git pull`. Storage is one JSON history per branch rather than per author, and every step is manual. No commits since 2026-02-26.

**Cartooli/agent-kit (closest file design, tiny).** A personal kit, not a product (0 stars, no license). Each branch keeps `.handoff/<branch>.md` capped at 60 lines with DONE / OPEN / NEXT / DECIDED / DON'T sections, "[so parallel PRs never conflict on it](https://github.com/Cartooli/agent-kit)". This is the same zero-conflict idea as ours, keyed by branch instead of author, and the same flat `.handoff/<name>.md` layout, which makes it the hardest case for foreign-content detection.

**AbdurRafay2004/handoff (same folder, committed).** A Claude Code plugin that commits `.handoff/` and writes a fallback block into CLAUDE.md/AGENTS.md so "[Clones without the plugin still work.](https://github.com/AbdurRafay2004/handoff)" Good hook work (task-file correction, STATUS size cap), but one shared STATUS.md for everyone.

**daystar7777/agent-work-mem (named in the spec).** Broad agent support through plain instructions and a shared `AIMemory/work.log`. It shows the risk we designed around: one shared log file. Its own docs switch to per-session log files for cloud-synced folders to avoid conflicts, which supports our one-file-per-author choice.

## 4. Name check (SPEC section 18)

| Check | Result (2026-12-03) |
|---|---|
| `npm view teamhandoff` | 404, free. `team-handoff`, `teamhandoff-cli`, `@teamhandoff/cli` also free |
| `gh search repos teamhandoff` | Only IrvinSivya/teamhandoff (private, ignored). No public repo |
| GitHub user or org `teamhandoff` | Free (404) |
| GitHub code search `teamhandoff` | Only unrelated identifiers (e.g. a `TeamHandoff.tsx` component, a Unity script) |
| PyPI, crates.io | Free (404) |
| Domain | `teamhandoff.com` is registered (2021) and serves a Squarespace page titled "Handoff"; content unknown **(unverified, likely unrelated)**. `.dev` and `.io` did not resolve |
| Clash with a handoff tool | No tool is called teamhandoff. But "handoff" itself is very crowded: npm `handoff` (unrelated PubSub), `handoff-cli` (sahilraut22), `agent-handoff`, `handoff-check`, `handoff-mcp-server`, plus Convertiv's design-system product named Handoff |

Verdict: the name is free everywhere that matters. The compound "team" + "handoff" is distinct enough, and it describes the one thing that sets us apart. Keep it. Fallbacks if Irvin wants something less crowded (all checked 2026-12-03):

| Alternative | npm | GitHub repos | GitHub user/org |
|---|---|---|---|
| `crewhandoff` | free | none | free |
| `teamcatchup` | free | none | taken (`TeamCatchUp`) |
| `matenotes` | free | one 0-star repo | free |

Rejected: `pullbrief` (several GitHub Actions for PR summaries use it), `teambrief` and `teamnote` (GitHub user taken, ICPC "teamnote" repos).

## 5. Tools that use a `.handoff/` directory

Found with GitHub code search for `".handoff/"` (about 9,300 hits) plus README reads. Many hits are people's own hand-made `.handoff/` folders (files like `README.md`, `HANDOFF.md`, `NEXT.md`, `DECISIONS.md`, `PROMPTS.md`, `SESSION_LOG.md`). So `.handoff/` is a common convention, not just a few tools.

| Tool | What it puts in `.handoff/` | Detection signature |
|---|---|---|
| semiherdogan/handoff | `config.toml`, `current` (symlink), `features/<name>/{FEATURE,SPEC,DESIGN,STATE,SESSION,DECISIONS}.md`, `templates/` | `config.toml` with a `language =` key; `current` symlink; `features/` dir. May be hidden by `.git/info/exclude` |
| Ryujin-Labs/agents-handoff | `<id>/HANDOFF.md`, `inbox/<id>/HANDOFF.md`, `exports/<id>.md` | YAML front matter starting `handoff_version: 1`; dirs named `YYYY-MM-DD-slug`; root `handoff.config.json` |
| AbdurRafay2004/handoff | `STATUS.md`, `RULES.md`, `MAP.md`, `CHANGELOG.md`, `VERSION`, `GATE`, `SENTINELS`, `context/`, `tasks/{inbox,now,done}/`, `handoffs/` | `VERSION` file; `tasks/` dir; uppercase file names |
| Cartooli/agent-kit | `<branch>.md`, `TEMPLATE.md` | First line starts `<!-- agent-kit handoff v1.`; heading `# Handoff: <branch>`; sections `## DONE`, `## OPEN`, `## NEXT` |
| zohartito/handoff | `HANDOFF.md`, `task.md`, `progress.md`, `decisions.md`, `corrections.md`, `open-loops.md`, `identity.md`, `codebase-map.md`, `references.md`, `transcript.md`, `.capture-state.json`, `obsidian-ids.json` | Comment containing "part of a .handoff/ artifact" near the top of each file |
| PizzaMarinara/better-handoff | `HANDOFF.md`, `todos.md`, `memory.md`, `log/` | `log/` dir plus `todos.md` |
| sahilraut22/Handoff (npm `handoff-cli`) | `session.json`, `workspace.json`, `queries.log`, `config.json`, `decisions/<id>.yaml`, `snapshots/`; root `HANDOFF.md` | JSON/YAML files, `snapshots/` dir |
| moshi-labs/handoff | `<timestamp>-digest.md` | File names ending `-digest.md`; README says gitignore it |
| nedasadamavicius/handoff | `WORKSPACE.md`, `LAST.md`, `NEXT.md` | Those three names |
| jh3779/agent-handoff-bridge | `current.md`, `state.json`, `runs/<timestamp>/` | `runs/` dir, `state.json` |
| dazuiba/handoff | `config.yaml`, `tui_state.json` | Those names |
| Convertiv/handoff-app (design-system tool) | `.cache/`, `cli-auth.json`; whole folder gitignored | `.cache/` dir, `cli-auth.json` |

Note: TStansel/handoff and WeirdSky924 both use `.agent-handoff/`, not `.handoff/`, so they don't collide with us.

Recommended installer rule (positive detection, because a block list will never be complete):
1. Our file is `.handoff/<slug>.md` whose last non-empty line matches `^<!-- teamhandoff v\d+ \| author: .+ -->$`.
2. `.handoff/` is "ours or empty" only if every entry is such a file (allow `.gitkeep`). Any subdirectory, symlink, non-`.md` file, or `.md` without our footer counts as foreign: refuse and name the likely tool from the table above.
3. Run `git check-ignore -q .handoff/<slug>.md`. If it is ignored (`.gitignore`, `.git/info/exclude`, global excludes), stop and explain. Convertiv, semiherdogan (`handoff ignore`), Ryujin (`gitignore: true`), moshi-labs and baton-style tools all hide this folder, and a hidden handoff file would quietly never reach teammates.
4. Refuse slugs that equal a known foreign name, compared case-insensitively (macOS and Windows file systems ignore case): `readme`, `handoff`, `template`, `status`, `rules`, `map`, `changelog`, `current`, `next`, `last`, `workspace`, `todos`, `memory`, `decisions`, `progress`, `task`.

## 6. Things that challenge the spec

- **Section 2 wording.** "Existing handoff tools target one person switching agents, not teammates" is outdated. Say instead: existing team options need a server (ai-memory), a hosted service (claude-mem TeamBrain), a live daemon (teammate-sync), or manual steps (Ryujin, Branxa, deja-vu `repo add`).
- **Folder name.** `.handoff/` is used by at least 12 tools and many hand-made folders, and several tools gitignore it. A tool-specific folder such as `.teamhandoff/` would remove most of section 11 step 2 and the ignore problem. Cost: a slightly less friendly path in the AGENTS.md block. Worth a decision before Phase 1.
- **AGENTS.md markers.** `<!-- handoff:start -->` is generic. I found no exact copy (GitHub code search ignores punctuation, so this is not proof), but WeirdSky924 uses `AGENT_HANDOFF_PROTOCOL:START` and other tools write their own blocks. `<!-- teamhandoff:start -->` costs nothing and can't clash.
- **Benchmark claims.** Handover already publishes a "trap-based" handoff benchmark and deja-vu publishes benchmarks against claude-mem and others. Ours must be clearly different (teammate catch-up questions) and cite Handoff Debt for context.
- **`decide` command.** sahilraut22's `handoff-cli` already has `handoff decide`. No conflict with `teamhandoff decide`, just less novel.

## 7. Unverified or open items

These need a second look before anything here goes into `docs/compare.md` or the README:
- **CodePet**: no repo or license found; details come only from its Product Hunt page.
- **claude-mem TeamBrain**: pricing and whether it needs a paid seat are inferred from README wording.
- **Branxa**: the npm package name `@thelogicatelier/branxa` comes from a package-stats site, not checked with `npm view`. Its "watch and hook" page was not read.
- **Branxa and project-continuity conflict behavior**: my reading of the storage design, not tested.
- **Ryujin-Labs/agents-handoff**: the README shows npm badges for `ryujin-handoff` and `ryujin-handoff-mcp`, but both returned 404 on 2026-12-03. Maybe not published yet.
- **moshi-labs/handoff**: its README says `npm install -g handoff-cli`, but that npm name belongs to sahilraut22's package. One of the two READMEs is out of date.
- **A2CR**: a web search summary called it hosted; its current README says local SQLite only and the hosted relay is being retired. The README is the newer source.
- **REMvisual/claude-handoff, yuzushi-dev/session-handoff**: output file locations not checked.
- **teamhandoff.com**: registered since 2021, content not readable without JavaScript.
- **`.handoff/` count**: code search hit totals are rough and include many duplicates.
- **Hook matrix (SPEC 8.6)**: not part of this task; still needs checking against official agent docs.

## 8. Positioning

What teamhandoff does that none of the tools above do, together:
- One file per author (`.handoff/<name>.md`), so teammates never edit the same file. Cartooli does this per branch; nobody does it per person.
- Writes happen on push (agent hook, or git pre-push with a headless agent), with no separate "save handoff" step.
- On pull, the terminal shows the teammate's note with zero LLM tokens, and the next agent session gets only the diff since you last looked.
- No server, account, daemon, database or MCP server; git is the only transport.
- Decisions are recorded when they are made, with a reversal history, and stale ones are retired by a deterministic lint.
- Tamper warnings computed from git history at read time.

Where a competitor is genuinely better:
- **deja-vu**: works on day zero by indexing transcripts you already have, supports far more agents, and its `merge=union` JSONL is a cleaner merge story for a shared decision log than any markdown section.
- **ai-memory**: real multi-user auth, attribution, audit log and cross-machine memory for teams willing to run a server.
- **Ryujin-Labs/agents-handoff**: better for handing a change to a different repo or team (API consumers), with a deterministic brief of routes, migrations and env changes.
- **Handover**: commit-anchored handoffs with a must-pass command are a stronger "is this actually done" check than our free-text "Now" section.
- **claude-mem**: zero-effort capture; the user never writes or reviews anything.
- **Plain HANDOFF.md / CLAUDE.md**: nothing to install. Our answer has to be the benchmark, not opinion.
