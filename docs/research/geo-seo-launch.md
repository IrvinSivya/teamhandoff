# GEO, SEO and launch research for teamhandoff

Phase 0 research, written 2026-12-03. Scope: what is actually known about getting AI assistants
(ChatGPT, Claude, Perplexity, Gemini, Copilot) to mention a tool, and how open-source developer
tools get found. Every claim is tagged:

- **Measured**: a study, server log or experiment with a stated method.
- **Practitioner**: advice from people who do this work, or official guidance, without a controlled test.
- **Unverified**: seen only in secondary sources, or could not be checked.

Quotes are short and linked. Everything else is paraphrased.

## 1. Short answer

1. No published technique has been shown to reliably make AI assistants recommend a tool over time.
   A July 2026 survey of 45 GEO studies says so directly ([Martinez, arXiv:2607.14035](https://arxiv.org/abs/2607.14035)). **Measured (review)**
2. What does hold up: being relevant to the exact question, and ranking well in the normal search
   results that AI tools retrieve from. Content tweaks matter much less than retrieval rank. **Measured**
3. Third-party mentions (lists, forums, articles by others) are cited far more than a project's own pages. **Measured, vendor and academic**
4. llms.txt is cheap but almost nothing reads it, except coding agents such as Claude Code. **Measured (server logs)**
5. JSON-LD schema showed no clear effect on AI citations in the one controlled study. **Measured, single vendor study**
6. Show HN still produces a star bump, but Show HN is flooded and HN now limits Show HN posts from new accounts. **Measured + site rules**

## 2. GEO research

### 2.1 Aggarwal et al., "GEO: Generative Engine Optimization" (KDD 2024)

Source: [arXiv:2311.09735](https://arxiv.org/abs/2311.09735) (v3, accepted to KDD 2024). **Measured**

- Setup: GEO-bench, 10,000 queries from 9 sources across 25 domains. For each query they took the top 5
  Google results, edited one source with a rewrite method, and asked a simulated engine (gpt-3.5-turbo,
  5 samples) to answer using those 5 sources.
- Metrics: "position-adjusted word count" (how much of the answer comes from your source, weighted by
  where it appears) and "subjective impression" (an LLM judge scoring relevance, influence and so on).
- Results versus baseline (Table 1): adding quotations +41-43%, adding statistics +33%, fluency rewrite
  +29%, citing sources +28%. Keyword stuffing was worse than doing nothing (about -9%).
- Lower-ranked sources gained most: for the source ranked 5th, citing sources gave +115%, while the
  same method cost the top-ranked source about 30%.
- Which method works best depends on the domain (for example statistics for law and debate, quotations for history).
- A 200-query check on Perplexity.ai showed smaller gains: about +21% for quotations, +37% for statistics on the judge metric.
- Limits the authors state: only two engines tested, engines and queries change over time, rankings
  not studied, labels may be noisy. Important limit not in the abstract: the edited page was already
  placed in the 5 sources. The study measures "once retrieved, how much of me gets used", not "will I be found".

### 2.2 Later studies (2025-2026)

- **C-SEO Bench** ([Puerto et al., arXiv:2506.11097](https://arxiv.org/abs/2506.11097), NeurIPS 2025 Datasets and Benchmarks). **Measured**
  Re-tested the 8 Aggarwal methods plus an llms.txt-style summary method on GPT-4o-mini, Claude 3.5 Haiku,
  o3 and o4-mini, for question answering and product recommendation. Only 3 of 54 settings showed a
  significant gain. Adding statistics lowered ranking in 19 of 24 settings. Moving a document to the
  top of the model's context (plain SEO) gave about +2.8 ranks versus +0.36 for the best content method.
  Gains shrink when many competitors use the same tricks. This is the clearest contradiction of the
  original paper's headline numbers.
- **"Generative Engine Optimization: How to Dominate AI Search"** ([Chen et al., arXiv:2509.08919](https://arxiv.org/abs/2509.08919), Sept 2025). **Measured**
  Compared AI search engines with Google. AI engines lean heavily on earned media (third-party sources)
  over brand-owned pages, and favour big brands. Not a replication; it changes what to optimise.
- **"What Gets Cited: Competitive GEO in AI Answer Engines"** ([arXiv:2605.25517](https://arxiv.org/abs/2605.25517), May 2026). **Measured**
  252,000 two-document trials over six LLMs. Topical relevance and position in the list drive which
  source is cited first. Recency and explicit facts (price) help; formatting-only edits do little.
- **Critical survey** ([Martinez, arXiv:2607.14035](https://arxiv.org/abs/2607.14035), July 2026). **Measured (review)**
  45 studies. Gains are real once content is retrieved, but no technique shows a stable, cross-platform
  effect on being found. Commercial audits show high run-to-run variation.
- **Answer variability**: SparkToro and Gumshoe ran 12 prompts about 2,961 times on ChatGPT, Claude and
  Google AI; the same list of recommendations came back less than 1% of the time, though how often a
  brand appeared was steadier ([Search Engine Land summary](https://searchengineland.com/ai-recommendation-lists-rarely-repeat-study-468076)). **Measured, secondary source read**
- **Where citations come from**: vendor studies (Peec, Semrush, Ahrefs) put Reddit, YouTube, Wikipedia
  and LinkedIn at the top of AI citations overall; GitHub and Stack Overflow appear lower
  ([Search Engine Land](https://searchengineland.com/ai-search-engines-cite-reddit-youtube-and-linkedin-most-study-473138)). **Measured, vendor; not developer-specific**

**What this means for us:** write clear, specific, quotable answers (it cannot hurt and helps once
retrieved), but the real levers are (1) one page per real question so we are topically relevant,
(2) ordinary search ranking, (3) being mentioned on pages we don't own.

## 3. llms.txt

**Spec** ([llmstxt.org](https://llmstxt.org/), proposed by Jeremy Howard, 3 Sept 2024, page now v2.1). Markdown file at `/llms.txt`:
an H1 with the project name (the only required part), an optional blockquote summary, optional free
text, then H2 sections that list `[name](url): note` links. Pages should also be available as clean
Markdown at the same URL plus `.md`. The current page does not define `llms-full.txt`; that name is a
community convention (popularised by doc hosts), not part of the spec.

**Adoption.** **Measured**
- Common Crawl, July 2026 crawl: 584,107 llms.txt files analysed; about half follow the full structure;
  68% are machine-generated (41% from Wix) ([Common Crawl blog](https://commoncrawl.org/blog/a-content-analysis-of-llms-txt-files-from-the-july-2026-crawl-archive)).
- Ahrefs, 137,210 domains (May 2026): about 28% publish one (an upper bound, their users skew technical) ([Ahrefs](https://ahrefs.com/blog/llmstxt-study/)).

**Does anything read it?** **Measured (server logs)**
- Ahrefs: 97% of the ~38,000 valid files got zero requests in May 2026. Of requests that did arrive,
  most came from SEO audit tools and other non-AI bots. No AI bot ever asked for a file that didn't exist.
- Evil Martians, own site, Sept-Oct 2026: about 593 fetches of llms.txt files; only 47 from named AI
  assistants, and 43 of those were Claude Code. Claude Code also asked for Markdown pages
  (`Accept: text/markdown`) in 88% of its 36,691 requests; ChatGPT almost never did
  ([Evil Martians](https://evilmartians.com/chronicles/which-ai-actually-reads-your-site-two-months-of-llm-traffic-measured)).
- Several smaller single-site log studies report the same: AI crawlers rarely or never fetch it (for example [Saaslinks](https://saaslinks.net/blog/llms-txt-server-log-study)). **Measured, small**
- No study links llms.txt to more citations in AI answers. C-SEO Bench's llms.txt-style summary
  method was significant in only 2 settings (of 3 significant results out of 54 overall). **Measured, indirect**

**Official statements.** Google's John Mueller wrote in 2025 that "no AI system currently uses llms.txt"
([Search Engine Roundtable](https://www.seroundtable.com/google-llms-txt-39607.html)) and later called it
"purely speculative for now" ([SEJ](https://www.searchenginejournal.com/google-says-llms-txt-is-purely-speculative-for-now/577576/)). **Practitioner (official)**
Anthropic's own Claude Code docs publish an llms.txt and point agents to it. **Observed**

**Verdict:** evidence that llms.txt affects AI citations is weak to absent. Keep it because it is cheap
and coding agents (our actual users) do fetch it. Serving `.md` copies of docs pages matters more.

## 4. Structured data, sitemaps, canonical URLs

- **JSON-LD and AI citations.** Ahrefs tracked 1,885 pages that added JSON-LD (Aug 2025 to Mar 2026)
  against ~4,000 matched controls: ChatGPT +2.2% and AI Mode +2.4% (not significant), AI Overviews -4.6%
  ([Ahrefs](https://ahrefs.com/blog/schema-ai-citations/)). A separate Ahrefs test found five AI systems
  read visible HTML, not JSON-LD, when fetching live. **Measured, single vendor, 30-day window**
- **Google's guidance**: no special markup or optimisation is needed for AI Overviews or AI Mode; a page
  must be indexed and eligible for a snippet; structured data must match visible text
  ([Google Search Central](https://developers.google.com/search/docs/appearance/ai-features)). **Practitioner (official)**
- **SoftwareApplication** markup can still produce normal rich results in Google, and normal ranking
  feeds AI answers. No evidence specific to developer-tool docs was found. **Unverified for dev tools**
- **Sitemaps and canonical URLs**: no AI-specific study found. They are standard indexing hygiene,
  and C-SEO Bench plus Ahrefs data suggest ordinary indexing and ranking are what matter. **Practitioner**
- A canonical URL matters for us specifically: the same content will exist on GitHub (README, docs/*.md)
  and on the docs site. Pick the docs site as canonical for docs pages and the GitHub repo for the README.

## 5. SEO for open-source developer tools

- **GitHub topics**: up to 20, lowercase letters, digits and dashes, 50 characters each; used by GitHub
  topic pages and search ([GitHub Docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)).
  Kraishan's HN study found topic tags had minimal effect on star growth. **Measured, small**
  Topics do have one hard effect for us: the Gemini CLI gallery finds extensions by the
  `gemini-cli-extension` topic (section 7).
- **Social preview**: PNG/JPG/GIF under 1 MB, 1280x640 best, 640x320 minimum
  ([GitHub Docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)). Affects link cards on X, Slack, Discord. **Practitioner**
- **Description**: shown in GitHub search and in link previews; written for humans. **Practitioner**
- **One docs page per question**: supported indirectly by the GEO studies above (topical relevance and
  retrieval rank are the strongest levers). **Measured, indirect**
- **Comparison pages**: widely used by dev tools; AI answers to "X vs Y" questions draw on them. No
  controlled study found. Being honest and dated matters because readers and HN commenters check. **Practitioner**
- **Earned mentions beat own pages**: Chen et al. and the citation-source studies point the same way.
  For us that means awesome lists, forum answers, blog posts by users, and registry listings. **Measured, indirect**

## 6. Awesome lists (checked 2026-12-03 via `gh`, read-only)

- **[hesreallyhim/awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code)** (~59k stars, active).
  Rules in CONTRIBUTING.md: recommend through the **web UI issue form only, not a PR**; submitting with the
  `gh` CLI is not possible; recommendations "must be created by human beings"; one resource at a time;
  the resource must be 14+ days old with continued commits, or have 100+ stars. One-line descriptions,
  no sales pitch, no emoji. The maintainer warns that getting listed should not be a launch strategy. **Site rules**
- **[VoltAgent/awesome-agent-skills](https://github.com/VoltAgent/awesome-agent-skills)** (~38k): PR, description of 10 words or fewer,
  "Brand new skills that were just created are not accepted". **Site rules**
- **[travisvn/awesome-claude-skills](https://github.com/travisvn/awesome-claude-skills)** (~16k, last push Apr 2026): PR, now requires
  "social proof" (a meaningful number of stars). **Site rules**
- **[ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills)** (~81k): PR with example prompts and output. **Site rules**
- **[Piebald-AI/awesome-gemini-cli](https://github.com/Piebald-AI/awesome-gemini-cli)** (~700): PR; its CONTRIBUTING says PRs are only merged if the author has starred the repo, and it contains instructions addressed to AI agents. Irvin should decide on this one himself. **Site rules**
- Pattern: big lists have moved to "prove adoption first" rules because of floods of AI-made submissions.
  Plan list submissions for weeks 3-6 after launch, not launch day.

## 7. Skill and plugin registries

- **skills.sh** (Vercel). No submission form. The leaderboard ranks skills from anonymous telemetry sent by
  the `skills` CLI on `npx skills add` ([skills.sh docs](https://skills.sh/docs)). Per the CLI's
  troubleshooting doc, repo and skill identifiers are sent only for repos GitHub confirms are public;
  `DISABLE_TELEMETRY=1` or `DO_NOT_TRACK=1` turns telemetry and security-audit calls off
  ([vercel-labs/skills](https://github.com/vercel-labs/skills)). The site runs security audits on listed skills. **Docs**
  For private testing: set `DISABLE_TELEMETRY=1` anyway.
- **claudemarketplaces.com**: independent, not affiliated with Anthropic. Crawlers discover listings and
  refresh installs and stars; there is also a submit page; an editor sweeps out spam. Skills ranked by
  installs; a "featured" slot exists, and whether it is paid is not stated. **Site text; ranking formula unverified**
- **Tessl registry**: `tessl skill publish` or `tessl plugin publish` needs a Tessl account and workspace;
  items start private; going public needs an approval request; every publish gets an automatic lint and
  review score ([Tessl docs](https://docs.tessl.io/creating-skills-and-plugins/publish-and-update)). Registry pages
  under `/registry/skills/github/...` suggest public GitHub skills are also indexed without submission. **Docs; auto-indexing unverified**
- **Claude Code plugins**:
  - Own marketplace: a `.claude-plugin/marketplace.json` in our repo is enough; users run
    `claude plugin marketplace add OWNER/teamhandoff` then install. No form ([Claude Code docs](https://code.claude.com/docs/en/plugins/publish.md)). **Docs**
  - Anthropic's directory: submit at claude.ai/directory/manage; needs a paid claude.ai plan; reviewed.
    `claude-plugins-official` takes no PRs, and its README says third-party entries are being phased out of
    its marketplace.json. Hooks are Claude Code-only components, so a hooks-based plugin may do little on claude.ai or Cowork. **Docs**
  - `anthropics/claude-plugins-community` is a read-only mirror of directory submissions. **Observed**
- **Gemini CLI extensions gallery**: automatic. Public GitHub repo, the `gemini-cli-extension` topic, and
  `gemini-extension.json` at the repo root (or release archive root). Crawled daily via GitHub Code Search,
  so new repos can take 24-48 hours or longer ([gemini-cli releasing.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/extensions/releasing.md)). **Docs**

## 8. Show HN and alternatives

### 8.1 Kraishan, arXiv:2511.04453 (the spec's citation)

[Launch-Day Diffusion: Tracking Hacker News Impact on GitHub Stars for AI Tools](https://arxiv.org/abs/2511.04453), Nov 2025, single author. **Measured, small, observational**

- Data: 138 HN posts linking GitHub repos, found by AI keyword search (LLM, RAG, agents), 2024-2025,
  earliest mention per repo. **58 were Show HN, 80 were ordinary posts.** No score threshold.
- The figures: mean gain of 121 stars at 24h, 189 at 48h, **289 at one week**. These are means of a
  long-tailed distribution; the paper says medians are much lower but does not report them.
- Show HN tag: no advantage (about -119 stars at 48h, p = 0.39). Weekday vs weekend: no difference (p = 0.81).
- Posting time: posts in the 12:00-17:00 UTC bin gained about 200 more stars than "poor" times.
  Unadjusted difference, no standard errors given.
- Strongest predictors: HN score and stars before posting. Model fit for one-week stars from
  pre-launch data only: R² about 0.48. The paper's own tables and text disagree on one model's numbers.
- Limits: observational, AI tools only during a hype cycle, test set of 28.
- **Spec accuracy**: "289 stars in the first week across 138 launches" is numerically right, but it is a
  mean, not all posts were Show HN, and the paper found the Show HN tag itself gave no advantage.

Other HN studies: Meakpaiboonwattana et al. ([arXiv:2506.12643](https://arxiv.org/abs/2506.12643)) tracked 1,814
AI repos posted on HN and found significant rises in stars, forks and contributors afterwards. An older study of
100 projects found median stars in the 3 days around an HN post rose from 74 to 138 ([arXiv:1908.04219](https://arxiv.org/abs/1908.04219)). **Measured**

### 8.2 Current Show HN rules and state

- Rules ([showhn.html](https://news.ycombinator.com/showhn.html)): something people can try now, without
  sign-up; you built it and will discuss it; no landing pages or reading material; quick generated one-offs
  don't qualify; don't ask friends to upvote or comment. **Site rules**
- HN guidelines: "Please don't put generated text in HN posts." Comments may not be AI-generated or AI-edited;
  don't automate posting; promotion is fine "part of the time" ([newsguidelines](https://news.ycombinator.com/newsguidelines.html)). **Site rules**
- HN now restricts Show HN for new accounts "temporarily" because of a flood of generated projects
  ([showlim](https://news.ycombinator.com/showlim)); the moderator confirmed this in Oct 2026. No thresholds are published. **Site rules**
- Volume: one analysis (method not stated) shows about 4.8k Show HN posts a month by Jan 2026, 37% stuck at
  1 point, roughly 3 hours on the Show page at peak ([Cnops](https://www.arthurcnops.blog/death-of-show-hn/)). **Measured, method unclear**
- Does Show HN still matter in 2026? HN exposure still moves stars (studies above), but the odds for any
  single Show HN are lower than in 2024, and AI-tool posts face extra scepticism. **Practitioner judgement**

### 8.3 Alternatives

- **Reddit**: r/programming ran an LLM-content ban trial in April 2026 and reportedly replaced it with
  quality rules ([Tom's Hardware](https://www.tomshardware.com/tech-industry/artificial-intelligence/the-largest-programming-community-on-reddit-just-banned-all-content-related-to-ai-llms-r-programming-is-prioritizing-only-high-quality-discussions-about-ai)).
  r/opensource reportedly banned AI-made and AI-focused projects. r/ClaudeAI, r/ClaudeCode and similar subs
  allow project showcases per secondhand reports; I could not read their rules (Reddit blocks automated reads). **Unverified; Irvin must read each sidebar**
- **Lobsters**: invite only; self-promotion under a quarter of activity; new users (70 days) cannot post their own work ([about](https://lobste.rs/about)). **Site rules**
- **Product Hunt**: many AI dev-tool launches in 2026; no data found on whether it drives real OSS adoption. **Unverified**
- **X, Discords** (Claude Developers, Gemini CLI, hackathon servers): commonly recommended, no data. **Practitioner**
- **Answering existing questions** (GitHub issues, forums) with disclosure: also feeds the "earned mention" sources AI tools cite. **Practitioner, consistent with measured citation data**

## 9. Recommended launch actions for teamhandoff

Before going public (inside the private repo):
1. Write README and docs as answers to real questions, one page per question, with benchmark numbers
   and short quotable sentences. Ship `.md` versions of every docs page (coding agents read Markdown).
2. Add `llms.txt` at repo root and docs root, following llmstxt.org (H1, summary, H2 link lists). Treat `llms-full.txt` as optional.
3. Add `gemini-extension.json` at the repo root and `.claude-plugin/marketplace.json` with `source: "./"`; validate with `claude plugin validate --strict`.
4. Docs site: canonical URLs, sitemap, OpenGraph tags. JSON-LD `SoftwareApplication` is fine to add but expect no AI effect.
5. Set `DISABLE_TELEMETRY=1` for all local `npx skills add` testing.
6. Irvin: start using his HN account normally now (comments, not promotion) so a Show HN is allowed at launch.
7. Record a baseline of the monthly GEO check (10 questions x 5 assistants x 3 samples) before launch.

Launch week:
8. Flip public, add topics including `gemini-cli-extension`, set description and social preview (1280x640).
9. Publish to npm; the Claude Code marketplace and Gemini gallery then work with no submission.
10. Show HN, written by Irvin in his own words (HN forbids generated text), posted on a weekday between
    12:00 and 17:00 UTC (7 am to noon US Eastern). Irvin answers comments himself. No upvote requests.
11. Post to the subreddits whose current rules allow it, after Irvin reads each sidebar; skip r/opensource.

Weeks 3-6:
12. Once 14+ days old with ongoing commits (or 100+ stars), Irvin submits to awesome-claude-code through the
    web issue form. Other skill lists once the repo has real stars and users.
13. Tessl publish (needs a Tessl account and public approval) and claudemarketplaces.com submit page, if not already crawled.
14. Anthropic's directory only if Irvin has a paid claude.ai plan and the plugin does something useful outside Claude Code.
15. Get mentioned elsewhere: user write-ups, answers in existing threads with disclosure, hackathon starter templates.

## 10. Things in the spec to change

- **Section 21, Kraishan citation**: reword to "a small observational study of 138 HN posts of AI repos
  (58 Show HN) found a mean of 289 stars in the first week; the Show HN tag itself showed no advantage,
  and posting 12:00-17:00 UTC was associated with more stars." The current text implies 138 Show HN launches.
- **Section 20, GEO citation**: add that C-SEO Bench (NeurIPS 2025) found the same methods mostly
  ineffective or harmful on newer models, and that the lift applies only after a page is retrieved.
- **Section 21, "PRs to awesome-claude-code"**: wrong. It takes recommendations only through the web issue form,
  made by a human, after 14 days with continued commits or 100 stars. Move to weeks 3-6.
- **Section 20, topics**: add `gemini-cli-extension` (required for the Gemini gallery). Keep the total at 20 or fewer.
- **Section 15, repo structure**: add `gemini-extension.json` at the root and `.claude-plugin/marketplace.json`.
- **Section 21, "submit to claudemarketplaces.com and the tessl registry"**: Tessl needs an account and an approval step; note both.
- **Section 21, "publish the Claude Code plugin marketplace entry"**: clarify this means our own `marketplace.json`; Anthropic's directory is a separate, paid-plan, reviewed submission.
- **Section 20, docs/launch drafts**: the Show HN text must end up in Irvin's own words (HN rule against generated text). Agent drafts are outlines only.
- **Section 17**: add "set `DISABLE_TELEMETRY=1` when testing `npx skills add`" (the CLI may send anonymous events during tests; repo identifiers only for public repos).
- **Section 21**: add "build HN account history before launch" (Show HN limits for new accounts).
