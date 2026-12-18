import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import type { Turn } from '../src/shared/prompt/session.ts';
// Regression tests for the agent-loop audit: canonical topics, causal trace
// order, transparent policy math, and honest reward attribution.
const options = { ...generated, links: generated.links, topics: generated.topics };
function titles(result: { steps: { title: string }[] }): string[] {
  return result.steps.map((step) => step.title);
}
test('the state topic is the canonical intent, not a raw question fragment', () => {
  const first = converse('Tell me about goal-loop', [], options);
  const history: Turn[] = [
    { index: 0, prompt: 'Tell me about goal-loop', reply: first.text, fallback: false, action: first.action },
  ];
  const rephrased = converse('how much do you know about goal-loop?', history, options);
  const state = rephrased.steps.find((step) => step.title === 'Observed state s_t');
  assert.match(state?.detail ?? '', /topic="project-goal-loop"/);
  assert.match(state?.detail ?? '', /topics=1/);
});
test('retrieval runs before scoring and the policy chooses before the page attaches', () => {
  const miss = converse('asdfgh', [], options);
  const missTitles = titles(miss);
  assert.ok(missTitles.indexOf('Matched the site content') < missTitles.indexOf('Scored the reply'));

  const answer = converse('Tell me about goal-loop', [], options);
  const answerTitles = titles(answer);
  assert.equal(answer.href, '/work/goal-loop/');
  assert.ok(answerTitles.indexOf('Matched the site content') < answerTitles.indexOf('Assembled the reply'));
  assert.ok(answerTitles.indexOf('Assembled the reply') < answerTitles.indexOf('Chose action a_t (policy)'));
  assert.ok(answerTitles.indexOf('Chose action a_t (policy)') < answerTitles.indexOf('Attached the project page'));
});
test('the policy line shows the prior, the learned value, and the blended result', () => {
  const history: Turn[] = [
    { index: 0, prompt: 'Tell me about goal-loop', reply: 'A workspace generator.', fallback: false, action: 'answer' },
  ];
  const result = converse('how much do you know about goal-loop?', history, options);
  const policy = result.steps.find((step) => step.title === 'Policy π(a|s)')?.detail ?? '';
  assert.match(policy, /prior 0\.60/);
  assert.match(policy, /learned 0\.00/);
  assert.match(policy, /weight 0\.33/);
  assert.match(policy, /answer:0\.40/);
  const choice = result.steps.find((step) => step.title === 'Chose action a_t (policy)')?.detail ?? '';
  assert.match(choice, /value 0\.40 \(1 observed run, learned 0\.00, prior 0\.60, weight 0\.33\)/);
});
test('the reward belongs to the previous action and the new transition is pending', () => {
  const history: Turn[] = [
    { index: 0, prompt: 'Who are you?', reply: 'Pau Kim.', fallback: false, action: 'answer' },
  ];
  const result = converse('thanks', history, options);
  const reward = result.steps.find((step) => step.title === 'Observed delayed reward r_t')?.detail ?? '';
  assert.match(reward, /\+1/);
  assert.match(reward, /for the previous action answer/);
  const transition = result.steps.find((step) => step.title === 'Transition s_t, a_t -> s_{t+1}')?.detail ?? '';
  assert.match(transition, /reward=pending/);
  assert.doesNotMatch(transition, /reward=(?:[+-]?\d|n\/a)/);
});
test('an attached project link is stored as a link entry and ignored by turns', async () => {
  const { parseEntries, toTurns } = await import('../src/shared/prompt/session.ts');
  const { readFileSync } = await import('node:fs');
  const raw = JSON.stringify([
    { role: 'prompt', text: 'Tell me about goal-loop', turn: 0 },
    { role: 'reply', text: 'A workspace generator.', turn: 0 },
    { role: 'link', text: '/work/goal-loop/', href: '/work/goal-loop/', turn: 0 },
    { role: 'link', text: 'missing href', turn: 1 },
  ]);
  const parsed = parseEntries(raw);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[2].role, 'link');
  assert.equal(parsed[2].href, '/work/goal-loop/');
  const turns = toTurns(parsed);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].reply, 'A workspace generator.');
  const bar = readFileSync(
    new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
    'utf8',
  );
  assert.match(bar, /role: 'link'/);
  assert.match(bar, /entry\.role === 'link'/);
});
