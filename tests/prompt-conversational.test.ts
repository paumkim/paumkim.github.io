import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { smallTalk } from '../src/shared/prompt/compose.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';

// Everyday conversational moves the bar can say on its own. It does not
// invent sentences: each of these is an authored line, and a prompt it has no
// line for still falls through to the content match or the fallback.

const options = { ...generated, links: generated.links, topics: generated.topics };

const cases: [string, RegExp][] = [
  ["that's not what i meant", /missed/i],
  ['can\'t you just tell me?', /what would you like to know/i],
  ['nice to meet you', /nice to meet you too/i],
  ['haha', /glad you are enjoying it/i],
  ['lol', /glad you are enjoying it/i],
  ['tell me a joke', /infinite loops/i],
  ['do you sleep?', /do not sleep/i],
  ['do you dream?', /do not dream/i],
  ['can you speak other languages?', /english only/i],
  ['do you like music?', /no.*tastes|tastes to report/i],
];

for (const [prompt, reply] of cases) {
  test(`small talk: ${prompt}`, () => {
    const result = converse(prompt, [], options);
    assert.equal(result.fallback, false);
    assert.equal(result.action, 'smalltalk');
    assert.match(result.text, reply);
  });
}

test('a complaint is not answered with a random content fact', () => {
  const result = converse("that's not what i meant", [], options);
  assert.doesNotMatch(result.text, /models tested/i);
});

test('a work question that mentions a hobby word keeps its own subject', () => {
  const result = converse('do you like working with agents?', [], options);
  assert.doesNotMatch(result.text, /tastes to report/i);
});

test('a hobby word does not hide a separate work subject', () => {
  const result = converse('do you like music and model testing?', [], options);
  assert.equal(result.action, 'answer');
  assert.equal(result.fallback, false);
  assert.doesNotMatch(result.text, /tastes to report/i);
  assert.match(result.text, /model testing|models tested/i);
});

test('the self report still wins over the new lines', () => {
  assert.match(smallTalk('are you a person?') ?? '', /not a person/i);
  assert.match(smallTalk('what can you do?') ?? '', /I answer from what this site says/i);
});
