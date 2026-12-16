import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The idle Prompt bar is a strip: the status foot is reassurance, not an
// action, so it waits for a conversation. A collapsed bar keeps it, because
// that is where "N messages held" and the Open toggle live.

const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);

test('the status foot waits for a conversation', () => {
  assert.match(bar, /class="prompt-reveal prompt-reveal-foot"/);
  assert.match(
    bar,
    /\.prompt-bar:not\(\[data-active\]\):not\(\[data-collapsed\]\) \.prompt-reveal-foot/,
  );
  // Collapsed is exempt: the summary and the Open toggle live in the foot.
  assert.doesNotMatch(bar, /\[data-collapsed\] \.prompt-reveal-foot/);
});

test('the strip still says what it is once it opens', () => {
  assert.match(bar, /role="status"/);
  assert.match(bar, /session ready/);
  assert.match(bar, /local answers · no API calls/);
});

test('the reveal is one motion that respects reduced motion', () => {
  assert.match(bar, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(bar, /grid-template-rows 180ms var\(--ease-out, ease-out\)/);
  assert.match(bar, /grid-template-rows: 0fr/);
  // The old stacked fade is gone: no max-height, padding or delayed
  // visibility transitions left to fight the row animation.
  assert.doesNotMatch(bar, /max-height 160ms/);
  assert.doesNotMatch(bar, /visibility 0s linear/);
});

test('the caption never moves the composer', () => {
  // The foot is a fixed slot: opening, closing, or wrapping the caption
  // clips inside it instead of pushing the bottom-anchored composer around.
  assert.match(bar, /\.prompt-reveal-foot \{\s*height: 1\.75rem;/);
  assert.match(bar, /\.prompt-reveal-clip \{[^}]*overflow: hidden;/);
});

test('focus is a quiet border, not an animated glow', () => {
  // The ring overlay and its transition were extra motion on top of the
  // reveal; focus reads from the composer border color alone.
  assert.match(
    bar,
    /\.prompt-session:focus-within \{\s*border-color: var\(--prompt-line-strong\);/,
  );
  assert.doesNotMatch(bar, /\.prompt-session:focus-within \{[^}]*box-shadow/);
  assert.doesNotMatch(bar, /box-shadow 180ms/);
});

test('a click on the strip chrome engages the field', () => {
  assert.match(bar, /target\.closest\('button, a, input, textarea'\)/);
  assert.match(bar, /input\.focus\(\)/);
});
