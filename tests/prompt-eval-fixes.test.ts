import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

// Findings from a 24-message multi-turn eval: a continuation that quoted the
// last request instead of the last subject, "tell me more" dead-ending after
// a recall, a link request scored as topic abandonment, and a contact
// question answered with every channel instead of the one it named.

const options = { ...generated, links: generated.links, topics: generated.topics };

function transcript(...pairs: [string, string][]): Turn[] {
  return pairs.map(([prompt, reply], index) => ({ index, prompt, reply, fallback: false }));
}

test('a continuation names the last subject, not the last request', () => {
  const history = transcript(
    ['what is goal-loop?', 'A workspace generator.'],
    ['give me the link', 'Here it is: goal-loop.'],
  );
  const result = converse('what about model lab?', history, options);
  assert.doesNotMatch(result.text, /^On “give me the link”/);
  assert.match(result.text, /^On “what is goal-loop\?”/);
});

test('tell me more after a recall expands onto the recalled question', () => {
  const history = transcript(
    ['what is goal-loop?', 'Workspace generator that turns a spec into a bounded task loop.'],
    ['what was my first question?', 'You asked: “what is goal-loop?”\n\nI answered: Workspace generator.'],
  );
  const result = converse('tell me more', history, options);
  assert.equal(result.fallback, false);
  assert.equal(result.action, 'follow-up');
  assert.doesNotMatch(result.text, /did not match/);
});

test('tell me more after a repeat expands onto the repeated subject', () => {
  const history = transcript(
    ['are you open to work?', 'Yes. I am open to a junior automation role.'],
    ['repeat that', 'You asked: “are you open to work?”\n\nI answered: Yes.'],
  );
  const result = converse('tell me more', history, options);
  assert.equal(result.fallback, false);
  assert.match(result.text, /role|early-career|pilot|testing/i);
});

test('a link request after an answer is engagement, not topic abandonment', () => {
  const history = transcript(['what is model lab?', 'Many models tested on real tasks.']);
  const result = converse('where can I read more?', history, options);
  const reward =
    result.steps.find((step) => step.title === 'Observed delayed reward r_t')?.detail ?? '';
  assert.match(reward, /^\+1 \(user followed up for a link/);
  // The state topic is the subject it continues, not a fresh keyword match.
  const state = result.steps.find((step) => step.title === 'Observed state s_t')?.detail ?? '';
  assert.match(state, /topic="project-model-lab"/);
});

test('a contact question that names one channel answers with that channel', () => {
  const email = converse('email please', [], options);
  assert.match(email.text, /^Email: paukim\.portfolio@gmail\.com\./);
  assert.doesNotMatch(email.text, /GitHub/);
  const github = converse('what is your github?', [], options);
  assert.match(github.text, /^GitHub: /);
  assert.doesNotMatch(github.text, /Email is best/);
  // Naming no channel keeps the complete answer.
  const both = converse('how do I reach you?', [], options);
  assert.match(both.text, /Email is best/);
  assert.match(both.text, /GitHub/);
});
