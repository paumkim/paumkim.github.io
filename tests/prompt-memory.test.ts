import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  expandFollowUp,
  isFollowUp,
  isLinkRequest,
  isOrdinalRecall,
  isRecall,
  pickTurn,
  recentTopicPrompt,
  recallAnswer,
  repeatAnswer,
} from '../src/shared/prompt/memory.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

// The assistant should behave like a chat model across a transcript:
// recall what was asked, pick a turn by ordinal, repeat the last exchange,
// and treat a bare "why?" as a follow-up on the previous topic.

const turns: Turn[] = [
  { index: 0, prompt: 'Who are you?', reply: 'Pau Kim.', fallback: false },
  { index: 1, prompt: 'What is goal-loop?', reply: 'A workspace generator.', fallback: false },
  { index: 2, prompt: 'Are you open to work?', reply: 'Yes.', fallback: false },
];

test('recall prompts are recognized', () => {
  assert.equal(isRecall('What have I asked you before?'), true);
  assert.equal(isRecall('recap the conversation'), true);
  assert.equal(isRecall('do you remember what I asked'), true);
  assert.equal(isRecall('What is goal-loop?'), false);
});

test('a recap lists every question in order', () => {
  const text = recallAnswer(turns);
  assert.match(text, /3 things/);
  assert.match(text, /1\. Who are you\?/);
  assert.match(text, /3\. Are you open to work\?/);
});

test('a recap of a long conversation shows the last six and counts the rest', () => {
  const long: Turn[] = Array.from({ length: 9 }, (_, index) => ({
    index,
    prompt: `question ${index + 1}`,
    reply: 'answer',
    fallback: false,
  }));
  const text = recallAnswer(long);
  assert.match(text, /9 things/);
  assert.match(text, /4\. question 4/);
  assert.doesNotMatch(text, /1\. question 1\n/);
});

test('an empty conversation says there is nothing to recall', () => {
  assert.match(recallAnswer([]), /first thing/);
  assert.match(recallAnswer([turns[0]]), /one thing/);
});

test('ordinal recall picks the named turn', () => {
  assert.equal(pickTurn(turns, 'what was my first question?')?.prompt, 'Who are you?');
  assert.equal(pickTurn(turns, 'the second one')?.prompt, 'What is goal-loop?');
  assert.equal(pickTurn(turns, 'question 3')?.prompt, 'Are you open to work?');
  assert.equal(pickTurn(turns, 'the last question')?.prompt, 'Are you open to work?');
  assert.equal(pickTurn(turns, 'the ninth question'), null);
});

test('ordinal recall reads digits and suffixes the recap advertises', () => {
  // The recap tells the reader to say "question 2", so that exact form works.
  assert.equal(pickTurn(turns, 'question 2')?.prompt, 'What is goal-loop?');
  assert.equal(pickTurn(turns, 'the 2nd question')?.prompt, 'What is goal-loop?');
  assert.equal(pickTurn(turns, 'my 3rd one')?.prompt, 'Are you open to work?');
  assert.equal(pickTurn(turns, 'the latest question')?.prompt, 'Are you open to work?');
  assert.equal(isOrdinalRecall('question 2'), true);
  // An ordinal alone is still not a recall: it needs a question word.
  assert.equal(isOrdinalRecall('2'), false);
  assert.equal(pickTurn(turns, '2'), null);
});

test('repeat returns the latest exchange', () => {
  assert.match(repeatAnswer(turns) ?? '', /Are you open to work\?/);
  assert.equal(repeatAnswer([]), null);
});

test('link requests are recognized', () => {
  assert.equal(isLinkRequest('Give me that link'), true);
  assert.equal(isLinkRequest('what is the URL for goal-loop?'), true);
  // A named page is a link request in the idioms a reader uses for it.
  assert.equal(isLinkRequest('Show me the FAQ'), true);
  assert.equal(isLinkRequest('give me your email'), true);
  assert.equal(isLinkRequest('open your GitHub'), true);
  // Without a page name the same opener is a content question.
  assert.equal(isLinkRequest('show me an example'), false);
  assert.equal(isLinkRequest('who are you'), false);
});

test('a bare follow-up is recognized and expanded onto the last topic', () => {
  assert.equal(isFollowUp('why?'), true);
  assert.equal(isFollowUp('tell me more'), true);
  assert.equal(isFollowUp('what about cost?'), false);
  // A connector plus real content is a question of its own.
  assert.equal(isFollowUp('and how much does it cost?'), false);
  assert.equal(isFollowUp('and then?'), true);
  assert.equal(
    expandFollowUp('why?', turns),
    'Are you open to work? why?',
  );
  assert.equal(expandFollowUp('why?', []), null);
});

test('recent topic matching treats hyphens and spaces as the same word boundary', () => {
  const history: Turn[] = [
    { index: 0, prompt: 'Tell me about model-lab', reply: 'Many models tested.', fallback: false },
    { index: 1, prompt: 'what time is it?', reply: 'It is noon.', fallback: false },
  ];
  assert.equal(
    recentTopicPrompt(history, [{ words: ['model', 'lab'] }]),
    'Tell me about model-lab',
  );
  assert.equal(
    recentTopicPrompt(history, [{ words: ['model-lab'] }]),
    'Tell me about model-lab',
  );
  const spaced: Turn[] = [
    { index: 0, prompt: 'Tell me about model lab', reply: 'Many models tested.', fallback: false },
  ];
  assert.equal(
    recentTopicPrompt(spaced, [{ words: ['model-lab'] }]),
    'Tell me about model lab',
  );
});
