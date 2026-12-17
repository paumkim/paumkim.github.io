import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The content dock: the bottom edge of the page content. Everything that
// passes under the fixed Prompt bar ends there instead of showing through it.
// The footer is a signature and the bar is a dock, so neither counts as
// content; the page itself must not read through the dock in any direction.

const css = readFileSync(
  new URL('../src/shared/styles/global.css', import.meta.url),
  'utf8',
);

const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);

const dockBlock = css.match(/([^}\n]*\n)?[^{}]*body::after\s*\{[^}]*\}/)?.[0] ?? '';

test('the dock edge is one token, used by the sweep', () => {
  assert.match(css, /--content-dock:\s*[\d.]+rem/);
  // The band reads the bar's measured edge and falls back to the standing
  // token (no JavaScript), never to a hardcoded length.
  assert.match(dockBlock, /height:\s*var\(--prompt-dock,\s*var\(--content-dock\)\)/);
});

test('the dock paints the page color, not a themed surface', () => {
  assert.match(dockBlock, /position:\s*fixed/);
  assert.match(dockBlock, /background:\s*var\(--paper\)/);
  // The gradient uses the same paper token, so light and dark follow the theme.
  assert.match(dockBlock, /color-mix\(in srgb, var\(--paper\)/);
  // The ramp reaches full paper before the bar, so nothing but the bar's own
  // shadow can sit on a half-transparent band.
  assert.match(dockBlock, /var\(--paper\) \d+%/);
});

test('the dock layers over content but under the Prompt bar', () => {
  const dockZ = Number(dockBlock.match(/z-index:\s*(\d+)/)?.[1] ?? '0');
  const barZ = Number(
    bar.match(/\.prompt-bar\s*\{[^}]*z-index:\s*(\d+)/s)?.[1] ?? '0',
  );
  assert.ok(dockZ > 0, 'the dock needs its own layer above page content');
  assert.ok(dockZ < barZ, 'the dock must not cover the Prompt bar');
});

test('the dock never swallows a click', () => {
  assert.match(dockBlock, /pointer-events:\s*none/);
});

test('the dock is screen-only', () => {
  const print = css.slice(css.indexOf('@media print'));
  assert.match(print, /body::after\s*\{\s*display:\s*none/);
});

test('the page keeps its end clearance below the dock', () => {
  assert.match(css, /\.shell\s*\{[^}]*padding-bottom:\s*8rem/s);
  assert.doesNotMatch(css, /\.shell\s*\{[^}]*padding-bottom:\s*var\(--content-dock\)/s);
});
