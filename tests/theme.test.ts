import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Light and dark are designed together: both themes must define the same
// tokens and clear the readability floors on the surfaces text sits on.
// Floors: ink on paper >= 7:1; muted (gray) text >= 4.5:1;
// structural borders (rule-strong) >= 3:1; hairlines (rule) >= 2:1.

const css = readFileSync(new URL('../src/shared/styles/global.css', import.meta.url), 'utf8');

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

const themes = {
  light: vars(block(':root {')),
  dark: vars(block(':root[data-theme="dark"] {')),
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
  assert.deepEqual([...themes.light.keys()].sort(), [...themes.dark.keys()].sort());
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

