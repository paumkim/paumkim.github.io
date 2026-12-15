import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The privacy page is a promise the footer makes on every page. These
// assertions keep the promise visible and current: the footer links it, the
// page is generated from content/, and the claims it makes stay named.

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(`${root}${path}`, 'utf8');

test('the footer footnote links the privacy page and states the short version', () => {
  const base = read('src/shared/layout/Base.astro');
  assert.match(base, /href\('\/privacy\/'\)/);
  assert.match(base, /No cookies, no analytics, no ads/);
});

test('the privacy page is content-driven and listed for agents', () => {
  assert.match(read('src/pages/privacy.astro'), /getEntry\('privacy', 'privacy'\)/);
  assert.match(read('src/content.config.ts'), /pattern: 'privacy\.md'/);
  assert.match(read('src/pages/llms.txt.ts'), /url\('\/privacy\/'\)/);
});

test('the privacy page names what is tracked and by whom', () => {
  const privacy = read('content/privacy.md');
  for (const fact of [
    'no cookies',
    'no analytics',
    'local storage',
    'Cloudflare Workers',
    'Cloudflare Privacy Policy',
    'GitHub Pages',
    'GitHub Privacy Statement',
    'Prompt bar',
    'robots.txt',
  ]) {
    assert.ok(privacy.toLowerCase().includes(fact.toLowerCase()), `missing ${fact}`);
  }
});

test('the policy page names the search practices it refuses', () => {
  const privacy = read('content/privacy.md');
  for (const practice of ['cloaking', 'keyword stuffing', 'doorway pages', 'link schemes']) {
    assert.ok(privacy.toLowerCase().includes(practice), `missing ${practice}`);
  }
});
