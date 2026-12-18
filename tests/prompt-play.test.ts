import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playGuidance, playReply, playRequest } from '../src/shared/prompt/play.ts';
import { converse } from '../src/shared/prompt/conversation.ts';

// Page play is the second prompt tool: a small nostalgic joke that changes
// the page (a lean, one spin) and a reset that undoes it. These tests pin
// the same boundary as the theme tool: a clear ask acts; a question, a
// negation, or an ordinary use of the word does not.

test('a clear ask names the effect', () => {
  const cases: [string, string][] = [
    ['tilt', 'tilt'],
    ['askew', 'tilt'],
    ['make it askew', 'tilt'],
    ['tilt the page', 'tilt'],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(playRequest(prompt), expected, prompt);
  }
});

test('the barrel roll has its classic spellings', () => {
  for (const prompt of ['barrel roll', 'do a barrel roll', 'spin the page', 'give it a 360 degrees spin']) {
    assert.equal(playRequest(prompt), 'roll', prompt);
  }
});

test('reset puts the page back for affirmative requests', () => {
  for (const prompt of ['reset', 'reset the page', 'undo the tilt', 'straighten the page', 'put it back', 'back to normal', 'stop the spin']) {
    assert.equal(playRequest(prompt), 'reset', prompt);
  }
});

test('questions, opinions, negations, and ordinary uses never act', () => {
  for (const prompt of [
    'what is a barrel roll',
    'what does tilt mean',
    'Tell me what a barrel roll is',
    'Can you explain what a barrel roll is?',
    "don't tilt it",
    "don't undo the tilt",
    'not tilt the page',
    'cannot spin the page',
    'do not stop the spin',
    'do you stop the spin?',
    'do you undo the tilt?',
    'no barrel roll please',
    'I like a barrel roll',
    'barrel roll looks fun',
    'the tilt is pretty',
    'roll out the feature',
    'tilt the camera in the photo',
    'how do I spin up a server',
    // A leading auxiliary is a question, not an ask; "can you" is the
    // polite request form and still acts (pinned below).
    'should I tilt the page',
    'shall I barrel roll',
    'may I tilt',
    'might I spin the page',
    'must I tilt',
    'am I tilted',
    'can I barrel roll',
    'could I tilt',
    'would a barrel roll be fun',
    'will a barrel roll work',
  ]) {
    assert.equal(playRequest(prompt), null, prompt);
  }
});

test('a polite ask still works', () => {
  assert.equal(playRequest('can you do a barrel roll'), 'roll');
  assert.equal(playRequest('could you tilt the page please'), 'tilt');
  assert.equal(playRequest('would you do a barrel roll'), 'roll');
  assert.equal(playRequest('will you tilt the page'), 'tilt');
  assert.equal(playRequest('can you stop the spin'), 'reset');
  assert.equal(playRequest('could you undo the tilt'), 'reset');
});

test('mentions get a hint, not an action', () => {
  assert.match(playGuidance('what is a barrel roll?') ?? '', /tilt|barrel roll/);
  assert.match(playGuidance("don't tilt it") ?? '', /reset/);
  assert.equal(playGuidance('how do you choose models'), null);
});

test('converse carries the play tool alongside the reply', () => {
  const tilt = converse('tilt the page');
  assert.deepEqual(tilt.tool, { name: 'play', effect: 'tilt' });
  assert.match(tilt.text, /Tilted the page/);
  assert.ok(tilt.steps.some((step) => /page play/.test(step.title)));

  const reset = converse('reset');
  assert.deepEqual(reset.tool, { name: 'play', effect: 'reset' });

  const negatedReset = converse("don't undo the tilt");
  assert.equal(negatedReset.tool, undefined);

  const questionedReset = converse('do you stop the spin?');
  assert.equal(questionedReset.tool, undefined);

  // A mention is answered without a tool.
  const question = converse('what is a barrel roll?');
  assert.equal(question.tool, undefined);
  assert.match(question.text, /reset/);

  const informational = converse('Can you explain what a barrel roll is?');
  assert.equal(informational.tool, undefined);
  assert.match(informational.text, /reset/);

  const opinion = converse('I like a barrel roll');
  assert.equal(opinion.tool, undefined);
  assert.match(opinion.text, /reset/);
});

test('reduced motion is honored in the reply and in the CSS', () => {
  assert.match(playReply('roll', true), /reduced motion/);
  assert.match(playReply('tilt', true), /reduced motion/);
  assert.equal(playReply('roll'), 'Barrel roll. It puts itself back.');
  assert.equal(playReply('reset', true), 'Straightened the page.');
});

test('reduced motion suppresses motion tools but still allows reset', () => {
  for (const prompt of ['tilt the page', 'barrel roll']) {
    const result = converse(prompt, [], { reducedMotion: true });
    assert.equal(result.tool, undefined, prompt);
    assert.equal(result.action, 'answer', prompt);
    assert.match(result.text, /reduced motion/, prompt);
  }

  const reset = converse('reset', [], { reducedMotion: true });
  assert.deepEqual(reset.tool, { name: 'play', effect: 'reset' });
  assert.equal(reset.action, 'tool');
});

test('reduced motion suppresses a play part in a compound prompt', () => {
  const result = converse('tilt and 2+2', [], { reducedMotion: true });
  assert.equal(result.tool, undefined);
  assert.match(result.text, /reduced motion/);
  assert.match(result.text, /2 \+ 2 = 4/);
});

test('the bar guards both the page attribute and the played status', () => {
  const bar = readFileSync(
    new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
    'utf8',
  );
  assert.match(bar, /const reducedMotion = matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches/);
  assert.match(bar, /if \(reducedMotion && effect !== 'reset'\)/);
  assert.match(bar, /left the page still · reduced motion/);
});

test('an unknown play-like word gets the real triggers, not the generic fallback', () => {
  assert.match(playGuidance('flip') ?? '', /tilt|barrel roll/);
});
