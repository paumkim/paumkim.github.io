import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { countLabel, stepLine } from '../src/shared/prompt/trace.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import { parseEntries, toTurns } from '../src/shared/prompt/session.ts';

// The Trace block shows the decisions converse() actually took: real steps,
// in order, kept out of the transcript. These tests pin that the trace is
// honest (records what ran) and that it never becomes the conversation.

const options = { ...generated, links: generated.links };

test('the trace records the real path for a content match', () => {
  const result = converse('Tell me about goal-loop', [], options);
  const titles = result.steps.map((step) => step.title);
  // The MDP loop is explicit: observe state, choose action by policy, act, transition.
  assert.equal(titles[0], 'Read the prompt');
  assert.ok(titles.includes('Observed state s_t'));
  assert.ok(titles.includes('Chose action a_t (policy)'));
  assert.ok(titles.includes('Matched the site content'));
  assert.ok(titles.includes('Assembled the reply'));
  assert.ok(titles.includes('Attached the project page'));
  assert.ok(titles.includes('Transition s_t, a_t -> s_{t+1}'));
  // Grounded details are still recorded on the action steps.
  const match = result.steps.find((step) => step.title === 'Matched the site content');
  assert.match(match?.detail ?? '', /intent “project-goal-loop”/);
  const assembled = result.steps.find((step) => step.title === 'Assembled the reply');
  assert.match(assembled?.detail ?? '', /fact/);
  const link = result.steps.find((step) => step.title === 'Attached the project page');
  assert.match(link?.detail ?? '', /\/work\/goal-loop\//);
  // The policy choice names the action and its reason.
  const choice = result.steps.find((step) => step.title === 'Chose action a_t (policy)');
  assert.match(choice?.detail ?? '', /answer/);
});

test('the trace records a theme request as a change, not a search', () => {
  const result = converse('make it dark mode', [], { theme: 'light' });
  const titles = result.steps.map((step) => step.title);
  assert.equal(titles[0], 'Read the prompt');
  assert.ok(titles.includes('Observed state s_t'));
  assert.ok(titles.includes('Chose action a_t (policy)'));
  assert.ok(titles.includes('Recognized a theme request'));
  assert.ok(titles.includes('Transition s_t, a_t -> s_{t+1}'));
  const themeStep = result.steps.find((step) => step.title === 'Recognized a theme request');
  assert.match(themeStep?.detail ?? '', /light → dark/);
  assert.equal(result.tool?.name, 'theme');
  assert.equal(result.tool?.name === 'theme' ? result.tool.theme : undefined, 'dark');
});

test('the trace records the page read, the fallback, and the hedge', () => {
  const page = converse('what is this page about', [], {
    page: { path: '/faq/', title: 'FAQ', description: 'Short answers.' },
  });
  const hereStep = page.steps.find((step) => step.title === 'Read the current page');
  assert.match(hereStep?.detail ?? '', /\/faq\/ · FAQ/);

  const miss = converse('the airspeed of an unladen swallow', [], options);
  assert.equal(miss.fallback, true);
  const missStep = miss.steps.find((step) => step.title === 'Matched the site content');
  assert.equal(missStep?.detail, 'no match');

  const thin = converse('lab', [], options);
  assert.ok(thin.steps.some((step) => step.title === 'Hedged the reply'));
});

test('the label counts steps and the line joins title and detail', () => {
  assert.equal(countLabel(1), 'Trace · 1 step');
  assert.equal(countLabel(6), 'Trace · 6 steps');
  assert.equal(stepLine({ title: 'Matched the site content' }), 'Matched the site content');
  assert.equal(
    stepLine({ title: 'Found a link', detail: 'GitHub · https://github.com/paumkim' }),
    'Found a link: GitHub · https://github.com/paumkim',
  );
});

test('trace entries survive storage, are validated, and stay out of the turns', () => {
  const raw = JSON.stringify([
    { role: 'prompt', text: 'Who are you?', turn: 0 },
    { role: 'trace', text: 'Trace · 2 steps', steps: ['Read the prompt', 'Matched'], turn: 0 },
    { role: 'reply', text: 'Pau Kim.', turn: 0 },
    { role: 'trace', text: 'no steps' },
    { role: 'trace', text: 'bad step', steps: [1] },
  ]);
  const parsed = parseEntries(raw);
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed[1].steps, ['Read the prompt', 'Matched']);

  const turns = toTurns(parsed);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].reply, 'Pau Kim.');
});
