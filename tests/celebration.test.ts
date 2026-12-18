import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isToday } from '../src/features/celebration/celebrations.ts';

// The celebration ribbon shows a line only on its day, decided in the
// reader's browser: the site is static, so a build-time date would be wrong
// the next day. These tests pin the day boundary, that a malformed day never
// matches, and that the feature stays quiet (no popup, no CTA, no storage).

const birthday = { month: 12, day: 20 };

test('a celebration matches its month and day, not the year', () => {
  assert.equal(isToday(new Date(2026, 11, 20), birthday), true);
  assert.equal(isToday(new Date(2027, 11, 20), birthday), true);
});

test('the day before and after do not match', () => {
  assert.equal(isToday(new Date(2026, 11, 19), birthday), false);
  assert.equal(isToday(new Date(2026, 11, 21), birthday), false);
});

test('the month must match too', () => {
  assert.equal(isToday(new Date(2026, 0, 20), birthday), false);
});

test('a day the month does not have never matches', () => {
  // February 30 never comes around.
  assert.equal(isToday(new Date(2026, 1, 28), { month: 2, day: 30 }), false);
});

test('the leap day matches only in a leap year', () => {
  const leapDay = { month: 2, day: 29 };
  assert.equal(isToday(new Date(2028, 1, 29), leapDay), true);
  assert.equal(isToday(new Date(2026, 1, 28), leapDay), false);
});

test('the ribbon stays quiet: no popup, CTA, motion, or storage', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const ribbon = read('../src/features/celebration/CelebrationRibbon.astro');
  const css = read('../src/shared/styles/global.css');
  // The day check runs in the browser against the reader's clock.
  assert.match(ribbon, /new Date\(\)/);
  assert.doesNotMatch(ribbon, /localStorage|sessionStorage|dialog|role="alertdialog"|onclick/);
  // No call to action and no animation of its own.
  assert.doesNotMatch(ribbon, /<a\b|<button\b/);
  assert.doesNotMatch(css, /\.celebration[^}]*animation/s);
});

test('the ribbon reveals only the first line when two celebrations share a day', () => {
  const component = readFileSync(
    new URL('../src/features/celebration/CelebrationRibbon.astro', import.meta.url),
    'utf8',
  );
  const script = component
    .match(/<script>([\s\S]*?)<\/script>/)?.[1]
    .replace(/^\s*import .*$/m, '')
    .replaceAll('<HTMLElement>', '');
  assert.ok(script, 'the ribbon browser script exists');
  const lines = [
    { dataset: { month: '12', day: '20' }, hidden: true },
    { dataset: { month: '12', day: '20' }, hidden: true },
    { dataset: { month: '12', day: '21' }, hidden: true },
  ];
  const ribbon = { hidden: true, querySelectorAll: () => lines };
  runInNewContext(script, {
    document: { querySelector: () => ribbon },
    isToday,
    Date: class extends Date {
      constructor() {
        super(2026, 11, 20);
      }
    },
  });
  assert.equal(lines[0].hidden, false);
  assert.equal(lines[1].hidden, true, 'a second matching entry stays hidden');
  assert.equal(lines[2].hidden, true, 'a different day stays hidden');
  assert.equal(ribbon.hidden, false);
});

test('the home-page pill renders the optional note', () => {
  const component = readFileSync(
    new URL('../src/features/celebration/CelebrationRibbon.astro', import.meta.url),
    'utf8',
  );
  const pill = component.match(/variant === 'pill' \? \(([\s\S]*?)\) : \(/)?.[1];
  assert.ok(pill, 'the pill branch exists');
  assert.match(pill, /\{event\.note && <span class="celebration-note"> \{event\.note\}<\/span>\}/);
});

test('the home-page pill uses a flow-content wrapper', () => {
  const page = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  const status = page.match(/<(p|div) class="hero-status">([\s\S]*?)<\/\1>/);
  assert.ok(status, 'the hero status wrapper exists');
  assert.equal(status[1], 'div', 'the pill must not be nested in a paragraph');
  assert.match(status[2], /<CelebrationRibbon/);
});

test('the celebrations file is the only edit needed to add an event', () => {
  const events = JSON.parse(
    readFileSync(new URL('../content/celebrations.json', import.meta.url), 'utf8'),
  );
  assert.ok(Array.isArray(events));
  for (const event of events) {
    assert.equal(typeof event.id, 'string');
    assert.ok(event.month >= 1 && event.month <= 12);
    assert.ok(event.day >= 1 && event.day <= 31);
    assert.equal(typeof event.title, 'string');
  }
});
