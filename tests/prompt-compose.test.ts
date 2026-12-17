import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  composeReply,
  fallbackReply,
  isGreetingOnly,
  smallTalk,
} from '../src/shared/prompt/compose.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

// A reply should read back like an answer to the question that was asked:
// greet a greeting, name the topic a follow-up continues, admit a weak
// match, offer real subjects on a fallback, and never invent a fact.

const options = generated;

test('a bare greeting is greeted', () => {
  assert.equal(isGreetingOnly('hi'), true);
  assert.equal(isGreetingOnly('hello there'), false);
  assert.match(composeReply('hi', 'Ask me about my work.'), /^Hello\. Ask me/);
});

test('a greeting with a question is not treated as a bare greeting', () => {
  const result = converse('hi, are you open to work?', [], options);
  assert.equal(result.fallback, false);
  assert.match(result.text, /junior automation role/i);
});

test('questions about the bar get an honest answer', () => {
  assert.match(smallTalk('are you a real person?') ?? '', /not a person/);
  assert.match(smallTalk('how are you?') ?? '', /no mood/);
  const result = converse('are you an AI?', [], options);
  assert.match(result.text, /small script running in your browser/);
});

test('natural phrasings of a self question are answered honestly', () => {
  for (const prompt of [
    'are you real',
    'are you alive',
    'are you a machine',
    'are you a computer',
    'are you sentient',
    'are you conscious',
  ]) {
    assert.match(smallTalk(prompt) ?? '', /not a person/, prompt);
    assert.match(converse(prompt, [], options).text, /small script running in your browser/, prompt);
  }
  for (const prompt of ['do you have feelings', 'do you have emotions']) {
    assert.match(smallTalk(prompt) ?? '', /no feelings/i, prompt);
  }
  // A prompt with another subject keeps it: "really" is not "real".
  assert.equal(smallTalk('are you really open to work'), null);
});

test('a model question about the bar is a self report, not model-choice advice', () => {
  for (const prompt of [
    'what model are you?',
    'which model are you',
    'what model do you use',
    'do you use a model',
    'what are you',
    'are you a language model',
  ]) {
    assert.match(smallTalk(prompt) ?? '', /not a person/, prompt);
    assert.match(converse(prompt, [], options).text, /small script running in your browser/, prompt);
  }
});

test('small talk only answers when the prompt is about the bar', () => {
  // A prompt with another subject keeps that subject: the help, mood, and
  // identity lines are for questions about the bar itself, not for any prompt
  // that happens to contain one of their words.
  for (const prompt of [
    'help me choose a model',
    'what do you know about goal-loop',
    'how are you open to work',
    'is pau a person',
    'who is a person i can contact',
  ]) {
    assert.equal(smallTalk(prompt), null, prompt);
  }
  // The bare forms are still about the bar.
  for (const prompt of [
    'help',
    'can you help',
    'what can you do',
    'what do you know',
    'what can i ask you',
    'what can i ask here',
    'what should i ask',
    'what should i ask you',
    'how are you',
    'am i talking to a human',
    'is this a person',
  ]) {
    assert.notEqual(smallTalk(prompt), null, prompt);
  }
  assert.equal(smallTalk('what can i ask you about goal-loop'), null);
  assert.match(converse('help me choose a model', [], options).text, /Script first|choose by task role/);
  assert.match(converse('how are you open to work', [], options).text, /junior automation role/);
  const contact = converse('who is a person i can contact', [], options);
  // The email is in every fallback too, so pin the answer that names it.
  assert.equal(contact.match?.id, 'contact');
  assert.match(contact.text, /paukim\.portfolio@gmail\.com/);
});

test('model-choice questions about the work stay work answers', () => {
  assert.equal(smallTalk('how do you choose models?'), null);
  assert.equal(smallTalk('what are you working on?'), null);
  assert.match(converse('how do you choose models?', [], options).text, /Script first|choose by task role/);
});

test('a thin match keeps its answer but offers a rephrase', () => {
  const text = composeReply('zzz', 'Some reply.', { confident: false });
  assert.match(text, /^Some reply\. If that missed, name a project/);
});

test('a thin match from the responder is hedged in the conversation', () => {
  // "lab" is claimed by the Model Lab project and the Work page: a real tie.
  const result = converse('lab', [], options);
  assert.match(result.text, /If that missed/);
});

test('one specific keyword with no competitor is answered without a hedge', () => {
  // "fast" is one keyword hit, but nothing else claims it: a specific question.
  assert.doesNotMatch(converse('fast', [], options).text, /If that missed/);
});

test('a short contact question is answered without a hedge', () => {
  assert.doesNotMatch(converse('give me email', [], options).text, /If that missed/);
  assert.doesNotMatch(converse('what is your contact', [], options).text, /If that missed/);
});

test('a strong match is not hedged', () => {
  assert.doesNotMatch(converse('How do you choose models?', [], options).text, /If that missed/);
  assert.doesNotMatch(converse('what have you built?', [], options).text, /If that missed/);
  assert.doesNotMatch(converse('how do I reach you?', [], options).text, /If that missed/);
  assert.doesNotMatch(converse('hello', [], options).text, /If that missed/);
  assert.doesNotMatch(converse('thanks', [], options).text, /If that missed/);
});

test('a follow-up that continues the last prompt names it', () => {
  const turns: Turn[] = [
    { index: 0, prompt: 'What is goal-loop?', reply: 'A workspace generator.', fallback: false },
  ];
  const text = composeReply('and what about cost?', 'Cheap first.', {
    previousPrompt: turns[0].prompt,
  });
  assert.match(text, /^On “What is goal-loop\?”: Cheap first\.$/);
});

test('a long previous prompt is clipped before it is quoted', () => {
  const long = 'x'.repeat(100);
  const text = composeReply('and then?', 'More.', { previousPrompt: long });
  assert.match(text, /^On “x+…”/);
});

test('a fallback offers the real subjects and the email', () => {
  const text = fallbackReply({ topics: ['goal-loop', 'Model Lab', 'This site'], email: 'me@example.com' });
  assert.match(text, /goal-loop, Model Lab, or This site/);
  assert.match(text, /me@example\.com/);
  assert.match(fallbackReply({ topics: ['goal-loop'] }), /talk about goal-loop/);
});

test('the conversation fallback uses the generated topics', () => {
  const result = converse('what is the airspeed of an unladen swallow?', [], options);
  assert.equal(result.fallback, true);
  assert.match(result.text, /goal-loop/);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('a greeting with a question is greeted once, then answered', () => {
  const text = composeReply('hi, are you open to work?', 'Yes. I am open to a junior role.');
  assert.match(text, /^Hello\. Yes\./);
});

test('a fallback names the subject it could not answer from the prompt', () => {
  const text = fallbackReply({ prompt: 'what is the airspeed of an unladen swallow?' });
  assert.match(text, /nothing about “airspeed of an unladen swallow”/);
});

test('a fallback does not echo noise as a subject', () => {
  assert.doesNotMatch(fallbackReply({ prompt: 'zzz' }), /nothing about/);
});

test('a fallback offers the topic the prompt came closest to first', () => {
  const text = fallbackReply({
    prompt: 'model lab field notes',
    topics: ['goal-loop', 'Model Lab', 'This site'],
  });
  assert.match(text, /talk about Model Lab, goal-loop, or This site/);
});

test('a bare greeting outside the intent keywords is still greeted', () => {
  const result = converse('good morning', [], options);
  assert.equal(result.fallback, false);
  assert.doesNotMatch(result.text, /did not match/);
});

test('a farewell closes the conversation', () => {
  const result = converse('bye', [], options);
  assert.equal(result.fallback, false);
  assert.match(result.text, /Goodbye/);
});

test('who made you names the site author', () => {
  assert.match(smallTalk('who made you') ?? '', /Pau Kim/);
  assert.match(smallTalk('who made this site') ?? '', /Pau Kim/);
});
