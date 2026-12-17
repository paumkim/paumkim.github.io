import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Guards the prompt session area's readability floors in both themes:
// text (muted, placeholder, status) >= 4.5:1, UI boundaries
// (session/chip/button borders) >= 3:1, strong/focus boundaries
// >= 4.5:1, on every surface the prompt text can sit on.

const globalCss = readFileSync(new URL('../src/shared/styles/global.css', import.meta.url), 'utf8');
const tokenCss = readFileSync(new URL('../design/tokens.css', import.meta.url), 'utf8');
// Theme values live in the token sheet, which global.css imports.
const css = `${tokenCss}\n${globalCss}`;
const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);

function block(selector: string): string {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `missing block ${selector}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('\n}', open);
  assert.notEqual(close, -1, `unterminated block ${selector}`);
  return css.slice(open, close);
}

function vars(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of text.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)) {
    found.set(match[1], match[2]);
  }
  return found;
}
/**
 * Every token the block declares, mapped to the token it aliases, or to null
 * when it carries a literal color. The bar's surfaces and muted text are
 * aliases of the shared palette, so one value drives page and bar.
 */
function declared(text: string): Map<string, string | null> {
  const found = new Map<string, string | null>();
  for (const match of text.matchAll(
    /--([a-z0-9-]+)\s*:\s*(?:var\(\s*--([a-z0-9-]+)\s*\)|#)/g,
  )) {
    found.set(match[1], match[2] ?? null);
  }
  return found;
}

const themes = {
  light: declared(block(':root {')),
  dark: declared(block(':root[data-theme="dark"] {')),
};
const hexes = {
  light: vars(block(':root {')),
  dark: vars(block(':root[data-theme="dark"] {')),
};
/**
 * Follow a token to its value in a theme. A token may be declared there, or
 * only in the light block as an alias (`--prompt-muted: var(--gray)`): the
 * alias is followed within the theme asking, so the dark theme resolves the
 * bar's surfaces through dark's own palette.
 */
function value(themeName: 'light' | 'dark', name: string): string {
  let current = name;
  for (let hop = 0; hop < 4; hop += 1) {
    const home = themes[themeName].has(current) ? themeName : 'light';
    const alias = themes[home].get(current);
    if (alias === undefined) break;
    if (alias) {
      current = alias;
      continue;
    }
    const hex = hexes[home].get(current);
    if (hex) return hex;
    break;
  }
  return assert.fail(`missing or circular --${name}`);
}

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  const rgb = [0, 2, 4].map((i) => {
    const channel = parseInt(full.slice(1 + i, 3 + i), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const themeName of ['light', 'dark'] as const) {
  const ink = value(themeName, 'ink');
  const surfaces = ['paper', 'prompt-surface', 'prompt-surface-2'].map((name) =>
    value(themeName, name),
  );

  test(`${themeName}: prompt text and ink pass 4.5:1 on every prompt surface`, () => {
    for (const surface of surfaces) {
      assert.ok(
        contrast(value(themeName, 'prompt-muted'), surface) >= 4.5,
        `prompt-muted on ${surface}`,
      );
      assert.ok(contrast(ink, surface) >= 4.5, `ink on ${surface}`);
    }
  });

  test(`${themeName}: prompt borders pass 3:1, strong borders 4.5:1`, () => {
    for (const surface of surfaces) {
      assert.ok(
        contrast(value(themeName, 'prompt-line'), surface) >= 3,
        `prompt-line on ${surface}`,
      );
      assert.ok(
        contrast(value(themeName, 'prompt-line-strong'), surface) >= 4.5,
        `prompt-line-strong on ${surface}`,
      );
    }
  });
}

test('prompt bar uses the prompt theme vars, not the faint generic ones', () => {
  const style = bar.slice(bar.indexOf('<style>'));
  assert.match(style, /var\(--prompt-surface\)/);
  assert.match(style, /var\(--prompt-muted\)/);
  assert.match(style, /var\(--prompt-line\)/);
  assert.doesNotMatch(style, /var\(--rule\)/);
  assert.doesNotMatch(style, /var\(--gray\)/);
  // No opacity fade on the disabled Send button: muted at full strength.
  assert.doesNotMatch(style, /\.prompt-send:disabled[^}]*opacity/);
});

test('prompt bar is solid opaque surfaces, with no blur or edge scrim', () => {
  const style = bar.slice(bar.indexOf('<style>'));
  // The composer and transcript paint the solid prompt surface, full strength.
  assert.match(style, /\.prompt-session \{[^}]*background:\s*var\(--prompt-surface\);/);
  assert.match(style, /\.prompt-transcript \{[^}]*background:\s*var\(--prompt-surface\);/);
  // No frost: the backdrop blur smeared the scrolling page and the scrim
  // gradient snapped to the new theme's paper mid-cross-fade, leaving a
  // harsh band over the still-fading page. Both stay out.
  assert.doesNotMatch(style, /backdrop-filter/);
  assert.doesNotMatch(style, /blur\(/);
  assert.doesNotMatch(style, /\.prompt-bar::before/);
  assert.doesNotMatch(style, /color-mix\(in srgb, var\(--prompt-surface\)/);
  assert.doesNotMatch(style, /\.prompt-bar \{[^}]*overflow:\s*hidden/);
});

test('an empty field paints the quiet send before the script runs', () => {
  const style = bar.slice(bar.indexOf('<style>'));
  // The markup has no :disabled attribute (the mail fallback must stay
  // clickable without JS), so the empty look comes from :placeholder-shown:
  // no black flash between first paint and hydration.
  assert.match(
    style,
    /\.prompt-session:has\(\.prompt-input:placeholder-shown\) \.prompt-send \{[^}]*background:\s*var\(--prompt-surface-2\);/,
  );
});

test('runtime transcript entries are styled globally so they actually apply', () => {
  // Entries/mail are created by script and lack Astro's scope attribute;
  // a plain scoped selector would never match them.
  assert.match(bar, /:global\(\.prompt-entry\)/);
  assert.match(bar, /:global\(\.prompt-mail\)/);
});
