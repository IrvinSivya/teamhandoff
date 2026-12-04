# Research: problems teams hit when each person uses their own AI coding agent

Date: 2026-12-03. Phase 0 research for SPEC.md. Every link below was opened on this date.
Quotes are under 15 words and linked. Everything else is paraphrase.

## 1. Summary

- The most common complaint is plain: a teammate's agent starts from zero. Knowledge from one
  person's sessions (decisions, dead ends, what is half done) does not reach the next person's
  agent. Requests for this exist on all three CLI trackers (Claude Code, Codex) and the Cursor forum.
- The most concrete, painful failure is merge conflicts on one shared notes file. At least four
  unrelated repos had agents prepend to `HANDOFF.md`, `STATE.md` or `NOTES.md` and hit conflicts on
  almost every merge. All four moved to one file per task, branch or issue. None moved to one file
  per person.
- Agents re-doing reverted or deliberate choices shows up repeatedly, usually because the reason
  lived somewhere the agent never reads (a PR comment, Slack, a teammate's head).
- Instruction files (CLAUDE.md, AGENTS.md, Cursor rules, GEMINI.md) drift, get edited by one
  person or one tool for local reasons, and in one Claude Code bug get silently dropped.
- Two findings challenge the spec: (a) Cursor shipped multiplayer Projects on 2026-11-10, so
  "existing tools only target one person" is no longer true; (b) most real notes-file conflicts
  came from parallel branches, which a per-person file does not prevent.
- Reddit could not be checked: our fetcher is blocked from reddit.com. See section 6.

## 2. Complaints

Themes: CTX = lost context between teammates' sessions; NOTES = conflicts or overwrites on shared
notes files; UNDO = agent undoes or re-does a deliberate choice; RULES = instruction files stale,
fought over or dropped; STALE = old info treated as current; LIVE = no live view of who is editing what.

| # | Theme | Paraphrase | Short quote | Link | Date |
|---|---|---|---|---|---|
| 1 | CTX | Claude Code memory is per user; handoffs and decisions must be relayed by hand. 17+ comments, still open. | "Claude Code's memory system is individual-only." | [claude-code#38536](https://github.com/anthropics/claude-code/issues/38536) | 2026-03-25 |
| 2 | STALE | Comment on #1: a receiving agent can inherit an old investigation and trust it. | "as if it were still current truth" | [claude-code#38536](https://github.com/anthropics/claude-code/issues/38536) (carltonawong) | 2026-04-29 |
| 3 | NOTES | Several agents writing one memory file at once; edits use no locking. Closed as not planned. | "the last write wins and the other's changes are silently lost." | [claude-code#24130](https://github.com/anthropics/claude-code/issues/24130) | 2026-02-08 |
| 4 | RULES | Each person keeps their own copy of team CLAUDE.md rules; copies diverge. Closed as duplicate of #29072. | "each person ends up with a different version" | [claude-code#30554](https://github.com/anthropics/claude-code/issues/30554) | 2026-03-03 |
| 5 | RULES | A personal `CLAUDE.local.md` stops Claude Code loading AGENTS.md. A CLAUDE.md with `@AGENTS.md` avoids it. | "a personal note silently drops all shared project instructions" | [claude-code#96117](https://github.com/anthropics/claude-code/issues/96117) | 2026-09-22 |
| 6 | RULES | Model added a rule the user never approved to CLAUDE.md, then cited it as the user's. | "writes its own rules into CLAUDE.md as user-approved" | [claude-code#110536](https://github.com/anthropics/claude-code/issues/110536) | 2026-11-16 |
| 7 | CTX | Asks for multi-user sessions; lists teammate handoff as a use case. 22 comments. | "Async handoff where a teammate picks up exactly where you left off" | [claude-code#60082](https://github.com/anthropics/claude-code/issues/60082) | 2026-05-18 |
| 8 | CTX, STALE | Teammates on separate Codex accounts cannot exchange decisions or handoffs; repo docs are not enough. | "it does not deliver live handoffs" | [codex#48339](https://github.com/openai/codex/issues/48339) | 2026-09-26 |
| 9 | CTX | A developer and reviewer must rebuild context in separate sessions. | "without starting separate agent sessions or reconstructing decisions and context" | [codex#62113](https://github.com/openai/codex/issues/62113) | 2026-11-17 |
| 10 | UNDO | One session's activity reverted uncommitted work in other sessions in the same workspace. Not reproduced. | "every other session in the same workspace" | [codex#32347](https://github.com/openai/codex/issues/32347) | 2026-07-11 |
| 11 | RULES | Two tools write the same global GEMINI.md and pollute each other. Closed as not planned. | "Instructions meant for one tool leak into the other." | [gemini-cli#16058](https://github.com/google-gemini/gemini-cli/issues/16058) | 2026-01-07 |
| 12 | RULES | Team thread: rule changes shift agent behavior for everyone; cheaper models ignore conventions. | "your team can lag behind when you introduce new rules" | [Cursor forum](https://forum.cursor.com/t/anyone-here-using-cursor-with-a-team-whats-been-the-hardest-part/152031) | 2026-02-16 |
| 13 | CTX, LIVE | Cursor Projects were single player; you learn what teammates do only by asking. | "Right now it has no idea anyone else exists." | [Cursor forum](https://forum.cursor.com/t/multiplayer-cursor-projects/175478) | 2026-10-20 |
| 14 | CTX | Teams re-explain work to each other; reviewers lack context. Staff: "the team is discussing". | "break down when the work needs to be shared across multiple team members" | [Cursor forum](https://forum.cursor.com/t/shared-projects/171793) | 2026-09-15 |
| 15 | RULES | Team Rules live in a dashboard with no diff or history; asks for git-backed rules. | "Team Rules are hard to review, diff, or roll back." | [Cursor forum](https://forum.cursor.com/t/team-rules-and-skills-from-a-git-repo-context-engineering-as-code/173422) | 2026-09-30 |
| 16 | UNDO | A reverted checkout captcha was later re-added by an agent. Vendor post (RepoMemory). | "the reason for the revert lives in a PR comment it never sees" | [Cursor forum](https://forum.cursor.com/t/repomemory-a-shared-ledger-so-cursor-stops-redoing-changes-your-team-already-reverted-remote-mcp/176792) | 2026-10-30 |
| 17 | UNDO | HN commenter: code kept for a reason gets overwritten by the agent. | "AI will just overwrite that without thinking." | [HN 50373149](https://news.ycombinator.com/item?id=50373149) (ericmcer) | ~2026-11-05 |
| 18 | STALE | HN commenter: the agent read an old decision in a big file, not the updated one. | "a giant decision file that goes stale and causes context corruption" | [HN 49959080](https://news.ycombinator.com/item?id=49959080) (kaydub) | ~2026-10-05 |
| 19 | NOTES | Agent PRs all wrote one root HANDOFF.md; each merge destroyed the previous notes. | "Every agent PR was overwriting the same root HANDOFF.md." | [thrwapp/thrw#77](https://github.com/thrwapp/thrw/pull/77) | 2026-09-16 |
| 20 | NOTES | Sessions told by CLAUDE.md to prepend notes; every open branch conflicted, merges blocked. | "Every branch added its notes to the top of `STATE.md` and `HANDOFF.md`." | [assessment-engine#235](https://github.com/cornerstonepune/assessment-engine/pull/235) | 2026-10-21 |
| 21 | NOTES | Most blocked PRs were NOTES.md-only conflicts, each costing a merge and a CI cycle. | "Every agent prepends a section at the top of `NOTES.md`." | [postscript_interpreter#273](https://github.com/jeromebanks/postscript_interpreter/issues/273) | 2026-10-13 |
| 22 | NOTES, STALE | Shared handoff log conflicts on every branch; entries left as "evidence pending". | "is edited by every branch, so concurrent branches always conflict" | [mossvale#447](https://github.com/King-Zalogon/mossvale/issues/447) | 2026-11-10 |
| 23 | UNDO | A teammate's agent rewrote a freshly built feature on the author's branch (+2,621/-1,626 lines). | "an agent may go rogue and change expected models and data structures" | [personal blog](https://lostvikx.github.io/personal-blog/posts/010-agentic-nightmare/) | 2026-04-06 |
| 24 | UNDO | A column removed for compliance reasons was re-proposed weeks later by a new agent session. Vendor post (Selvedge). | (paraphrase only) | [dev.to](https://dev.to/masondelan/my-ai-agent-tried-to-ship-a-mistake-wed-already-reverted-4737) | Jul 6, year not shown |
| 25 | CTX, LIVE | Two teammates spent a week on the same problem without knowing. Vendor post (Steady). | "Nobody caught it earlier because nobody could see it." | [dev.to](https://dev.to/henrypoydar/everyone-on-the-team-is-running-agents-nobodys-running-the-same-plan-37oo) | Jul 9, year not shown |

Also in thread #1: rjackson64840 asks to see which files other live sessions touch, and RubiYH
reports two agents editing the same area and conflicting later in a PR (LIVE).

Supporting data (not complaints):
- AgenticFlict (UNLV, AIware '26): 27.67% of 107K+ merge-simulated agent PRs had conflicts; rate
  varied by agent, from about 15% (Copilot) to about 32% (Codex). [arXiv 2604.03551](https://arxiv.org/html/2604.03551v2)
- LeadDev summary of a 25,264-PR study: in 79% of agentic PRs the same developer reviewed and
  modified the AI output, so knowledge stays with one person. [LeadDev](https://leaddev.com/ai/ai-coding-agents-kill-team-collaboration), 2026-07-28

## 3. Problems ranked by frequency and pain

1. **Teammate's agent starts from zero (CTX).** Rows 1, 7, 8, 9, 13, 14, 25. Most often reported,
   across every vendor; people rebuild context by hand or by asking.
2. **Shared notes file conflicts and overwrites (NOTES).** Rows 3, 19-22. Fewer reports, but the
   pain is concrete: blocked merges, extra CI runs, lost notes. Every fix found went per-task/branch.
3. **Agent re-does a reverted or deliberate choice (UNDO).** Rows 10, 16, 17, 23, 24. High cost
   when it happens (compliance, data model); root cause is always "the reason lived elsewhere".
4. **Instruction files drift, get hijacked or dropped (RULES).** Rows 4, 5, 6, 11, 12, 15.
   Frequent, low drama, but it silently changes everyone's agent behavior.
5. **Old info trusted as current (STALE).** Rows 2, 8, 18, 22. Grows with any notes system;
   it is the failure mode of the fix for problems 1 and 3.
6. **No live view of who is editing what (LIVE).** Rows 13, 25, thread #1. Wanted, but mostly by
   larger or longer-running teams; needs a server or live channel.

## 4. Mapping to SPEC.md

| Problem | Spec section | Covered? | What would close the gap |
|---|---|---|---|
| 1 CTX | 1, 5, 8.3, 8.4 | Yes, after push and pull | Unpushed branch work stays invisible. Option: `catchup --remote` that reads `.handoff/*` on fetched `origin/*` branches (no server, zero tokens). |
| 2 NOTES, across people | 3, 4, 5 | Yes | Per-person file removes cross-person conflicts. |
| 2 NOTES, same person, parallel branches or worktrees | GAP | No | Two branches by one user both rewrite the top message, Now and Next, and prepend History, so they conflict on merge, exactly as rows 19-22. Options: a git merge driver for `.handoff/*.md` (take newer top sections, union Decisions and History by line), or per-branch fragments rolled up on merge. Add an integration test for this. |
| 2 NOTES, concurrent sessions in one worktree (row 3) | GAP | No | Two agent sessions can write the same `.handoff/<user>.md` at once. Write through a CLI command with a lock file, or document "one writer". |
| 3 UNDO | 5, 6, 7 | Partly | History rollups compress `REVERSED:` lines into weekly and monthly summaries, so "we tried X and dropped it" fades, which is the row 24 case. Rule: a reversal must leave a line in Decisions in force ("No X: reason"). Make the 25-line cap retire only lines older than N weeks with no code touching them. |
| 3 UNDO, reason in PR comments or chat | GAP (by design) | No | Out of scope; `decide` CLI is the manual path. Say so in the FAQ. |
| 4 RULES drift | 4, 7 | Partly | The identical block avoids conflicts on AGENTS.md. teamhandoff does not fix general rule drift and should not claim to. |
| 4 RULES dropped (row 5) | 4 | Yes | `@AGENTS.md` as line 1 of CLAUDE.md is the workaround the bug reporter confirmed. Keep it; `doctor` should warn when a `CLAUDE.local.md` exists and CLAUDE.md lacks the import. Verify the `instructionFiles` setting named in row 5 against current docs. |
| 4 RULES, agent invents decisions (row 6) | 6, 10 | Partly | Tamper evidence catches other authors, not the author's own agent inventing a "decision". Have the Stop nudge or pre-push print decisions added this session so the human sees them before push. |
| 5 STALE | 5, 8.4 | Partly | Each decision has a date and sha. Add a read-time flag when a decision's sha is not an ancestor of HEAD (written on an unmerged branch) or when a teammate's file is many commits behind. |
| 6 LIVE | GAP (non-goal: no server) | No | Keep out of scope. State plainly that teamhandoff is async on push and pull. |
| Agents ignore written rules anyway (rows 12, 18) | 13 | Unmeasured | The benchmark grades catch-up answers only. Add a task where teammate B is asked to do something that would undo a recorded decision, and grade whether the agent avoids it. |

## 5. Evidence that contradicts a core spec assumption

1. **SPEC 2, "Existing handoff tools target one person switching agents, not teammates."**
   No longer true. Cursor launched multiplayer Projects in beta on 2026-11-10: per its blog, a
   decision made in one chat reaches every agent in the Project, and teammates' agents coordinate
   ([Cursor blog](https://cursor.com/blog/projects-multiplayer)). Codex has an "Invite teammates"
   button (per row 9; not checked in Codex docs). Team-focused third-party tools also exist:
   Wyren ([problem page](https://ssm-08.github.io/wyren/problem/), Claude Code only), RepoMemory
   (row 16), Selvedge (row 24), Steady (row 25), and a git-based handoff tool mentioned in row 1.
   What still holds: the Cursor blog does not mention other agents, and coverage I read says it
   has no interop. The honest pitch is cross-agent, git-only, no account, not "first for teams".
2. **SPEC 3, "Zero-conflict sharing: each person writes only their own file."** Rows 19-22 are
   mostly one maintainer running agents on parallel branches. Their conflicts came from branches,
   not people. A per-person file does not stop this (see section 4). Either fix it or narrow the
   claim to "no conflicts between teammates".
3. **Implicit assumption that agents act on injected decisions.** Commenters in rows 12 and 18 say
   agents overlook or ignore written rules. Plausible but unproven either way; the benchmark should
   test it before the README claims it.
4. **SPEC 5, "Full past versions stay recoverable with git log -p."** Thread #1 raises removing a
   departed member's shared knowledge. In git that is impossible without rewriting history. Worth
   one FAQ line: do not put anything in a handoff file you would not commit.
5. **Some users want live, verified context, not files (row 8).** That is a different product.
   Not a contradiction, but a limit to state plainly.

## 6. Sources and verification notes

Opened and used:
- GitHub: [claude-code#38536](https://github.com/anthropics/claude-code/issues/38536),
  [#24130](https://github.com/anthropics/claude-code/issues/24130),
  [#30554](https://github.com/anthropics/claude-code/issues/30554),
  [#96117](https://github.com/anthropics/claude-code/issues/96117),
  [#110536](https://github.com/anthropics/claude-code/issues/110536),
  [#60082](https://github.com/anthropics/claude-code/issues/60082),
  [codex#48339](https://github.com/openai/codex/issues/48339),
  [codex#62113](https://github.com/openai/codex/issues/62113),
  [codex#32347](https://github.com/openai/codex/issues/32347),
  [gemini-cli#16058](https://github.com/google-gemini/gemini-cli/issues/16058),
  [thrwapp/thrw#77](https://github.com/thrwapp/thrw/pull/77),
  [cornerstonepune/assessment-engine#235](https://github.com/cornerstonepune/assessment-engine/pull/235),
  [jeromebanks/postscript_interpreter#273](https://github.com/jeromebanks/postscript_interpreter/issues/273),
  [King-Zalogon/mossvale#447](https://github.com/King-Zalogon/mossvale/issues/447)
- Cursor forum: [152031](https://forum.cursor.com/t/anyone-here-using-cursor-with-a-team-whats-been-the-hardest-part/152031),
  [175478](https://forum.cursor.com/t/multiplayer-cursor-projects/175478),
  [171793](https://forum.cursor.com/t/shared-projects/171793),
  [173422](https://forum.cursor.com/t/team-rules-and-skills-from-a-git-repo-context-engineering-as-code/173422),
  [176792](https://forum.cursor.com/t/repomemory-a-shared-ledger-so-cursor-stops-redoing-changes-your-team-already-reverted-remote-mcp/176792)
- Hacker News: [50373149](https://news.ycombinator.com/item?id=50373149),
  [49959080](https://news.ycombinator.com/item?id=49959080)
- Blogs and articles: [lostvikx personal blog](https://lostvikx.github.io/personal-blog/posts/010-agentic-nightmare/),
  [masondelan on dev.to](https://dev.to/masondelan/my-ai-agent-tried-to-ship-a-mistake-wed-already-reverted-4737),
  [henrypoydar on dev.to](https://dev.to/henrypoydar/everyone-on-the-team-is-running-agents-nobodys-running-the-same-plan-37oo),
  [LeadDev](https://leaddev.com/ai/ai-coding-agents-kill-team-collaboration),
  [AgenticFlict, arXiv 2604.03551](https://arxiv.org/html/2604.03551v2),
  [Cursor blog: Projects multiplayer](https://cursor.com/blog/projects-multiplayer),
  [Wyren problem page](https://ssm-08.github.io/wyren/problem/)

Could not verify, or limits:
- **Reddit (r/ClaudeAI, r/cursor, r/ChatGPTCoding): not checked.** Our search and fetch tools are
  blocked from reddit.com. A human should skim these before launch; they likely hold more
  hackathon and student-team stories, which are thin here.
- No first-hand hackathon or student-team report was found. Evidence comes from startups, solo
  maintainers with parallel agents, and feature requests. Section 21 user interviews should fill this.
- HN dates are approximate: the pages show only "28 days ago" and "59 days ago".
- Rows 24 and 25: the dev.to pages do not show the year. Both are vendor posts with a first-hand
  story; treat as anecdotes.
- Row 10 was not reproduced by the reporter; it may be a single-user bug, not a team problem.
- Row 3 and rows 19-22 involve one person's parallel agents more than separate teammates.
- Cursor Projects: storage location and support for non-Cursor agents are not stated on the blog.
- GitHub issue search hit the API rate limit partway, so tracker coverage is a sample, not a census.
- Skipped as likely SEO or AI-generated: several dev.to "your CLAUDE.md files are fighting" style
  posts, claudeissues.com mirrors, and vendor listicles. A forum "collaborative dashboard" post
  (Cursor forum 177961) was a promotion with no replies and is not counted.
