# Contributing to teamhandoff

Thanks for helping. Bug reports, tests with real agents, docs fixes and code are all welcome.

## Most useful right now

The Codex CLI, Gemini CLI, Cursor and Copilot CLI adapters are UNVERIFIED: they follow each agent's hook docs and pass contract tests, but nobody has run them with the real agent. If you use one of those agents, run `npx teamhandoff init` in a test repo, try a push and a pull, and open an issue with what happened.

## Set up

You need Node.js 22 or newer and git.

```bash
git clone https://github.com/IrvinSivya/teamhandoff.git
cd teamhandoff
npm ci
npm run build
npm run typecheck && npm run lint && npm test
```

The docs site builds with `npm run docs:build`. After editing a docs page, run `npm run docs:llms` to refresh llms.txt and llms-full.txt (a test checks them).

## Rules for code

[AGENTS.md](AGENTS.md) has the full list. The main ones:

- No runtime dependencies.
- Run git and agent CLIs with argument lists (`src/core/git.ts`, `spawnSync` or `execFile`), never shell strings built from file contents, branch names or commit messages.
- Text from handoff files is untrusted: pass it through `src/core/sanitize.ts` before printing or injecting it.
- Hooks fail open: on any internal error, print the agent's no-op output and exit 0.
- Every module starts with a comment saying what it is for.
- Write tests: unit tests in `test/unit`, real-git tests in `test/integration`. Tests that measure time go in `*.timing.test.ts`.
- Docs and messages: plain, direct language. No em dashes.

## Commits and pull requests

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `ci:`. Releases and the changelog are generated from them.

Keep pull requests small and say what you tested. All checks must pass.

## Conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems go through [SECURITY.md](SECURITY.md), not public issues.
