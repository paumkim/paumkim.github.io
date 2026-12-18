import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import type { Turn } from '../src/shared/prompt/session.ts';
const options = { ...generated, links: generated.links, topics: generated.topics };
const history: Turn[] = [
  { index: 0, prompt: 'hi', reply: 'Hello. Ask me about my work, goal-loop, or whether I am open to new projects.', fallback: false, action: 'greet' },
];
test('the state topic follows the matched greeting intent', () => {
  const result = converse('what do you do?', history, options);
  const state = result.steps.find((step) => step.title === 'Observed state s_t')?.detail ?? '';
  assert.match(state, /previous action=greet/);
  const first = converse('hi', [], options);
  const firstState = first.steps.find((step) => step.title === 'Observed state s_t')?.detail ?? '';
  assert.match(firstState, /topic="hello"/);
  assert.doesNotMatch(firstState, /topic="hi"/);
});
test('the trace uses singular counts and names the unobserved action priors', () => {
  const result = converse('what do you do?', history, options);
  const read = result.steps.find((step) => step.title === 'Read the prompt')?.detail ?? '';
  assert.match(read, /1 earlier turn\)/);
  assert.doesNotMatch(read, /1 earlier turns/);
  const first = converse('hi', [], options);
  const firstRead = first.steps.find((step) => step.title === 'Read the prompt')?.detail ?? '';
  assert.match(firstRead, /first turn in session/);
  const policy = result.steps.find((step) => step.title === 'Policy π(a|s)')?.detail ?? '';
  assert.match(policy, /^1 transition,/);
  assert.doesNotMatch(policy, /^1 transitions/);
  assert.match(policy, /unobserved priors \{answer:0\.60, fallback:0\.10\}/);
});
test('the delayed reward line names the previous action without changing the r_t convention', () => {
  const result = converse('what do you do?', history, options);
  const reward = result.steps.find((step) => step.title === 'Observed delayed reward r_t')?.detail ?? '';
  assert.match(reward, /^0 \(user moved to a new topic\) for the previous action greet/);
  const matched = result.steps.find((step) => step.title === 'Matched the site content')?.detail ?? '';
  assert.match(matched, /score: 2, exact phrase match/);
});
