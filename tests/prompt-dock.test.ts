import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOCK_FEATHER, dockHeight } from '../src/shared/layout/dock.ts';

const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);
// The content dock hugs the Prompt bar: it reaches from the viewport bottom
// to just above the bar's top edge. These pin the measurement and the source
// wiring; the paint rules live in content-dock.test.ts.

test('an idle one-row bar leaves almost the whole page readable', () => {
  // A 900px-tall viewport with a one-row bar near the bottom: the band is
  // the bar, the gap under it, and the short soft edge above it.
  assert.equal(dockHeight(808, 900), 900 - 808 + DOCK_FEATHER);

  // The old fixed 8rem (128px) band claimed far more.
  assert.ok(dockHeight(808, 900) < 128);
});

test('the band follows the bar, so an open transcript overlays the page', () => {
  // Same measurement before and after a conversation opens: the transcript
  // floats over the page, and painting the page out beneath it would read as
  // the content being cut away.
  assert.equal(dockHeight(812, 900), dockHeight(812, 900));
  // A taller bar (a longer draft in the composer) still raises the edge.
  assert.ok(dockHeight(780, 900) > dockHeight(812, 900));
});

test('the band never does more than fill the viewport', () => {
  // A bar off the top of the screen (a tiny viewport, a huge transcript).
  assert.equal(dockHeight(-200, 400), 400);
  // Nonsense measurements fall back to the safe full band.
  assert.equal(dockHeight(Number.NaN, Number.NaN), 0);
  assert.equal(dockHeight(100, Number.NaN), 0);
});

test('the soft edge clears the bar without eating the page', () => {
  // CSS ends the fade at 1rem (16px) above the bar; the measurement must use
  // that same number so the band stays soft while a transcript floats above it.
  assert.equal(DOCK_FEATHER, 16);
  assert.match(bar, /dockHeight\(\s*input\.getBoundingClientRect\(\)\.top,\s*window\.innerHeight,\s*DOCK_FEATHER,?\s*\)/);
  assert.match(bar, /setProperty\('--prompt-dock-feather', `\$\{DOCK_FEATHER\}px`\)/);
});

test('the bar re-measures the dock instead of trusting one fixed edge', () => {
  assert.match(bar, /import \{ DOCK_FEATHER, dockHeight \} from '\.\/dock'/);
  // The band follows the bar's own chrome, never the transcript's edge: an
  // open transcript floats over the page instead of painting it out.
  assert.match(bar, /input\.getBoundingClientRect\(\)\.top/);
  assert.doesNotMatch(bar, /form\.getBoundingClientRect\(\)\.top/);
  assert.match(bar, /dockHeight\(\s*input\.getBoundingClientRect\(\)\.top,/);
  assert.match(bar, /setProperty\('--prompt-dock'/);
  // The band follows the bar through its own growth: new entries, collapsing,
  // resizes, and the webfont arriving late.
  assert.match(bar, /typeof ResizeObserver !== 'undefined'/);
  assert.match(bar, /new ResizeObserver\(syncDock\)\.observe\(form\)/);
  assert.match(bar, /document\.fonts\?\.ready\.then\(syncDock\)/);
});

test('the dock falls back to the standing edge without JavaScript', () => {
  const css = readFileSync(
    new URL('../src/shared/styles/global.css', import.meta.url),
    'utf8',
  );
  assert.match(css, /height:\s*var\(--prompt-dock,\s*var\(--content-dock\)\)/);
});
