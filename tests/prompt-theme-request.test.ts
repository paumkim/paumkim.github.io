import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveTheme,
  themeGuidance,
  themeRequest,
} from '../src/shared/prompt/theme.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';

// The theme tool is the one prompt that changes the page. These tests pin the
// boundary that matters most: a real request acts, and a look-alike (a
// question, an opinion, a negation, a color that is not the theme) does not.

test('a clear request names the theme', () => {
  const cases: [string, string][] = [
    ['make it dark mode', 'dark'],
    ['please use dark mode for the theme', 'dark'],
    ['switch to light theme', 'light'],
    ['dark mode', 'dark'],
    ['light theme please', 'light'],
    ['can you make the site dark', 'dark'],
    ['make the site dark mode', 'dark'],
    ['go dark', 'dark'],
    ['set the theme to light', 'light'],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(themeRequest(prompt), expected, prompt);
  }
});

test('on and off invert the named mode', () => {
  assert.equal(themeRequest('dark mode on'), 'dark');
  assert.equal(themeRequest('dark mode off'), 'light');
  assert.equal(themeRequest('light theme off'), 'dark');
  assert.equal(themeRequest('turn off dark mode'), 'light');
});

test('a colorless request is a flip, settled against the current theme', () => {
  assert.equal(themeRequest('toggle the theme'), 'toggle');
  assert.equal(themeRequest('change the theme'), 'toggle');
  assert.equal(resolveTheme('toggle', 'light'), 'dark');
  assert.equal(resolveTheme('toggle', 'dark'), 'light');
  assert.equal(resolveTheme('toggle'), 'dark');
  assert.equal(resolveTheme('dark', 'dark'), 'dark');
});

test('questions, opinions, and negations never act', () => {
  for (const prompt of [
    'what is dark mode',
    'how do I change the theme',
    'why is the site light',
    'is dark mode better',
    'I like dark mode',
    'dark mode looks nice',
    'the dark theme is pretty',
    "don't make it dark",
    'not make it dark',
    'cannot make it dark',
    'no dark mode please',
    'what theme is this',
    // A leading auxiliary is a question, not an ask: "should I" is advice
    // wanted, and only "can you" (a polite request) is rescued.
    'should I use dark mode',
    'shall I toggle the theme',
    'may I switch to dark mode',
    'might dark mode be better',
    'must I use dark mode',
    'am I in dark mode',
    'can I use dark mode',
    'could I use dark mode',
    'would a dark theme be nice',
    'will dark mode look good',
  ]) {
    assert.equal(themeRequest(prompt), null, prompt);
  }
});

test('a color word about something else is not a theme request', () => {
  for (const prompt of [
    'make the text light gray',
    'use a dark background',
    'the light border is too faint',
  ]) {
    assert.equal(themeRequest(prompt), null, prompt);
  }
});

test('a color look-alike gets guidance instead of an unrelated answer', () => {
  const result = converse('make the text light gray', [], generated);
  assert.equal(result.tool, undefined);
  assert.match(result.text, /toggle in the header/);
  assert.doesNotMatch(result.text, /robots\.txt/i);
});

test('guidance explains instead of acting, and confirms a negation', () => {
  const question = themeGuidance('what is dark mode', 'light') ?? '';
  assert.match(question, /light mode right now/);
  assert.match(question, /toggle in the header/);
  assert.match(themeGuidance('should I use dark mode', 'light') ?? '', /toggle in the header/);
  assert.match(themeGuidance("don't make it dark", 'light') ?? '', /leave the theme as it is/);
  assert.equal(themeGuidance('what is goal-loop', 'light'), null);
});

test('converse carries the tool alongside the reply', () => {
  const dark = converse('make it dark mode', [], { theme: 'light' });
  assert.deepEqual(dark.tool, { name: 'theme', theme: 'dark' });
  assert.match(dark.text, /Switched to dark mode/);

  const same = converse('make it dark mode', [], { theme: 'dark' });
  assert.deepEqual(same.tool, { name: 'theme', theme: 'dark' });
  assert.match(same.text, /already dark mode/);

  const flip = converse('toggle the theme', [], { theme: 'dark' });
  assert.deepEqual(flip.tool, { name: 'theme', theme: 'light' });

  const question = converse('what is dark mode', [], { theme: 'light' });
  assert.equal(question.tool, undefined);
  assert.equal(question.fallback, false);
  assert.match(question.text, /toggle in the header/);

  // A question with a leading auxiliary is guidance, not a switch.
  const advice = converse('should I use dark mode', [], { theme: 'light' });
  assert.equal(advice.tool, undefined);
  assert.match(advice.text, /toggle in the header/);
});

test('a theme word with on or off gets guidance instead of silence', () => {
  assert.match(themeGuidance('light off', 'dark') ?? '', /switch it with the toggle/);
  assert.match(themeGuidance('light onn', 'dark') ?? '', /use light mode/);
  assert.match(themeGuidance('dark', 'light') ?? '', /light mode right now/);
});

test('a compound that only contains a theme word is not theme guidance', () => {
  assert.equal(themeGuidance('speed of light', 'dark'), null);
  assert.equal(themeGuidance('light year', 'dark'), null);
});
