# Going public

Everything to do, in order, before and when the repo goes public (SPEC section 17). Only Irvin flips visibility, approves the first npm publish and posts anything. The checks marked "pre-run" were run by the build agent; re-run them if commits were added since.

## 1. Secret scan of the full git history

History becomes public too, so scan every commit, not just the current files.

**Pre-run 2026-12-04** (40 commits, all branches). gitleaks is not installed on the build machine, and the agent doesn't download tools without asking, so it ran a pattern scan over every added line in `git log --all -p`, using the patterns in `src/core/secrets.ts` plus npm tokens. Results:

- 6 matches, all in test files (`test/unit/sanitize.test.ts`, `test/unit/lint.test.ts`, `test/integration/agent-hooks.test.ts`). Each is a made-up value written to test secret detection (counting or alphabet filler). None is a real key.
- No `.env`, key, certificate, `.npmrc` or credentials file was ever committed.

**Do before launch:**

```bash
brew install gitleaks
gitleaks git --log-opts="--all" --redact -v .
```

Expect the same test values. If it finds anything else, rotate the secret first, then rewrite history before going public. GitHub secret scanning may raise an alert for the Anthropic-style test value in `agent-hooks.test.ts` once the repo is public; it is not a real key.

## 2. Quotes in docs/research/

Quotes from sources must be short (under about 15 words) and linked, never long copied passages.

**Pre-run 2026-12-04:** 426 quoted passages in the 5 research files; none over 15 words (one match was code, not a quote). Skim them once more yourself.

## 3. Dogfood file, commit messages and personal details

**Pre-run 2026-12-04:**

- All 40 commits use `IrvinSivya` and a GitHub noreply email. No personal email in history.
- No home-folder paths or personal emails in tracked files.
- Bench results are scrubbed of temp paths and the login name (a test checks this).

**Do yourself:** these mention you or your plans; decide whether they should be public:

- Your first name appears in `SPEC.md` (7 lines), `PLAN.md`, `CLAUDE.md`, `.teamhandoff/claude-code.md` and some research notes.
- `SPEC.md` section 21 mentions a Waterloo hackathon and the promotion plan.
- `.teamhandoff/claude-code.md` is the build agent's real handoff log, and the "CI is paused" note in it.

If you'd rather not publish `SPEC.md`, `PLAN.md` or `docs/research/`, remove them in a commit; they stay in history unless you rewrite it.

## 4. Replace OWNER and set repo metadata

```bash
npm run launch:owner -- <github-login>
```

This replaces the `OWNER` placeholder in docs, manifests, the footer link and `package.json`, then prints what it changed. Run the checks, commit, push.

**Done 2026-12-04** with `IrvinSivya` (25 files; all checks passed).

Then set the description, topics, homepage and social preview from [repo-metadata.md](repo-metadata.md).

## 5. Confirm the name is still free

```bash
npm view teamhandoff
gh search repos teamhandoff --limit 10
```

`npm view` should say the package is not found. If the name is taken, pick another before anything is published.

## 6. Turn things on after visibility flips

**Status 2026-12-05:** steps 1 to 5, 7 and 8 are done: the repo is public, security settings are on, dependabot is on, CI runs the full matrix on every push and passed (run 47475905557), `teamhandoff@0.1.0` was published by hand, and `0.1.1` was staged by release-please and `release.yml` and approved by Irvin. Steps 6 and 9 are open; see [CHECKLIST.md](CHECKLIST.md).

In this order:

1. Irvin makes the repo public: **Settings > General > Danger Zone > Change visibility**.
2. **Settings > Security**: turn on private vulnerability reporting (SECURITY.md points to it), secret scanning and push protection.
3. Move `docs/launch/files/dependabot.yml` to `.github/dependabot.yml`.
4. Switch CI to the full matrix on every push (SPEC section 17): in `.github/workflows/ci.yml`, drop the condition that limits pushes to ubuntu.
5. Run CI with the full matrix once by manual dispatch, and wait for green.
6. Deploy the docs site to GitHub Pages (a Pages workflow running `npm run docs:build`, publishing `docs/.vitepress/dist`).
7. First npm publish by hand, as Irvin (trusted publishing needs the package to exist first; SPEC change 15). Then set up trusted publishing on npmjs.com for `.github/workflows/release.yml`.
8. Release automation: in `release.yml`, add `push: branches: [main]` under `on:` and make the release-please job run on pushes (its `if:` uses `inputs.dry_run`, which is empty on push, so it already runs; keep the private-repo guard). Remove the "dispatch only while private" check in `test/integration/pack.test.ts` in the same commit. Release pull requests opened with the default `GITHUB_TOKEN` don't trigger CI; give release-please a fine-grained token or a GitHub App token (secret) so release pull requests get checks.
9. Run the launch plan (SPEC section 21) with the drafts in this folder.
