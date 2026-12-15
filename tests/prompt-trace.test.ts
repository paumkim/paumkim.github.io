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
  assert.deepEqual(titles, [
    'Read the prompt',
    'Matched the site content',
    'Assembled the reply',
    'Attached the project page',
  ]);
  assert.match(result.steps[1].detail ?? '', /intent “project-goal-loop”/);
  assert.match(result.steps[2].detail ?? '', /fact/);
  assert.match(result.steps[3].detail ?? '', /\/work\/goal-loop\//);
});

test('the trace records a theme request as a change, not a search', () => {
  const result = converse('make it dark mode', [], { theme: 'light' });
  assert.deepEqual(result.steps.map((step) => step.title), [
    'Read the prompt',
    'Recognized a theme request',
  ]);
  assert.match(result.steps[1].detail ?? '', /light → dark/);
  assert.equal(result.tool?.name, 'theme');
  assert.equal(result.tool?.name === 'theme' ? result.tool.theme : undefined, 'dark');
});

test('the trace records the page read, the fallback, and the hedge', () => {
  const page = converse('what is this page about', [], {
    page: { path: '/faq/', title: 'FAQ', description: 'Short answers.' },
  });
  assert.match(page.steps.at(-1)?.detail ?? '', /\/faq\/ · FAQ/);

  const miss = converse('the airspeed of an unladen swallow', [], options);
  assert.equal(miss.fallback, true);
  assert.equal(miss.steps.at(-1)?.title, 'Matched the site content');
  assert.equal(miss.steps.at(-1)?.detail, 'no match');

  const thin = converse('fast', [], options);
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
