import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Agents should be able to find their way around the site without JavaScript:
// a sitemap, an llms.txt, a robots.txt that points at both, and one page that
// says what is here and what GitHub Pages actually allows.

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(`${root}${path}`, 'utf8');

test('llms.txt lists the real pages and the sitemap', () => {
  const llms = read('src/pages/llms.txt.ts');
  assert.match(llms, /sitemap-index\.xml/);
  for (const page of ['/', '/work/', '/about/', '/faq/', '/agents/']) {
    assert.match(llms, new RegExp(`url\\('${page}'\\)`), `missing ${page}`);
  }
  assert.match(llms, /Content-Type': 'text\/plain/);
});

test('robots.txt points crawlers at the sitemap and llms.txt', () => {
  const robots = read('src/pages/robots.txt.ts');
  assert.match(robots, /Sitemap: \$\{sitemap\}/);
  assert.match(robots, /llms\.txt/);
  assert.match(robots, /Allow: \//);
});

test('the agents page states the published GitHub Pages limits', () => {
  const page = read('src/pages/agents.astro');
  for (const fact of ['100 GB', '1 GB', '10 builds per hour', '10 minutes', '429']) {
    assert.ok(page.includes(fact), `missing ${fact}`);
  }
  // And the line that keeps the site in good standing.
  assert.match(page, /business, an online store, or a\s+SaaS product/);
});

test('the agents page is linked from the footer', () => {
  assert.match(read('src/shared/layout/Base.astro'), /href=\{href\('\/agents\/'\)\}>For agents</);
});
