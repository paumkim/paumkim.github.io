import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../src/shared/prompt/responder.ts';

test('answers a question about identity', () => {
  const result = answer('Who are you?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim/);
});

test('answers a question about goal-loop', () => {
  const result = answer('What is goal-loop?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /workspace/i);
});

test('answers a question about availability', () => {
  const result = answer('Are you open to work?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /open to a junior automation role/i);
});

test('answers a question about contact', () => {
  const result = answer('How do I reach you?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('falls back to email for unknown prompts', () => {
  const result = answer('What is the airspeed of an unladen swallow?');
  assert.equal(result.fallback, true);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('answers a question about early-access model testing', () => {
  const result = answer('Can I give you early access to a model to test?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /early-access model testing|high-volume model testing/i);
});

test('answers a question about how models are chosen', () => {
  const result = answer('How do you choose models?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /cheap|script first/i);
});

test('answers a question about the lucid loop', () => {
  const result = answer('Tell me about the lucid loop');
  assert.equal(result.fallback, false);
  assert.match(result.text, /lucid loop/i);
});

test('ignores stop words that appear in many intents', () => {
  const result = answer('what about you');
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim|automation engineer/i);
});

test('a one-letter typo still finds the intent', () => {
  const result = answer('give me emain');
  assert.equal(result.fallback, false);
  assert.equal(result.match?.id, 'contact');
});
