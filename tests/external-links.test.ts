import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isExternalLink } from '../src/shared/links.ts';

// Every link that leaves the portfolio gets the same treatment: a new tab,
// a safe rel, and the outward icon. The helper decides "leaves the site";
// these cases pin what counts as leaving.

test('absolute http(s) URLs are external', () => {
  assert.equal(isExternalLink('https://github.com/paumkim'), true);
  assert.equal(isExternalLink('http://example.com/'), true);
  assert.equal(isExternalLink('  https://example.com  '), true);
});

test('internal paths, anchors, and mail links stay in place', () => {
  assert.equal(isExternalLink('/work/'), false);
  assert.equal(isExternalLink('/'), false);
  assert.equal(isExternalLink('#starter-work'), false);
  assert.equal(isExternalLink('mailto:paukim.portfolio@gmail.com'), false);
  assert.equal(isExternalLink(undefined), false);
  assert.equal(isExternalLink('https:/broken'), false);
});
