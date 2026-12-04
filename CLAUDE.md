@AGENTS.md

## Commands

- `npm run typecheck && npm run lint && npm test`: all checks (CI runs the same plus `--coverage`).
- `npm run build`: compiles to `dist/`; integration tests that spawn the CLI need it.
- `npx vitest run test/unit/lint.test.ts`: one file.
- `npm run format`: Prettier.

## Gotchas

- typescript is pinned to 6.0.x because typescript-eslint doesn't support 7.x yet.
- Tests that measure time go in `*.timing.test.ts`: Vitest runs them alone after all other tests.
- `test/setup.ts` deletes CLAUDE*/CODEX__/TEAMHANDOFF__ env vars, so tests behave the same inside an agent.
- The repo is private until Irvin makes it public. Never change visibility, publish to npm, or submit anywhere (SPEC section 17).
