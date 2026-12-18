import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
// A theme switch is one screen leaving light and arriving dark, not a set of
// elements recoloring at their own speed. These pin the two paths that paint
// it (a viewport cross-fade, and the element fallback), the one duration they
// share, and the rule that a switch reaches storage, aria, and paint through a
// single apply, so a click and a prompt request cannot drift apart.
const css = readFileSync(
  new URL('../src/shared/styles/global.css', import.meta.url),
  'utf8',
);
const base = readFileSync(
  new URL('../src/shared/layout/Base.astro', import.meta.url),
  'utf8',
);
const script = base.slice(base.indexOf('const root = document.documentElement;'));
const rootBlock = css.slice(css.indexOf('html {'), css.indexOf('body {'));
const viewTransition = css.slice(
  css.indexOf('::view-transition-old(root)'),
  css.indexOf('@media (prefers-reduced-motion: reduce)'),
);
test('blocked local storage keeps the system dark theme', () => {
  const start = base.indexOf('<script is:inline>') + '<script is:inline>'.length;
  const initialization = base.slice(start, base.indexOf('</script>', start));
  assert.ok(initialization, 'the theme initialization script exists');
  const dataset: Record<string, string> = {};
  runInNewContext(initialization, {
    document: { documentElement: { dataset } },
    localStorage: {
      getItem() {
        throw new Error('storage blocked');
      },
    },
    matchMedia: (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)',
    }),
  });
  assert.equal(dataset.theme, 'dark');
});

test('a supported browser cross-fades the whole viewport, not each element', () => {
  assert.match(script, /document\.startViewTransition\(/);
  // The palette swap happens inside the snapshot callback: the old image is
  // captured first, so the new theme is what fades in under it.
  assert.match(script, /startViewTransition\(\(\)\s*=>\s*apply\(next\)\)/);
  // Both images of the root snapshot are animated: the cross-fade is the
  // screen, not one band of it, so nothing paints the final palette early.
  assert.match(viewTransition, /::view-transition-old\(root\)/);
  assert.match(viewTransition, /::view-transition-new\(root\)/);
});
test('a theme switch reaches paint, storage, and aria through one apply', () => {
  assert.match(script, /const apply = \(next\) => \{/);
  const apply = script.slice(script.indexOf('const apply = (next) => {'));
  const body = apply.slice(0, apply.indexOf('};'));
  assert.match(body, /root\.dataset\.theme = next/);
  assert.match(body, /localStorage\.setItem\('theme', next\)/);
  assert.match(body, /update\(\)/);
  // The viewport path returns before the fallback class, so one switch never
  // fades twice.
  const handler = script.slice(script.indexOf("toggle.addEventListener('click'"));
  assert.match(handler, /startViewTransition\(\(\) => apply\(next\)\);/);
  // The snapshot path returns, so the fallback class never runs on top of it.
  assert.match(
    handler.slice(handler.indexOf('startViewTransition')),
    /\);\s*\n\s*return;/,
  );
  assert.match(handler, /apply\(next\);\s*\n\s*if \(calm\) \{\s*\n\s*root\.classList\.add\('theme-fade'\)/);
});
test('the cross-fade and the element fallback share one duration', () => {
  const duration = /--theme-fade-duration:\s*(\d+)ms/.exec(rootBlock)?.[1];
  assert.ok(duration, 'the stylesheet declares one theme fade duration');
  // The fallback transitions every property it can interpolate at that duration.
  const fallback = css.slice(css.indexOf('.theme-fade,'), css.indexOf('::view-transition-old(root)'));
  assert.equal(
    fallback.match(/var\(--theme-fade-duration\)/g)?.length,
    7,
    'every fallback property reads the one token',
  );
  assert.doesNotMatch(fallback, /\d+ms/);
  // The snapshot pseudo-elements may not inherit the token, so they repeat the
  // same literal; the test keeps the two from drifting.
  assert.match(
    viewTransition,
    new RegExp(`animation-duration:\\s*var\\(--theme-fade-duration,\\s*${duration}ms\\)`),
  );
  // The script waits out the same token instead of a second hardcoded number.
  assert.match(script, /getPropertyValue\('--theme-fade-duration'\)/);
  assert.doesNotMatch(script, /\b\d+\s*ms\b/);
  // A minifier may write the token in seconds (`.28s`), so the script reads
  // both units instead of trusting one.
  assert.match(script, /endsWith\('ms'\)/);
});
test('reduced motion gets the instant swap on both paths', () => {
  assert.match(script, /const calm = !matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  assert.match(script, /if \(calm && typeof document\.startViewTransition === 'function'\)/);
  assert.match(script, /if \(calm\) \{\s*\n\s*root\.classList\.add\('theme-fade'\)/);
  const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduce.slice(0, 300), /::view-transition-old\(root\)/);
  assert.match(reduce.slice(0, 300), /animation:\s*none/);
  // The fallback lives inside the no-preference query, so a still screen never
  // transitions at all.
  const noPreference = css.slice(
    css.indexOf('@media (prefers-reduced-motion: no-preference)'),
    css.indexOf('@media (prefers-reduced-motion: reduce)'),
  );
  assert.match(noPreference, /\.theme-fade,/);
});
