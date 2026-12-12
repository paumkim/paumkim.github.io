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
  assert.match(result.text, /open to job and client opportunities/i);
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

test('ignores stop words that appear in many intents', () => {
  const result = answer('what about you');
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim|automation engineer/i);
});
