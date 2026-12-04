# Open-source best practices for teamhandoff (Phase 0 research)

Researched 2026-12-03. Scope: SPEC sections 14 to 17 and 19. Sources were read with `gh` (read-only) and web fetch. Nothing was cloned, downloaded or run.

How to read this file:
- **Fact** means I checked it on the linked page or with `gh` on 2026-12-03.
- **Opinion** means my recommendation. It is labeled.
- **Unverified** means I could not confirm it from a primary source. Check it before relying on it.

Quotes are short and linked. Everything else is paraphrased.

## 1. Snapshot of the tools studied (facts, `gh repo view`, 2026-12-03)

| Repo | Stars | Created | License | Main install line |
|---|---:|---|---|---|
| [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman) | 124,749 | 2026-04-04 | Apache-2.0 | `npx @caveman-ai/cli@latest` |
| [obra/superpowers](https://github.com/obra/superpowers) | 332,340 | 2025-10-09 | MIT | Claude Code plugin marketplace |
| [github/spec-kit](https://github.com/github/spec-kit) | 153,707 | 2025-08-21 | MIT | `uv tool install specify-cli` |
| [thedotmack/claude-mem](https://github.com/thedotmack/claude-mem) | 121,639 | 2025-08-31 | Apache-2.0 | `npx claude-mem install` |
| [ccusage/ccusage](https://github.com/ccusage/ccusage) | 19,726 | 2025-05-29 | MIT | `npx ccusage@latest` |

GitHub community profile scores (fact, `gh api .../community/profile`): spec-kit 100%, caveman 100%, superpowers 71%, claude-mem 71%, ccusage 50%. Stars clearly did not depend on a perfect score, but the two "official feeling" projects (spec-kit, caveman after it grew) have every file.

## 2. README patterns

What the studied READMEs do above the fold (fact, from each README):
- **One line that says what it is, then one command.** ccusage's repo description is literally `npx ccusage`. caveman puts `npx @caveman-ai/cli@latest` in its first Install section, followed by "One command".
- **Show the result before explaining it.** caveman opens with a two-column table: a normal agent answer at 63 tokens next to the caveman answer at 20 tokens. ccusage shows a screenshot of its terminal report right under the badges.
- **Numbers carry their method.** caveman now prints sample size, model and date under every headline number, and links a page listing where it loses ([HONEST-NUMBERS.md](https://github.com/JuliusBrussee/caveman/blob/main/docs/HONEST-NUMBERS.md)). This came after its first claim was challenged (section 10).
- **Install matrix, collapsed.** caveman shows one main command, then a collapsed "Other ways in" block (plugin, Gemini, Windows, uninstall). superpowers gives one heading per agent harness.
- **Links row instead of a long table of contents.** caveman uses a single row of anchor links. GitHub already builds an outline from headings for any rendered Markdown file ([GitHub docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)).

Demo recording:
- [charmbracelet/vhs](https://github.com/charmbracelet/vhs) (MIT) scripts a terminal session in a `.tape` file and renders GIF, MP4 or WebM. It has an official GitHub Action (`charmbracelet/vhs-action`) so the GIF can be regenerated in CI and never goes stale. Fact, from its README.
- asciinema gives a small, text-selectable recording, but GitHub READMEs cannot embed its player, so it only shows as a linked image. Opinion: use VHS for the README GIF, keep the `.tape` file in `docs/demo/`, and optionally publish an asciinema cast on the docs site.
- Keep the GIF short (SPEC says 20 seconds) and small. GitHub truncates README content past 500 KiB ([GitHub docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)); that limit is for the text, but a multi-MB GIF still makes the page slow. Opinion: aim under 2 MB.

Badges (opinion, based on what the studied repos use):
- Worth it: npm version, CI status, license. These answer "is it real, does it pass, can I use it".
- Worth it later: npm downloads (only once the number is not embarrassing), and a Socket or OpenSSF Scorecard badge if you want to signal supply-chain care (ccusage shows a Socket badge).
- Skip: star count badges, "PRs welcome", "made with love", Trendshift until earned. They add noise above the fold.

Social preview: GitHub recommends 1280x640, at least 640x320, under 1 MB ([GitHub docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)).

## 3. License: MIT vs Apache-2.0

Facts:
- MIT is short and asks only that the notice is kept. Apache-2.0 adds an explicit patent license, patent retaliation, a requirement to mark changed files, a `NOTICE` file mechanism, and says it grants no trademark rights.
- Among the studied tools, spec-kit, superpowers and ccusage are MIT. caveman and claude-mem are Apache-2.0.
- caveman's own history: its skill and CLI started MIT, part of the runtime was later Business Source License 1.1, and from 3.0.0 the whole repo moved to Apache-2.0 ([LICENSING.md](https://github.com/JuliusBrussee/caveman/blob/main/LICENSING.md)). It keeps the trademark on the name and logo separately.
- GitHub's Terms of Service already make contributions to a licensed repo come in under that same license, which GitHub calls "inbound=outbound" ([ToS D.6](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)). So neither license needs a CLA for a project this size.

Opinion: **keep MIT.** I found no concrete reason Apache-2.0 helps teamhandoff:
- teamhandoff has no patents and no patent-heavy corporate contributors yet. The patent grant protects users mainly when a contributor holds patents.
- Apache's NOTICE and "state your changes" rules add small friction for people who copy the skill file or hook scripts into their own repos, which is exactly how skills spread.
- The fastest-growing CLI in this set that is closest to teamhandoff in shape (ccusage, an `npx` Node tool) is MIT.
- Reconsider Apache-2.0 only if a company contributor asks for the patent grant, or if you want to build a paid hosted service later (caveman's path). Relicensing MIT to Apache later is possible because MIT allows it, but the old releases stay MIT.

## 4. Community files

- **CODE_OF_CONDUCT.md:** the current version is **Contributor Covenant 3.0** (fact, [contributor-covenant.org](https://www.contributor-covenant.org/) marks 3.0 as the latest). It was a major rewrite by the Organization for Ethical Source ([OES](https://ethicalsource.dev/projects/contributor-covenant-3)); Django adopted it in April 2026 ([Django blog](https://www.djangoproject.com/weblog/2026/apr/15/contributor-covenant-adoption/)). Release month is **unverified** (secondary sources say July or August 2025). You must fill in a contact method; use a dedicated email alias, not a personal address.
- **CONTRIBUTING.md:** opinion: keep it to one screen. Setup commands, how to run tests, Conventional Commits rule, "open an issue before big PRs", and how the dogfood `.handoff/` folder works.
- **SECURITY.md:** say which versions get fixes (latest minor only) and point to GitHub private vulnerability reporting. GitHub's setup guide for that feature is written for owners of public repos ([GitHub docs](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/configuring-private-vulnerability-reporting-for-a-repository)), so enable it when going public. Whether it works on private repos is **unverified**.
- **Issue forms:** YAML files in `.github/ISSUE_TEMPLATE/NAME.yml`, plus `config.yml` with `blank_issues_enabled: false` and `contact_links` (for example to the security advisory page). GitHub still labels issue forms as public preview ([GitHub docs](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/configuring-issue-templates-for-your-repository)). Opinion: two forms, "Bug" (agent, OS, Node version, `teamhandoff --version`, output of a doctor command) and "Feature".
- **PR template:** `.github/pull_request_template.md` with a three-item checklist (tests, docs, Conventional Commit title). spec-kit and superpowers have one.
- **Dependabot:** `.github/dependabot.yml` with two entries, `npm` and GitHub Actions. Current options include `groups` (one PR per group) and `cooldown` (wait N days after a release before proposing it; default 3 days for version updates, security updates not delayed). Intervals include daily, weekly, monthly and more ([GitHub docs](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference)). Opinion: weekly, group all dev dependencies, cooldown 7 days.

## 5. CI for a Node CLI on GitHub Actions

Facts about cost (verified 2026-12-03):
- GitHub now bills Actions **per minute in dollars, not with the old 1x/2x/10x multipliers**. Standard runners: Linux 2-core $0.006/min, Windows 2-core $0.010/min, macOS $0.062/min ([GitHub billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Each job is rounded up to a whole minute.
- Included usage is a dollar amount: Free $12, Pro $18, Team $18 per month. At Linux rates $12 is about 2,000 minutes (my arithmetic).
- So in practice macOS costs about 10x Linux and Windows about 1.7x Linux.
- Standard GitHub-hosted runners in **public** repos are free and do not use the allowance.
- Private repos get smaller Linux and Windows runners (2 CPU, 8 GB) than public repos (4 CPU, 16 GB). `macos-latest` is arm64 (M1) either way ([GitHub docs](https://docs.github.com/en/actions/reference/runners/github-hosted-runners)). The SPEC's "idle hook < 200 ms on CI ubuntu" target should be measured on the private 2-CPU runner and will get easier after going public.

Facts about Node versions ([nodejs/Release schedule.json](https://github.com/nodejs/Release/blob/main/schedule.json)):
- Node 20 reached end of life on 2026-04-30. **The SPEC's "Node 20 and 22" matrix is out of date.**
- Node 22 is in maintenance until 2027-04-30. Node 24 is in maintenance until 2028-04-30. Node 26 became LTS on 2026-10-28.

Caching (fact, [actions/setup-node](https://github.com/actions/setup-node)): setup-node is at v7. Since v6, npm caching turns on automatically when `package.json` has a `packageManager` (or `devEngines.packageManager`) field naming npm; otherwise pass `cache: 'npm'`. It caches the npm download cache, not `node_modules`. v7's breaking change removed the dummy `NODE_AUTH_TOKEN` fallback for `registry-url` users, which matters for the publish job.

Opinion, matrix plan (replaces SPEC section 17's Node versions):
- Every push while private: `ubuntu-latest`, Node 22 (lowest supported) only. Lint, `tsc --noEmit`, unit tests, coverage.
- PRs to main and manual dispatch: ubuntu, macos, windows x Node 22, 24, 26, with `fail-fast: false`. Integration tests that make real git repos must run on Windows; that is where path, line ending and hook problems show up.
- After going public: full matrix on every push (free).
- Add `concurrency: { group: ${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: true }` so superseded pushes stop burning minutes.
- Set `permissions: contents: read` at the top of every workflow and widen per job.
- Pin third-party actions to a commit SHA and let Dependabot bump them.
- Drop Node 22 from `engines` after 2027-04-30.

## 6. Versioning and release automation

Facts:
- Conventional Commits maps `fix` to a patch, `feat` to a minor, and `BREAKING CHANGE` to a major ([spec 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)).
- **release-please** reads Conventional Commits, keeps an open "release PR", and when it is merged bumps the version, writes CHANGELOG.md and creates the GitHub Release. It does not publish to npm itself ([README](https://github.com/googleapis/release-please)). Run it with `googleapis/release-please-action@v4`, which needs `contents: write`, `issues: write`, `pull-requests: write`, and the repo setting that lets Actions create PRs ([action README](https://github.com/googleapis/release-please-action)).
- Releases and tags made with the default `GITHUB_TOKEN` do not trigger other workflows. The documented pattern is to publish to npm in the **same** workflow, gated on the `release_created` output. CI on the release PR itself needs a PAT or GitHub App token.
- **changesets** describes itself as focused on monorepos ([repo](https://github.com/changesets/changesets)). Its model is a small changeset file added per PR, independent of commit messages.

Opinion: **use release-please** (`release-type: node`). teamhandoff is one package, the SPEC already requires Conventional Commits, and release-please turns those commits into the changelog with no extra file per PR. changesets is the better tool for monorepos and for projects where outside contributors write release notes, which is not the case here. Enforce commit format on PR titles (squash merge) rather than every commit, so contributors are not blocked.

## 7. npm provenance and trusted publishing (OIDC)

Exact current requirements (fact, [docs.npmjs.com/trusted-publishers](https://docs.npmjs.com/trusted-publishers), checked 2026-12-03):
1. **npm CLI 11.5.1 or later** and **Node 22.14.0 or later** in the publish job.
2. **GitHub-hosted runner.** Self-hosted runners are not supported.
3. Workflow or job `permissions: id-token: write` (npm calls it the critical requirement). If publishing runs through `workflow_call` or `workflow_dispatch` into another workflow, both caller and callee need it.
4. On npmjs.com, package settings, add a trusted publisher with: owner (user or org), repository, **workflow filename only** (for example `release.yml`, must live in `.github/workflows/`), optional environment name, and allowed actions (`npm publish` and/or `npm dist-tag`; `npm stage publish` is always allowed). Values are case-sensitive and npm does not check them on save, so mistakes show up only at publish time.
5. `package.json` `repository.url` must match the GitHub repo exactly.
6. A new trusted publisher config must succeed at a first publish within **2 days** or it expires.
7. The **package must already exist** before you can attach a trusted publisher. The `npm trust github <pkg> --file release.yml --repo OWNER/teamhandoff --allow-publish` command says so and needs npm 11.15.0+ ([npm trust docs](https://docs.npmjs.com/cli/v12/commands/npm-trust/)).
8. **Provenance** is generated automatically with trusted publishing, no `--provenance` flag needed, but only from a public repo to a public package. npm states provenance "is not supported for private repositories". Classic provenance (with a token) has the same public-repo requirement in practice, plus a matching `repository` field ([npm provenance docs](https://docs.npmjs.com/generating-provenance-statements)).
9. After it works, set the package's publishing access to require 2FA and disallow tokens. This does not block OIDC.
10. Up to 10 trusted publisher configs per package (secondary source, **unverified** on the primary page).

The first-publish problem (fact plus open question):
- Because the package must exist first, the classic path is one manual `npm publish` by a human. That clashes with SPEC section 16 ("never from a laptop").
- Since 2026-10-02, `npm stage publish` can create a brand-new package using a local session or a stage-only granular token; the version sits in a staged queue until a maintainer promotes it ([GitHub changelog](https://github.blog/changelog/2026-10-02-npm-staged-publishing-now-supports-creating-new-packages)). Whether OIDC itself can create the package is **unverified**; the changelog only says you configure trusted publishing after.
- Opinion: at launch, Irvin runs the first publish himself (stage publish, then promote, with his own 2FA), immediately adds the trusted publisher, then sets "disallow tokens". Every later release comes from CI. Record this as a SPEC change.

Other facts that affect the plan:
- The repo is private until launch, so **no provenance is possible before going public**. That fits SPEC section 17 (no publishing while private) but means the release workflow can only be dry-run (`npm publish --dry-run`, `npm pack`) until then.
- Use Node 24 in the publish job to meet the npm 11.5.1 requirement. Which npm minor ships with the current Node 24 release is **unverified**; adding `npm install -g npm@^11.5.1` is a safe belt. The official example uses `setup-node` with `registry-url` and no token.

## 8. Zero-dependency TypeScript CLI build

Facts:
- **TypeScript 7.0** (the Go-based native `tsc`) shipped 2026-07-08 and is the current npm `latest` (7.0.2). Microsoft reports full builds roughly 8x to 12x faster. Its programmatic API is not stable until 7.1, so tools such as typescript-eslint cannot use it yet ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [InfoWorld](https://www.infoworld.com/article/4196378/go-based-typescript-7-0-arrives.html)).
- **tsup** says it "is not actively maintained anymore" and points to tsdown ([tsup README](https://github.com/egoist/tsup)). **tsdown** (Rolldown/Oxc based, MIT) is at 0.23.8, still pre-1.0.
- Node can run `.ts` files directly (type stripping stable since 24.12 and 25.2), but refuses TypeScript inside `node_modules` ([Node docs](https://nodejs.org/api/typescript.html)). **So a published CLI must ship compiled JavaScript.**
- npm says a `bin` file should start with `#!/usr/bin/env node`; on Windows npm generates a `.cmd` wrapper that runs it ([package.json docs](https://docs.npmjs.com/cli/v11/configuring-npm/package-json)). `engines` only warns unless the user enables `engine-strict`.
- Since Node's April 2024 security release, spawning a `.bat` or `.cmd` file with `child_process.spawn` and no shell fails with EINVAL on Windows ([Node security release](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2)). Calling `spawn('npx', ...)` or `spawn('npm', ...)` on Windows hits this, because those are `.cmd` shims.

Opinion:
- **Use plain `tsc` (TS 7) to emit ESM to `dist/`.** With zero runtime dependencies there is nothing to bundle, output stays readable for security reviewers, and it avoids depending on an unmaintained (tsup) or pre-1.0 (tsdown) tool. Keep TypeScript 6 (`tsc6`) or `@typescript/native-preview` handling in mind if typescript-eslint lags behind TS 7.
- Revisit a bundler only if the 200 ms idle hook budget fails because of module loading. Measure first: one-file bundles can cut cold-start time, but this is unmeasured for teamhandoff.
- `package.json`: `"type": "module"`, `"bin": { "teamhandoff": "dist/cli.js" }`, a `files` allowlist (`dist`, `skills`, `.claude-plugin`, README, LICENSE), `"engines": { "node": ">=22" }`, and `"packageManager": "npm@11.x"` for CI caching. Keep the shebang as the first line of `src/cli.ts`; `tsc` keeps it.
- Windows: write git hook files as `#!/bin/sh` with LF endings (enforce with `.gitattributes`), have them call `node` on the installed script rather than `npx`, and never spawn `npx`/`npm` without `shell: true` plus sanitized arguments. Test `npx teamhandoff init` on the Windows runner.
- Run `npm pack --dry-run` in CI and fail if unexpected files appear (no `test/`, no `.handoff/`, no `.env*`).

## 9. Docs site

Facts:
- **VitePress** stable is 1.6.4; 2.0 is still alpha (npm `latest`, 2026-12-03). ccusage builds its docs with VitePress (`docs/.vitepress`, fact from `gh`).
- **Astro Starlight** is at 0.43.2, still 0.x, so breaking changes can land in minor releases.
- spec-kit hosts its docs on GitHub Pages (badge links to `github.github.io/spec-kit`).
- GitHub Pages gives one site per repo at `OWNER.github.io/REPO` ([GitHub docs](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)). Whether Pages works for a private repo on Irvin's plan is **unverified**; SPEC says deploy only after going public anyway.

Opinion: **VitePress 1.x on GitHub Pages.** It renders the existing `docs/*.md` with almost no config, has local search built in, and is stable. Starlight is nicer but pre-1.0 and heavier. Plain static HTML is fine for a single landing page but turns into hand-maintained navigation once there are 5+ pages (compare, how-it-works, FAQ, security, agents). Keep docs dependencies in a separate `docs/package.json` so the CLI stays zero-dependency, and serve `llms.txt` from the site root.

## 10. Case study: JuliusBrussee/caveman

Growth (facts unless marked):
- Created 2026-04-04. First README line: a Claude Code skill that makes Claude talk like a caveman, "cutting ~75% of tokens" (first README commit, via `gh api`).
- Reached #1 on Hacker News: [item 47647455](https://news.ycombinator.com/item?id=47647455), 904 points, 366 comments. README also claims #1 on GitHub Trending and a ThePrimeagen video (not independently checked).
- Now 124,749 stars and 7,306 forks (`gh`, 2026-12-03); README says it started as a joke and passed 100,000 stars. The day-by-day star curve is **unverified** (README embeds a star-history image).
- It grew from one skill into a CLI, local proxy, model router and a paid cloud, with releases still weekly (v5.1.0 on 2026-11-30).

Install paths, then and now (fact, README via `gh`):
- Launch: a single Claude Code skill install command.
- Now, in order: `npx @caveman-ai/cli@latest` (needs Node 22.13+); `npx skills add JuliusBrussee/caveman -g` for the skill alone; Claude Code plugin marketplace (`claude plugin marketplace add` then `claude plugin install`); `gemini extensions install`; `curl | bash` and PowerShell `irm | iex` pinned to a release tag; and an `npx github:` fallback. It notes npm 12 blocks git installs unless `--allow-git=root` is passed. Last resort: ask your agent to read INSTALL.md and install it.
- This is almost exactly the install order SPEC section 16 plans for teamhandoff.

The token claim and its re-measurement:
- Launch claim: about 75% fewer tokens, with no benchmark. Top HN comments pushed back that output is a small part of an agent's bill and that terse output could hurt reasoning (paraphrased from the thread).
- **Independent re-measurement found:** JetBrains (Denis Shiryaev, July 2026) ran a paired A/B on 86 SkillsBench tasks in Claude Code with the skill forced on. Result: 8.5% fewer output tokens and no measurable quality change (p = 0.82), against the README's advertised 65% ([JetBrains blog](https://blog.jetbrains.com/ai/2026/07/speak-to-ai-agents-like-cavemen-tosave-tokens/); the blog returned HTTP 403 to my fetcher, so the details come from [TechTimes](https://www.techtimes.com/articles/320756/20260716/jetbrains-tests-caveman-token-skill-86-real-tasks-savings-hit-9-not-65.htm) and caveman's own HONEST-NUMBERS page).
- Another outside run, LemonCrow ([caveman issue #727](https://github.com/JuliusBrussee/caveman/issues/727)): 300 runs per arm; output down 44.1% but total cost up 0.06%, because the rules add input tokens.
- A third-party reproduction from April 2026 ran only an offline character-count proxy and did not run the API benchmark, so it left the headline number unverified ([pantheon-org](https://pantheon-org.github.io/agentic-context/benchmarks/juliusbrussee-caveman/)).
- caveman's response: an [HONEST-NUMBERS page](https://github.com/JuliusBrussee/caveman/blob/main/docs/HONEST-NUMBERS.md) that lists net-negative cases, admits early stats used a fixed 65% ratio with no reviewed result, and now reports the skill's gain over "Answer concisely." as 3% (n=10). The README now leads with the outside studies.

Lessons for teamhandoff (opinion):
- A funny, concrete hook plus a before/after example spreads fast. Put the "agent already knows" moment in the demo GIF.
- An unbacked number gets re-measured in public, and the correction becomes the story. SPEC section 13 (benchmark is the only source of numbers) is the right rule; publish N, model, date and the losing cases from day one.
- Many install paths widen reach, but each one must be tested (SPEC 16 already requires this).
- caveman and claude-mem both turn usage telemetry on by default with an opt-out. Opinion: for a tool that runs inside git hooks, ship with no telemetry, and say so in the README.

## 11. Other fast-growing agent tools: what they did right

- **ccusage** (MIT, 19.7k stars): zero-install `npx ccusage@latest` (also `bunx`, Nix), reads only local files, no account. Screenshot right under the badges. VitePress docs. Carries `AGENTS.md` and a `.gitleaks.toml` in the repo (fact, `gh`). Lesson: a read-only, no-signup first run builds trust fast.
- **github/spec-kit** (MIT, 153.7k stars): 100% community profile, `SECURITY.md`, `dependabot.yml`, PR template, Contributor Covenant (fact, `gh`). Badges limited to release, stars, license, docs. Docs on GitHub Pages. One README table maps "I want to..." to a doc page. Lesson: being boringly complete on community files reads as "safe to adopt at work".
- **obra/superpowers** (MIT, 332.3k stars): distributed through Anthropic's official Claude plugin marketplace, its own marketplace, and the Codex plugin marketplace, with one install section per agent. Lesson: getting into first-party marketplaces matters more than any README trick. Apply to them only after going public (SPEC 17).
- **claude-mem** (Apache-2.0, 121.6k stars): `npx claude-mem install` detects installed agents and asks which to set up; README translated into 15+ languages. Lesson worth copying: agent auto-detection in `init`. Lesson to avoid for teamhandoff: sign-in, trial and default-on analytics in the install flow add friction and trust questions.

## 12. Do this in teamhandoff

1. Keep `LICENSE` as MIT; add a one-line license section to the README. Revisit only if a company contributor asks for a patent grant.
2. Add `CODE_OF_CONDUCT.md` from Contributor Covenant 3.0 with a dedicated contact alias (not a personal email).
3. Add a one-screen `CONTRIBUTING.md`: setup, `npm test`, Conventional Commit PR titles, open an issue before big PRs, how `.handoff/` dogfooding works.
4. Add `SECURITY.md` (latest minor supported, report via GitHub private vulnerability reporting) and enable that feature on the day the repo goes public.
5. Add issue forms `.github/ISSUE_TEMPLATE/bug.yml` and `feature.yml`, plus `config.yml` with `blank_issues_enabled: false` and a security contact link.
6. Add `.github/pull_request_template.md` with a three-item checklist.
7. Add `.github/dependabot.yml` for `npm` and GitHub Actions: weekly, dev dependencies grouped, `cooldown` 7 days.
8. Update SPEC 14 and 17: drop Node 20 (EOL 2026-04-30). Push CI = ubuntu + Node 22; PR and dispatch CI = ubuntu/macos/windows x Node 22, 24, 26.
9. In every workflow: top-level `permissions: contents: read`, a `concurrency` group with cancel-in-progress, actions pinned to SHAs, `fail-fast: false` on the matrix.
10. Add `"packageManager": "npm@11..."` to `package.json` so `actions/setup-node@v7` caches npm automatically.
11. Measure the 200 ms idle hook budget on the private 2-CPU runner and record the number with runner type and date.
12. Build with plain `tsc` (TypeScript 7) to ESM in `dist/`; no bundler unless the hook budget fails.
13. `package.json`: `type: module`, `bin` to `dist/cli.js`, `files` allowlist, `engines.node >=22`, exact `repository.url` matching `OWNER/teamhandoff`.
14. Keep `#!/usr/bin/env node` as the first line of `src/cli.ts`; CI checks it survives in `dist/cli.js`.
15. Windows: git hooks as `#!/bin/sh` with LF (`.gitattributes`), call `node` directly, never spawn `npx`/`npm` without `shell: true` and sanitized args; integration tests on `windows-latest`.
16. CI step: `npm pack --dry-run` and fail on unexpected files (`test/`, `.handoff/`, `.env*`, `docs/research/`).
17. Add release-please (`googleapis/release-please-action@v4`, `release-type: node`) generating `CHANGELOG.md` and GitHub Releases; enforce Conventional Commit PR titles.
18. Put the npm publish job in the same release workflow, gated on `release_created`, with `id-token: write`, a GitHub-hosted runner, Node 24 and npm 11.5.1+, no `NPM_TOKEN`. Until public, run it as `npm publish --dry-run` only.
19. Add to `docs/launch/GO-PUBLIC.md`: Irvin does the first publish himself (stage publish then promote), adds the trusted publisher for `release.yml` within 2 days, then sets "require 2FA and disallow tokens". Record this as a SPEC 16 change.
20. Record the README demo with VHS: commit `docs/demo/handoff.tape`, keep the GIF under about 2 MB and 20 seconds, regenerate it with `vhs-action`.
21. README above the fold: H1 + tagline, the one-sentence answer from SPEC 19, GIF, then `npx teamhandoff init`; other install paths in a collapsed block.
22. Badges: npm version, CI status, license only. Add downloads later.
23. Benchmark table shows N, model, agent, date and a link to raw results, plus a "where it does not help" line (the caveman lesson).
24. No telemetry in the CLI or hooks; say so in the README and `docs/security.md`.
25. Docs: VitePress 1.x in its own `docs/package.json`, built locally now, deployed to GitHub Pages via Actions only after going public; serve `llms.txt` at the root; social preview image 1280x640 under 1 MB.
