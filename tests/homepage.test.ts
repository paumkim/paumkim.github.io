import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The homepage is one calm page: availability, headline, lead, work,
// the routing demo, starter offers. Blocks that repeated those messages
// elsewhere (proof strip, field-note aside, standalone Model Lab section,
// the standalone celebration ribbon) stay removed; their CSS goes with them.

const page = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/shared/styles/global.css', import.meta.url), 'utf8');

test('homepage keeps only the core sections', () => {
  assert.match(page, /Available/);
  assert.match(page, /hero-title/);
  assert.match(page, /Selected work/);
  assert.match(page, /Model Lab notes/);
  assert.ok(page.includes("href={href('/work/model-lab/')}"));
  assert.match(page, /Starter work/);
  assert.match(page, /Email me/);
});

test('homepage has no repeated or decorative blocks', () => {
  assert.doesNotMatch(page, /proof-strip/);
  assert.doesNotMatch(page, /field-note/);
  assert.doesNotMatch(page, /id="model-lab"/);
  assert.doesNotMatch(page, /#model-lab/);
  // One email CTA in the hero; the offers end in a sentence, not a button.
  assert.equal(page.match(/Email me/g)?.length, 1);
  assert.match(page, /offers-bridge/);
});

test('homepage carries the routing demo, the copy-brief action, and offer tags', () => {
  assert.match(page, /RoutingTrace/);
  assert.match(page, /routing-trace/);
  assert.match(page, /Copy Pilot Brief/);
  assert.match(page, /variant="pill"/);
  assert.doesNotMatch(page, /<CelebrationRibbon celebrations=\{celebrations\} \/>/);
  for (const tag of ['EVAL', 'AUDIT', 'PILOT']) {
    assert.match(page, new RegExp(`offer-tag">${tag}<`));
  }
});

test('removed homepage blocks take their CSS with them', () => {
  assert.doesNotMatch(css, /\.proof-strip/);
  assert.doesNotMatch(css, /\.field-note/);
});
