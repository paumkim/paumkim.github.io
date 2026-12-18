import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import type { Turn } from '../src/shared/prompt/session.ts';
import { isFollowUp } from '../src/shared/prompt/memory.ts';
const options = { ...generated, links: generated.links, topics: generated.topics };
function turns(...pairs: [string, string, boolean?][]): Turn[] {
  return pairs.map(([prompt, reply, fallback], index) => ({
    index,
    prompt,
    reply,
    fallback: Boolean(fallback),
  }));
}
function titles(result: { steps: { title: string }[] }): string[] {
  return result.steps.map((step) => step.title);
}
test('a complete question made of filler words is answered, not treated as a follow-up', () => {
  const result = converse('what do you do?', turns(['hi', 'Hello.']), options);
  assert.equal(result.fallback, false);
  assert.equal(result.action, 'answer');
  assert.doesNotMatch(result.text, /^Hello\./);
  assert.match(result.text, /agents|task loop|project rules/i);
  assert.equal(titles(result).includes('Expanded the follow-up'), false);
  // The same prompt is also a whole question after another subject.
  const again = converse('who are you?', turns(['what is goal-loop?', 'A workspace generator.']), options);
  assert.equal(again.action, 'answer');
  assert.match(again.text, /Pau Kim/);
});
test('show the steps after a calculation explains that calculation', () => {
  const history = turns(['what is 2+2?', '2 + 2 = 4']);
  const result = converse('show the steps', history, options);
  assert.equal(result.fallback, false);
  assert.equal(result.action, 'calc');
  assert.match(result.text, /2 \+ 2\n= 4/);
});
test('a theme request keeps its own topic instead of matching model choice', () => {
  const result = converse('make it dark mode', [], options);
  const state = result.steps.find((step) => step.title === 'Observed state s_t')?.detail ?? '';
  assert.match(state, /topic="dark mode"/);
  assert.doesNotMatch(state, /model-choice/);
  assert.deepEqual(result.tool, { name: 'theme', theme: 'dark' });
});
test('repeating a project question keeps the project page link', () => {
  const first = converse('what is goal-loop?', [], options);
  const history: Turn[] = [
    { index: 0, prompt: 'what is goal-loop?', reply: first.text, fallback: false, action: first.action },
  ];
  const again = converse('what is goal-loop?', history, options);
  assert.match(again.text, /^More on that: /);
  assert.equal(again.href, '/work/goal-loop/');
  assert.ok(titles(again).includes('Attached the project page'));
});
test('a bare link request follows the topic words of the last answer', () => {
  const history = turns(['how do you choose models?', 'I choose by task role and cost.']);
  const result = converse('give me the link', history, options);
  assert.equal(result.action, 'link');
  assert.equal(result.href, '/work/model-lab/');
});
test('read more resolves to the page the previous answer named', () => {
  const history = turns(['what is model lab?', 'Many models tested on the same real tasks.']);
  const result = converse('where can I read more?', history, options);
  assert.equal(result.action, 'link');
  assert.equal(result.href, '/work/model-lab/');
  assert.match(result.text, /Model Lab/);
});
test('a follow-up adds a different fact instead of repeating the last answer', () => {
  const first = converse('what is the lucid loop?', [], options);
  const history: Turn[] = [
    { index: 0, prompt: 'what is the lucid loop?', reply: first.text, fallback: false, action: first.action },
  ];
  const more = converse('tell me more', history, options);
  assert.notEqual(more.text, first.text);
  assert.match(more.text, /lucid loop/i);
});
test('a model-name question is self talk, not a site fallback', () => {
  const result = converse('are you chatgpt?', [], options);
  assert.equal(result.fallback, false);
  assert.equal(result.action, 'smalltalk');
  assert.match(result.text, /not a person|small script/i);
});
test('a greeting is a complete answer and is not scored as a weak reply', () => {
  const result = converse('hi', [], options);
  assert.equal(result.action, 'greet');
  assert.equal(titles(result).includes('Scored the reply'), false);
});
test('a follow-up with no new fact says so instead of repeating itself', () => {
  const history = turns(['are you open to work?', 'Yes. I am early-career and open to a junior automation role, small pilot projects, and authorized early-access model testing. Send me a note with the task and budget and I will reply personally.']);
  const result = converse('tell me more', history, options);
  assert.equal(result.fallback, false);
  assert.doesNotMatch(result.text, /^Yes\./);
  assert.match(result.text, /all the site says/i);
});
test('a direct project question uses the project summary', () => {
  const result = converse('what is goal-loop?', [], options);
  assert.match(result.text, /Workspace generator/i);
});

test('a complete filler question is not engagement with the previous answer', () => {
  assert.equal(isFollowUp('what do you do?'), false);
  assert.equal(isFollowUp('who are you?'), false);
  assert.equal(isFollowUp('tell me more'), true);
  const result = converse('what do you do?', turns(['hi', 'Hello.']), options);
  const reward = result.steps.find((step) => step.title === 'Observed delayed reward r_t')?.detail ?? '';
  assert.match(reward, /^0 \(user moved to a new topic\)/);
  assert.doesNotMatch(reward, /\+1/);
});
