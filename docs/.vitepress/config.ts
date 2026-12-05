/**
 * VitePress config for the teamhandoff docs site. Built locally only while the
 * repo is private (`npm run docs:build`); deployed to GitHub Pages after launch.
 * The repo owner in the URLs below is a placeholder; `npm run launch:owner` fills it in.
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitepress';

const SITE = 'https://irvinsivya.github.io/teamhandoff/';
const REPO = 'https://github.com/IrvinSivya/teamhandoff';
const DESCRIPTION =
  "Each person's AI coding agent keeps .teamhandoff/<name>.md up to date, and your agent reads your teammate's on pull. Git only, no server.";

/** Structured data so search engines and AI answers can tell what the tool is. */
const JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'teamhandoff',
  description: DESCRIPTION,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Linux, macOS, Windows',
  license: 'https://opensource.org/licenses/MIT',
  url: SITE,
  codeRepository: REPO,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
});

/** Page URL for a source page such as `faq.md` or `index.md` (clean URLs). */
function pageUrl(page: string): string {
  const clean = page.replace(/(^|\/)index\.(md|html)$/, '$1').replace(/\.(md|html)$/, '');
  return SITE + clean;
}

export default defineConfig({
  title: 'teamhandoff',
  description: DESCRIPTION,
  lang: 'en-US',
  base: '/teamhandoff/',
  cleanUrls: true,
  // Research notes and launch drafts live in docs/ but are not site pages.
  srcExclude: ['research/**', 'launch/**'],
  sitemap: { hostname: SITE },
  head: [
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'teamhandoff' }],
    ['meta', { property: 'og:image', content: `${SITE}social-preview.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['script', { type: 'application/ld+json' }, JSON_LD],
  ],
  // Per page: canonical URL and OpenGraph title and description.
  transformHead({ page, pageData }) {
    if (page === '404.md') return [];
    const url = pageUrl(page);
    const title = pageData.frontmatter.title as string | undefined;
    const description = (pageData.frontmatter.description as string | undefined) ?? DESCRIPTION;
    return [
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: title ?? 'teamhandoff' }],
      ['meta', { property: 'og:description', content: description }],
    ];
  },
  // Ship a .md copy next to each page (faq.md beside faq.html) for agents and llms.txt.
  buildEnd(siteConfig) {
    for (const page of siteConfig.pages) {
      const target = path.join(siteConfig.outDir, page);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(siteConfig.srcDir, page), target);
    }
  },
  themeConfig: {
    nav: [
      { text: 'Install', link: '/getting-started' },
      { text: 'How it works', link: '/how-it-works' },
      { text: 'Benchmark', link: '/benchmark' },
      { text: 'FAQ', link: '/faq' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Install', link: '/getting-started' },
          { text: 'How it works', link: '/how-it-works' },
          { text: 'The handoff file', link: '/handoff-file' },
          { text: 'Supported agents', link: '/agents' },
          { text: 'CLI reference', link: '/cli' },
        ],
      },
      {
        text: 'About',
        items: [
          { text: 'Benchmark', link: '/benchmark' },
          { text: 'Security', link: '/security' },
          { text: 'Compared with other tools', link: '/compare' },
          { text: 'FAQ', link: '/faq' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: REPO }],
    search: { provider: 'local' },
    footer: { message: 'MIT License' },
  },
});
