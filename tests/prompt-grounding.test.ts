import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { evaluatePolicy, inferAction, inferReward } from '../src/shared/prompt/loop.ts';
import { findOnPage } from '../src/shared/prompt/here.ts';
import { MAX_ENTRIES, toTurns, trimEntries } from '../src/shared/prompt/session.ts';
import type { PromptEntry, Turn } from '../src/shared/prompt/session.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';

/** A page with one site-wide link and one fact stated on the page itself. */
const page = {
  path: '/about/',
  title: 'About',
  description: 'About Pau Kim: personal record and early-career automation work.',
  items: [
    { label: 'YouTube', text: 'YouTube channel (@paukim_ssh)', href: 'https://www.youtube.com/@paukim_ssh', keywords: ['youtube', 'video'] },
    { label: 'full name', text: 'The full name is Pau Kim.', keywords: ['full name', 'name'] },
  ],
};
const script = {
  path: '/about/',
  lines: [
    { id: 'name', origin: 'record', keywords: ['name', 'full name'], text: 'The full name is Pau Kim.' },
  ],
};
const options = {
  ...generated,
  page,
  script,
  links: generated.links,
  topics: generated.topics,
  email: 'paukim.portfolio@gmail.com',
};

test('a new question that reuses a word is not a vote for the last answer', () => {
  const prev: Turn = { index: 0, prompt: 'what is this page about?', reply: 'You are on the About page.', fallback: false };
  // Same word ("page"), different question: neutral, not +1.
  assert.equal(inferReward(prev, 'who post this page?').value, 0);
  // A real follow-up still reads as engagement.
  assert.equal(inferReward(prev, 'tell me more').value, 1);
  // Satisfaction is still explicit.
  assert.equal(inferReward(prev, 'thanks').value, 1);
});

test('a stored action is the evidence the loop replays', () => {
  const turn: Turn = { index: 0, prompt: 'how old is Pau', reply: 'Pau Kim is 30 years old.', fallback: false, action: 'script' };
  const turns: Turn[] = [turn, { index: 1, prompt: 'thanks', reply: 'Welcome.', fallback: false }];
  assert.equal(inferAction(turn, 0, turns), 'script');
  const policy = evaluatePolicy(turns);
  assert.equal(policy.counts.script, 1);
});

test('a conversation longer than the old window keeps growing the policy', () => {
  const pairs = Array.from({ length: 30 }, (_, index) => [
    `question ${index}`,
    `answer ${index}`,
  ]);
  const turns: Turn[] = [];
  for (const [prompt, reply] of pairs) {
    turns.push({ index: turns.length, prompt, reply, fallback: false });
  }
  const policy = evaluatePolicy(turns);
  // Every turn but the last has a next prompt, so experience tracks the
  // transcript instead of freezing at the first screenful.
  assert.equal(policy.experience, turns.length - 1);
  assert.ok(policy.experience > 20);
});

test('trimming never starts a turn with a reply and holds more than ten turns', () => {
  const entries: PromptEntry[] = [];
  for (let turn = 0; turn < 20; turn += 1) {
    entries.push({ role: 'prompt', text: `q${turn}`, turn });
    entries.push({ role: 'trace', text: 'Trace · 1 step', steps: ['step'], turn });
    entries.push({ role: 'reply', text: `a${turn}`, turn, action: 'answer' });
  }
  assert.ok(MAX_ENTRIES >= entries.length);
  const cut = trimEntries(entries, 8);
  assert.equal(cut[0].role, 'prompt');
  assert.ok(toTurns(cut).length >= 2);
});

test('the policy can move the pick between grounded answers', () => {
  const prompt = "what is Pau's full name?";
  // The default is the recited fact. A transcript where recited facts kept
  // missing and content answers held moves the pick to the content answer.
  const history: Turn[] = [
    { index: 0, prompt: 'ask a', reply: 'x', fallback: false, action: 'script' },
    { index: 1, prompt: 'no that is wrong', reply: 'y', fallback: false, action: 'answer' },
    { index: 2, prompt: 'ask b', reply: 'z', fallback: false, action: 'script' },
    { index: 3, prompt: 'still wrong', reply: 'w', fallback: false, action: 'answer' },
    { index: 4, prompt: 'ask c', reply: 'v', fallback: false, action: 'script' },
    { index: 5, prompt: 'wrong', reply: 'u', fallback: false, action: 'answer' },
  ];
  const fresh = converse(prompt, [], options);
  const learned = converse(prompt, history, options);
  assert.equal(fresh.action, 'script');
  assert.equal(learned.action, 'answer');
  assert.ok(learned.steps.some((step) => step.title === 'Ranked the grounded options'));
  assert.match(
    learned.steps.find((step) => step.title === 'Chose action a_t (policy)')?.detail ?? '',
    /^answer/,
  );
});

test('page content outranks a site-wide link when both match', () => {
  const found = findOnPage('is there a name on this page?', page);
  assert.equal(found[0].label, 'full name');
});

test('the agent link resolves from the generated catalog', () => {
  for (const prompt of ['agent link', 'agent view link', 'take me to the agent view link']) {
    const result = converse(prompt, [], options);
    assert.equal(result.href, '/agents/', prompt);
  }
});
