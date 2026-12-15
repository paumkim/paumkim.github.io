import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acknowledgement, acknowledgementReply } from '../src/shared/prompt/acknowledge.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import { rankIntents } from '../src/shared/prompt/responder.ts';

// A bare yes/no reply has no subject of its own. These tests pin both sides:
// the answer words are read as an answer, and any real subject after them
// keeps its own path (a privacy question stays a privacy question).

const knowledge = { intents: generated.intents, topics: generated.topics };

test('the answer words name their polarity', () => {
  const cases: [string, string][] = [
    ['yes', 'yes'],
    ['yeah', 'yes'],
    ['yep', 'yes'],
    ['sure', 'yes'],
    ['ok', 'yes'],
    ['yes please', 'yes'],
    ['no', 'no'],
    ['nope', 'no'],
    ['nah', 'no'],
    ['no thanks', 'no'],
    ['maybe', 'maybe'],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(acknowledgement(prompt), expected, prompt);
  }
});

test('a prompt with a subject is not an answer', () => {
  for (const prompt of [
    '',
    'no cookies',
    'no dark mode',
    'yes and what time is it',
    'ok how old is Pau',
    'sure, give me the goal-loop link',
    'no way to reach you',
  ]) {
    assert.equal(acknowledgement(prompt), null, prompt);
  }
});

test('a bare yes no without and is not read as one answer', () => {
  assert.equal(acknowledgement('yes no'), null);
});

test('a short reply idiom keeps its meaning', () => {
  const cases: [string, string][] = [
    ['no way', 'no'],
    ['no way, thanks', 'no'],
    ['not really', 'no'],
    ['yes and no', 'maybe'],
    ['kind of', 'maybe'],
    ['of course', 'yes'],
    ['for sure', 'yes'],
    ['sure thing', 'yes'],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(acknowledgement(prompt), expected, prompt);
  }
});

test('a short word is not evidence for a longer keyword', () => {
  // "no" must not stand in for "nothing": a prefix hit needs three shared
  // letters, while "site" for "sitemap" stays a real one.
  assert.equal(
    rankIntents('no way', knowledge).some((match) => match.intent.id.startsWith('privacy')),
    false,
  );
  assert.equal(
    rankIntents('nothing', knowledge)[0]?.intent.id.startsWith('privacy'),
    true,
  );
});

test('each polarity gets one short honest line', () => {
  assert.match(acknowledgementReply('yes'), /ask me/i);
  assert.match(acknowledgementReply('no'), /transcript|clear/i);
  assert.match(acknowledgementReply('maybe'), /ready|rush/i);
});

test('"no" is a reply, not the privacy page', () => {
  const result = converse('no', [], knowledge);
  assert.equal(result.fallback, false);
  assert.doesNotMatch(result.text, /cookies|analytics|hosting|trackers/i);
  assert.match(result.text, /transcript|clear/i);
  assert.ok(result.steps.some((step) => step.title === 'Read a yes/no reply'));
});

test('"yes" is a reply, not a cold fallback', () => {
  const result = converse('yes', [], knowledge);
  assert.equal(result.fallback, false);
  assert.doesNotMatch(result.text, /I only know what is written/i);
});

test('"no way" and "yes and no" are replies, not the privacy page', () => {
  for (const prompt of ['no way', 'yes and no']) {
    const result = converse(prompt, [], knowledge);
    assert.equal(result.fallback, false, prompt);
    assert.doesNotMatch(result.text, /cookies|analytics|hosting|trackers/i, prompt);
  }
});

test('a real question that starts with no keeps its answer', () => {
  const privacy = converse('no cookies', [], knowledge);
  // The fallback echoes the prompt, so /cookies/ alone would pass on it.
  assert.equal(privacy.fallback, false);
  assert.match(privacy.match?.id ?? '', /^privacy/);
  assert.match(privacy.text, /cookies/i);
});

test('plain thanks is still thanks', () => {
  const thanks = converse('thanks', [], knowledge);
  assert.match(thanks.text, /welcome/i);
});
