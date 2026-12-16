import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The Prompt bar should collapse on a click outside and reopen with its
// history intact. These source assertions pin the wiring that makes that
// work; the storage rules live in prompt-session.test.ts.

const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);
const css = readFileSync(
  new URL('../src/shared/styles/global.css', import.meta.url),
  'utf8',
);
const tokens = readFileSync(new URL('../design/tokens.css', import.meta.url), 'utf8');

test('the toggle controls the transcript and starts hidden', () => {
  assert.match(bar, /id="prompt-transcript"/);
  assert.match(
    bar,
    /data-prompt-toggle\s+aria-expanded="true"\s+aria-controls="prompt-transcript"\s+aria-label="Hide conversation"\s+hidden/,
  );
  assert.match(bar, /data-prompt-toggle-label/);
});

test('a click outside folds the conversation, a click inside opens it', () => {
  assert.match(bar, /document\.addEventListener\('click'/);
  assert.match(bar, /form\.contains\(event\.target\)/);
  assert.match(bar, /form\.addEventListener\('click'/);
  assert.match(bar, /form\.addEventListener\('focusin'/);
  assert.match(bar, /form\.toggleAttribute\('data-collapsed', next\)/);
});

test('a click on bar text keeps the selection instead of focusing the field', () => {
  // Selecting transcript text and clicking it must not move focus into the
  // textarea: the copy shortcut follows focus, not the highlight.
  assert.match(bar, /const selection = window\.getSelection\(\)/);
  assert.match(bar, /if \(selection && !selection\.isCollapsed\) return/);
  assert.match(bar, /target\.closest\('\[data-prompt-transcript\]'\)\) return/);
});

test('collapsed styles hide the transcript and chips, not the input', () => {
  assert.match(bar, /\.prompt-bar\[data-collapsed\] \.prompt-transcript/);
  assert.match(bar, /\.prompt-bar\[data-collapsed\] \.prompt-reveal-starters/);
  assert.doesNotMatch(bar, /\.prompt-bar\[data-collapsed\] \.prompt-session/);
});

test('the transcript is sized for reading, not a clamped peek', () => {
  assert.match(bar, /max-height: min\(24rem, 60vh\)/);
  assert.match(bar, /font-size: 1\.0625rem/);
});

test('a stored conversation is restored and folded', () => {
  assert.match(bar, /loadEntries\(\)/);
  assert.match(bar, /addEntry\(entry, \{ persist: false, scroll: false \}\)/);
  assert.match(bar, /if \(entries\.length > 0\) setCollapsed\(true\)/);
  assert.match(bar, /saveEntries\(entries\)/);
});

test('the bar docks over the page without reflowing it', () => {
  assert.match(bar, /position: fixed/);
  assert.match(bar, /z-index: 20/);
  assert.match(bar, /min\(100%, var\(--prompt-measure\)\)/);
  assert.match(tokens, /--prompt-measure:\s*44rem;/);
  // Defined once, at the base width: no breakpoint may widen it with the shell.
  assert.equal(tokens.match(/--prompt-measure:/g)?.length, 1);
  assert.doesNotMatch(bar, /min\(100%, var\(--measure\)\)/);
  assert.match(bar, /2 \* clamp\(1\.25rem, 4vw, 1\.5rem\)/);
  assert.match(css, /padding-bottom: 8rem/);
});

test('an idle dock stays one row until the reader engages', () => {
  assert.match(bar, /data-active/);
  assert.match(
    bar,
    /\.prompt-bar:not\(:focus-within\):not\(\[data-active\]\) \.prompt-reveal-starters/,
  );
});

test('starters are one labeled row that leaves once the conversation starts', () => {
  // One quiet group under a label, not five full-sentence chips stacked.
  assert.match(bar, /class="prompt-starters-label"[^>]*>Start with</);
  assert.match(bar, /role="group" aria-labelledby="prompt-starters"/);
  assert.equal(bar.match(/class="prompt-suggestion"/g)?.length, 6);
  // Each chip keeps the full question for the ask, and a short face.
  assert.match(bar, /data-prompt-suggestion="What is this page about\?"/);
  assert.match(bar, /aria-label="Ask: What is this page about\?"/);
  // A conversation hides them; they are for starting, not for clutter.
  assert.match(bar, /\.prompt-bar\[data-active\] \.prompt-reveal-starters/);
});
