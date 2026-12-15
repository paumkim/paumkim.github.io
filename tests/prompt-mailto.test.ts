import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The no-JS mail fallback must live on the send button's `formaction`, never
// on the form's `action`: on an HTTPS page Chrome logs a mailto form action as
// mixed content, which fails Lighthouse's Best Practices (is-on-https and
// inspector-issues). The button keeps the fallback for plain HTML.

const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);

test('the form never carries a mailto action', () => {
  const formTag = bar.match(/<form[\s\S]*?>/)?.[0] ?? '';
  assert.doesNotMatch(formTag, /\saction=\{`mailto:/);
  assert.doesNotMatch(formTag, /\saction="mailto:/);
  assert.doesNotMatch(bar, /\saction=\{`mailto:/);
});

test('the send button keeps the prefilled mail fallback', () => {
  assert.match(bar, /formaction=\{`mailto:\$\{email\}\?subject=/);
});
