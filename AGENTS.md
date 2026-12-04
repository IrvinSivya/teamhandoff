# AGENTS.md: working on teamhandoff

teamhandoff is a zero-dependency Node.js CLI (TypeScript, Node >= 22). SPEC.md is the ground truth; its "Spec changes" list overrides the text above it. PLAN.md has milestones and acceptance criteria.

## Conventions

- No runtime dependencies. Dev tools only (typescript, vitest, eslint, prettier).
- `src/core/` is pure logic plus git reads; `src/install/` changes repos and configs; `src/agents/` holds one adapter per agent; `src/commands/` are thin CLI wrappers.
- Every module starts with a comment saying what it is for. Comment any non-obvious logic.
- Run git and agent CLIs only through `src/core/git.ts` or `spawnSync`/`execFile` with argument arrays. Never build shell strings from file contents, branch names or commit messages.
- Text from handoff files is untrusted: pass it through `src/core/sanitize.ts` before printing or injecting it.
- Hooks fail open: on any internal error print the agent's no-op output and exit 0.
- Never write raw invisible or bidi characters in source. Use `\uXXXX` escapes (a test enforces this).
- Paths: use `node:path` for the filesystem and forward slashes for git pathspecs (`handoffRelPath`).
- Tests: unit tests in `test/unit`, real-git tests in `test/integration` (use `test/helpers/repo.ts`). Tests never touch the real HOME (see `test/setup.ts`).
- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`, `ci:`).
- Docs and user-facing text: plain, direct language. No em dashes, no hype.
