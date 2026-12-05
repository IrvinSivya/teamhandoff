---
title: teamhandoff compared with other handoff tools
description: An honest, dated comparison of teamhandoff with other AI agent handoff and memory tools, and with plain CLAUDE.md, AGENTS.md or HANDOFF.md files.
---

# Compared with other tools

Checked 2026-12-03 by reading each project's README and docs. Nothing was installed or run. Projects change fast; if something here is out of date, please open an issue.

## The short version

Most handoff tools help **one person** move work between agents or sessions: the context window fills up, or you switch from Codex to Claude Code. A smaller group is built for **teammates**, and those need a server, a hosted service, a background process, or a manual step to send the notes.

teamhandoff's niche: one file per person, in git, written on push and shown on pull, across several agents, with no server, account or background process, and no AI tokens on pull. If you need something else, one of the tools below may fit better.

## Plain files you already have

**CLAUDE.md or AGENTS.md.** Good for project rules that everyone shares. They hold the whole team's rules, everyone edits them, and they go stale or get edited to fix one person's local problem. They don't say what a teammate did yesterday or what you should do next. teamhandoff adds a short block to AGENTS.md and leaves the rest alone.

**"Ask the agent to write HANDOFF.md."** Nothing to install, and it works. Problems show up with two or more people: one shared file causes merge conflicts and overwrites, nobody is reminded to update it before pushing, and nobody is shown the update after pulling. In our [benchmark](./benchmark.md), the gap was largest when commit messages were short.

## Team tools

| Tool                                                                        | How teammates get context                                                                                                                  | What it needs                                                                      | Where it is better than teamhandoff                                                                                                     |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [deja-vu](https://github.com/vshulcz/deja-vu)                               | You pick lines from your agent history into a committed `.deja/memory.jsonl` (merges with `merge=union`); clones load it as untrusted data | MCP server, hooks, CLI                                                             | Works from day one by indexing transcripts you already have; supports many more agents; a cleaner merge story for a shared decision log |
| [ai-memory](https://github.com/akitaonrails/ai-memory)                      | Typed handoffs claimed once, per-person attribution, audit log                                                                             | A memory server everyone points at                                                 | Real multi-user auth and audit, memory across machines, for teams willing to run a server                                               |
| [claude-mem](https://github.com/thedotmack/claude-mem)                      | Solo memory by default; TeamBrain adds a hosted shared workspace                                                                           | Local worker, an observer model, hosted service for teams; telemetry on by default | Captures context with zero effort: nobody writes or reviews anything                                                                    |
| [Cursor multiplayer Projects](https://cursor.com/blog/projects-multiplayer) | Decisions in one chat reach every agent in the Project (beta since 2026-11-10)                                                             | Cursor, a Cursor account                                                           | Built into the editor, live coordination; covers Cursor only                                                                            |
| [Ryujin-Labs/agents-handoff](https://github.com/Ryujin-Labs/agents-handoff) | A HANDOFF.md per change, for another team's agent, with a deterministic git brief                                                          | Skills, an MCP server or CLI; a person moves the file                              | Handing a change to a different repo or team (API consumers), with routes, migrations and env changes listed                            |
| [Branxa](https://github.com/achatt89/branxa)                                | `branxa handoff <assignee>`, and `share` commits `.branxa/`                                                                                | Manual CLI commands, MCP                                                           | Per-branch history of saved sessions                                                                                                    |
| [teammate-sync](https://github.com/Codebaton/teammate-sync)                 | Ask a teammate's running Claude Code questions                                                                                             | Both people online, a background process, GitHub sign-in                           | Live answers from the teammate's own session                                                                                            |

## One-person handoff tools

These help one person continue work in a new session or another agent. They are not built for teammates.

| Tool                                                                                  | What it does                                                                                             | Storage                                                    |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [TStansel/handoff](https://github.com/TStansel/handoff)                               | Reads local Codex, Claude Code or Cursor transcripts, writes a markdown packet and starts the next agent | `.agent-handoff/latest.md`, gitignore suggested            |
| [WeirdSky924/agent-handoff-skill](https://github.com/WeirdSky924/agent-handoff-skill) | A skill that sets up continuity docs with size-capping scripts                                           | `AGENT_HANDOFF.md` and `.agent-handoff/`, one shared state |
| [semiherdogan/handoff](https://github.com/semiherdogan/handoff)                       | Per-feature workspace (spec, design, state, decisions) that generates the next prompt                    | `.handoff/features/<name>/`                                |
| [daystar7777/agent-work-mem](https://github.com/daystar7777/agent-work-mem)           | A markdown protocol with a shared append-only log and handoff messages between agents                    | `AIMemory/` with one `work.log`                            |
| [Lutren/agent-handoff-protocol](https://github.com/Lutren/agent-handoff-protocol)     | Templates for AGENTS.md, CLAUDE.md, a skill and a HANDOFF.md                                             | Copied by hand                                             |
| [A2CR](https://github.com/a2cr/a2cr)                                                  | MCP server with checkpoints, notes and threads                                                           | Local SQLite, outside git                                  |
| [Handover](https://github.com/geekidharsh/handover)                                   | A handover doc tied to a commit, with a command that must pass, and a linter                             | `HANDOVER_<feature>_<date>.md`                             |

Handover's "a command that must pass" is a stronger check that work is done than teamhandoff's free-text "Now" section.

## What teamhandoff does not do

- It doesn't read your past transcripts or capture context in the background. Your agent writes the file when you push.
- It doesn't give live answers from a teammate's session.
- It supports five agents with hooks (four of them not yet tested with the real agent, see [Supported agents](./agents.md)) and any agent that reads AGENTS.md.
- It can't prevent tampering inside a shared repo; it makes it visible. See [Security](./security.md).
