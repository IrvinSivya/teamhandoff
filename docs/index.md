---
layout: home
title: 'teamhandoff: Pull. Know what your teammate did.'
description: Each person's AI coding agent keeps .teamhandoff/<name>.md up to date, and your agent reads your teammate's on pull. Git only, no server.

hero:
  name: teamhandoff
  text: Pull. Know what your teammate did.
  tagline: Know what your teammate did, and why, before you write a line.
  actions:
    - theme: brand
      text: Install
      link: /getting-started
    - theme: alt
      text: How it works
      link: /how-it-works

features:
  - title: One file per person
    details: Each person's agent keeps .teamhandoff/<name>.md up to date. Nobody edits a teammate's file, so teammates never conflict on it.
  - title: Shown on pull, no AI tokens
    details: After git pull, your terminal shows each teammate's short message. Your next agent session gets only what changed.
  - title: Written on push
    details: A hook asks your agent to update your file before a push, using what it already knows from the session.
  - title: Git only
    details: No server, account, background process or MCP server. Tested with Claude Code; hooks for Codex, Gemini CLI, Cursor and Copilot are not yet tested with the real agents. Any agent that reads AGENTS.md can follow it.
---

## How do I share Claude Code context with my teammate?

Install teamhandoff: each person's agent keeps `.teamhandoff/<name>.md` up to date, and your agent reads your teammate's file on pull.

```bash
npx teamhandoff init
```

```text
$ git pull
alex-kim (f810d93):
  swapped prisma for drizzle, prisma kept breaking on the edge runtime.
  can you do the settings page next? form is half done in src/components/SettingsForm.tsx.
  don't rename the columns in src/db/schema.ts, the mobile app reads them
Your agent gets the details next session. Full notes: .teamhandoff/
```

Read next: [Install](./getting-started.md), [How it works](./how-it-works.md), [Benchmark](./benchmark.md), [FAQ](./faq.md).
