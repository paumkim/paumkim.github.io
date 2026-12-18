import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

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

test('llms.txt mirrors the offers, the contact, and the project repos', () => {
  const llms = read('src/pages/llms.txt.ts');
  for (const part of ['Starter work', 'Availability', 'Contact', 'Projects', 'getCollection']) {
    assert.ok(llms.includes(part), `missing ${part}`);
  }
  assert.match(llms, /project\.data\.link/);
});

test('the head carries Person, WebSite, and the offers as structured data', () => {
  const base = read('src/shared/layout/Base.astro');
  for (const type of ["'@type': 'Person'", "'@type': 'WebSite'", "'@type': 'ProfessionalService'"]) {
    assert.ok(base.includes(type), `missing ${type}`);
  }
  assert.match(base, /hasOfferCatalog/);
  assert.match(base, /application\/ld\+json/);
});

test('the Person sameAs is GitHub only', () => {
  const base = read('src/shared/layout/Base.astro');
  const sameAs = base.match(/sameAs:\s*\[([^\]]*)\]/);
  assert.ok(sameAs, 'missing sameAs');
  const urls = [...sameAs[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(urls, ['https://github.com/paumkim']);
});

test('the prompt bar says it answers locally', () => {
  assert.match(read('src/shared/layout/PromptBar.astro'), /local answers · no API calls/);
});

test('the agents page is linked from the footer', () => {
  assert.match(read('src/shared/layout/Base.astro'), /href=\{href\('\/agents\/'\)\}>For agents</);
});

test('the agents page links honor the configured base path', () => {
  const page = read('src/pages/agents.astro');
  assert.match(page, /import \{ href \} from '\.\.\/shared\/url'/);
  assert.doesNotMatch(page, /href="\//);
});

test('every page links through href() so a project-site base path works', () => {
  // A root-absolute link works at a user site but 404s under
  // https://paumkim.github.io/<repo>/; href() prefixes the configured base.
  const pages = readdirSync(`${root}src/pages`, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.astro'));
  assert.ok(pages.length > 0);
  for (const name of pages) {
    assert.doesNotMatch(
      read(`src/pages/${name}`),
      /href="\//,
      `src/pages/${name} has a root-absolute link; use href()`,
    );
  }
});
