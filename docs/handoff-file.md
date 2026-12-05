---
title: The handoff file format
description: The sections of a .teamhandoff/<name>.md file, their limits, and how History rolls up.
---

# The handoff file format

Each person has one file, `.teamhandoff/<name>.md`. The order of its parts is fixed. The whole file is at most 150 lines, and History at most 100.

<!-- prettier-ignore -->
```markdown
swapped prisma for drizzle, prisma kept breaking on the edge runtime.
can you do the settings page next? form is half done in src/components/SettingsForm.tsx.
don't rename the columns in src/db/schema.ts, the mobile app reads them

## Now
- Schema: users table in Drizzle, migrations run on deploy
- SettingsForm: layout done, not wired to the API

## Next for you
- [ ] Wire SettingsForm to PATCH /api/settings
- [ ] Don't rename columns in src/db/schema.ts (mobile reads them)

## Decisions in force
- 2026-12-04 | Drizzle instead of Prisma | Prisma client fails on the edge runtime | 22e52e4

## History
- 2026-12-04 22e52e4 | Drizzle schema, started settings form
- 2026-11-29 3c4d5e6 | REVERSED: "use Clerk for auth" -> magic links (Clerk free tier limit)
- 2026-W47 | 4 handoffs: landing page, deploy pipeline, first schema
- 2026-10 | 9 handoffs: project setup, design system, hackathon MVP

<!-- teamhandoff v1 | author: Alex Kim <alex@example.com> | https://github.com/IrvinSivya/teamhandoff -->
```

## The parts

**Message** (top, no heading). 1 to 5 lines, casual, like a text to a friend: what you did and what your teammate should do next. Replaced on every handoff. This is what teammates see in their terminal on pull.

**Now.** The current state. Replaced on every handoff. At most 10 bullets.

**Next for you.** A checklist for teammates. Replaced on every handoff. At most 10 items.

**Decisions in force.** Only decisions that still hold, one per line:

```text
- YYYY-MM-DD | decision | reason | short-sha
```

The test for adding one: would a teammate make a different choice, or undo your work, without knowing this? Library or service choices, data model or API changes, dropped features and new constraints count. Renames, formatting and test fixes don't. When a decision is reversed, it leaves this section and a `REVERSED:` line goes into History. At most 25 lines.

**History.** Newest first. The last 10 handoffs get one line each (`date sha | summary`). Older ones roll up into one line per ISO week (`2026-W47 | 4 handoffs: ...`), and weeks older than 8 weeks into one line per month (`2026-10 | ...`). `REVERSED:` lines never roll up. Every past version stays in git: `git log -p .teamhandoff/<name>.md`.

**Footer.** One HTML comment on the last line: the format version, the author, and the project link unless `teamhandoff.footerLink=false`. teamhandoff uses it to tell its own files from other tools' files.

## Lint

```bash
npx teamhandoff lint
npx teamhandoff lint --fix
```

`lint` checks the section order, the caps, the decision line format and the footer. It exits 1 on errors and on signals such as `ROLLUP_NEEDED: history has 11 per-handoff lines (max 10)`. `--fix` does the History rollup in code, with no AI, so the agent never rewrites History. It also warns about strings that look like secrets, without failing.

## Names

Only lowercase names (`a-z`, `0-9`, `-`) are read as handoff files. Any other file in `.teamhandoff/` is reported, because on macOS and Windows a file like `Alex-Kim.md` would overwrite `alex-kim.md`. The names `claude`, `agents` and `gemini` are reserved: agents would load `CLAUDE.md`, `AGENTS.md` or `GEMINI.md` as instructions on a disk that ignores letter case.
