import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { personaLines } from '../src/shared/prompt/persona.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';

// The bar's speech is free where it makes no claim: it may say what it is and
// what it cannot have. These lines answer a class of prompts, not one wording,
// and they run late so a grounded answer always wins.

const options = { ...generated, links: generated.links, topics: generated.topics };

const cases: [string, RegExp][] = [
  ['what is your favorite color?', /no tastes or favorites/i],
  ['do you like rainy days?', /no tastes or favorites/i],
  ['do you have a body?', /no body/i],
  ['do you breathe?', /do not breathe/i],
  ['can you learn?', /do not learn between visits/i],
  ['do you remember everything?', /first thing you have asked|do not learn between visits/i],
  ['how old are you?', /no age of my own/i],
  ['what are you doing?', /answering questions about Pau/i],
  ['have a nice day', /thanks, you too/i],
];

for (const [prompt, reply] of cases) {
  test(`persona: ${prompt}`, () => {
    const result = converse(prompt, [], options);
    assert.equal(result.fallback, false);
    assert.match(result.text, reply);
  });
}

test('an inflected form reaches the class it belongs to', () => {
  assert.match(converse('what is sleeping', [], options).text, /do not sleep/);
  assert.match(converse('are you dreaming?', [], options).text, /do not dream/);
  assert.match(converse('did you eat?', [], options).text, /do not eat/);
  assert.match(converse('are you learning?', [], options).text, /do not learn between visits/);
  // None of them falls back to the topic list.
  for (const prompt of ['what is sleeping', 'are you dreaming?', 'did you eat?']) {
    assert.equal(converse(prompt, [], options).fallback, false);
  }
});

test('a compound self-question answers every class it names', () => {
  const body = converse('do you sleep and eat?', [], options);
  assert.match(body.text, /do not sleep or eat/);
  const mixed = converse('do you have a body and can you learn?', [], options);
  assert.match(mixed.text, /no body/i);
  assert.match(mixed.text, /do not learn between visits/i);
  // Three coordinated verbs share one auxiliary.
  const three = converse('do you sleep, eat, and dream?', [], options);
  assert.match(three.text, /do not sleep, eat, or dream/);
});

test('a grounded answer wins over the persona line', () => {
  assert.match(converse('what is goal-loop?', [], options).text, /workspace generator/i);
  assert.equal(converse('where is your github?', [], options).href, 'https://github.com/paumkim');
  // A work question shaped like small talk keeps its content answer.
  assert.match(converse('do you like working with agents?', [], options).text, /agent/i);
  assert.doesNotMatch(converse('do you like working with agents?', [], options).text, /no tastes/i);
});

test('the persona layer only speaks when nothing grounded matched', () => {
  assert.equal(personaLines('what is goal-loop?'), null);
  assert.equal(personaLines('where is your github?'), null);
  assert.notEqual(personaLines('do you have a body?'), null);
});
