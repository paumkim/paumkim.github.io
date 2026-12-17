import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Light and dark are designed together: both themes must define the same
// tokens and clear the readability floors on the surfaces text sits on.
// Floors: ink on paper >= 7:1; muted (gray) text >= 4.5:1;
// structural borders (rule-strong) >= 3:1; hairlines (rule) >= 2:1.

const globalCss = readFileSync(new URL('../src/shared/styles/global.css', import.meta.url), 'utf8');
const tokenCss = readFileSync(new URL('../design/tokens.css', import.meta.url), 'utf8');
// The theme values live in the token sheet, which global.css imports; read
// both so the floors are checked against what actually ships.
const css = `${tokenCss}\n${globalCss}`;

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
 * Every theme token a block declares, mapped to the token it aliases, or to
 * null when it carries a literal color. A token may be an alias (`--prompt-muted:
 * var(--gray)`) so one palette drives the page and the bar; the dark block then
 * only overrides the token the alias points at.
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
  light: vars(block(':root {')),
  dark: vars(block(':root[data-theme="dark"] {')),
};
const declaredThemes = {
  light: declared(block(':root {')),
  dark: declared(block(':root[data-theme="dark"] {')),
};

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

function value(theme: Map<string, string>, name: string): string {
  const found = theme.get(name);
  assert.ok(found, `missing --${name}`);
  return found;
}

test('light and dark define the same theme tokens', () => {
  // Every token the light theme declares is either overridden by dark or an
  // alias to a token dark overrides, so a token can never exist in one theme
  // and fall back to nothing in the other.
  const unresolved = [...declaredThemes.light.entries()]
    .filter(([name, alias]) => !declaredThemes.dark.has(alias ?? name))
    .map(([name]) => name);
  assert.deepEqual(unresolved, [], 'tokens light declares that dark never settles');
  const extra = [...declaredThemes.dark.keys()].filter(
    (name) => !declaredThemes.light.has(name),
  );
  assert.deepEqual(extra, [], 'tokens only dark declares');
  // The colors themselves still differ where they should.
  assert.notEqual(themes.light.get('paper'), themes.dark.get('paper'));
});

for (const [themeName, theme] of Object.entries(themes)) {
  const paper = value(theme, 'paper');
  const ink = value(theme, 'ink');
  const backgrounds = ['paper', 'surface', 'surface-2'].map((name) => value(theme, name));

  test(`${themeName}: ink and muted text pass their floors on every surface`, () => {
    assert.ok(contrast(ink, paper) >= 7, 'ink on paper >= 7:1');
    for (const bg of backgrounds) {
      assert.ok(contrast(ink, bg) >= 7, `ink on ${bg} >= 7:1`);
      assert.ok(contrast(value(theme, 'gray'), bg) >= 4.5, `gray on ${bg} >= 4.5:1`);
    }
    assert.ok(
      contrast(ink, value(theme, 'selection')) >= 4.5,
      'ink on selection >= 4.5:1',
    );
  });

  test(`${themeName}: structural borders >= 3:1, hairlines >= 2:1 on paper`, () => {
    assert.ok(contrast(value(theme, 'rule-strong'), paper) >= 3, 'rule-strong on paper');
    assert.ok(contrast(value(theme, 'rule'), paper) >= 2, 'rule on paper');
  });
}

test('desktop viewports widen the shell past the base reading measure', () => {
  const base = /--measure:\s*([\d.]+)rem;/.exec(block(':root {'))?.[1];
  assert.ok(base, 'base --measure defined');
  const steps = [
    ...css.matchAll(/@media \(min-width: ([\d.]+)rem\) \{\s+:root \{\s+--measure: ([\d.]+)rem;/g),
  ].map((m) => ({ at: Number(m[1]), measure: Number(m[2]) }));
  assert.equal(steps.length, 2, 'two desktop widening steps');
  let previous = Number(base);
  for (const step of steps) {
    assert.ok(step.measure > previous, `measure widens at ${step.at}rem`);
    previous = step.measure;
  }
});


test('the token sheet is the single source of theme values', () => {
  assert.match(globalCss, /@import\s+url\(["']\.\.\/\.\.\/\.\.\/design\/tokens\.css["']\)/);
  // No theme token is redefined in the stylesheet: print is the one override.
  const beforePrint = globalCss.slice(0, globalCss.indexOf('@media print'));
  assert.doesNotMatch(
    beforePrint,
    /--(?:paper|surface|surface-2|ink|gray|rule|rule-strong|selection|measure|prompt-[a-z-]+|radius-[a-z]+)\s*:/,
  );
});

test('print overrides only tokens the sheet defines', () => {
  const print = globalCss.slice(globalCss.indexOf('@media print'));
  const defined = new Set([
    ...declared(block(':root {')).keys(),
    ...declared(block(':root[data-theme="dark"] {')).keys(),
  ]);
  for (const name of vars(print).keys()) {
    assert.ok(defined.has(name), `print defines --${name}, which the token sheet does not`);
  }
});
