import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

// Search discovery has four moving parts in this repo: a canonical URL,
// a sitemap integration, a robots policy that points at it, and the Google
// verification file served from the site root. Build output is checked by
// the deploy workflow; these assertions keep the source wiring from drifting.

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

const base = read('src/shared/layout/Base.astro');
const config = read('astro.config.mjs');
const robots = read('src/pages/robots.txt.ts');

test('pages declare a canonical URL and absolute social assets', () => {
  assert.match(base, /rel="canonical"/);
  assert.match(base, /property="og:url"/);
  assert.match(base, /const asset = \(path: string\)/);
  assert.match(base, /asset\('\/social-card\.svg'\)/);
  assert.match(base, /twitter:image/);
});

test('the Astro config enables the sitemap integration', () => {
  assert.match(config, /@astrojs\/sitemap/);
  assert.match(config, /integrations: \[sitemap\(\)\]/);
});

test('robots.txt points crawlers at the generated sitemap', () => {
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /sitemap-index\.xml/);
});

test('the Google verification file ships from the site root', () => {
  const path = 'public/google024d5025c7854c68.html';
  assert.ok(existsSync(new URL(path, root)), `${path} missing`);
  assert.match(
    read(path),
    /^google-site-verification: google024d5025c7854c68\.html\n?$/,
  );
});
