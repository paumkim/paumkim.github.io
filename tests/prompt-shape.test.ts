import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contentPhrase,
  contentWords,
  promptShape,
  questionParts,
} from '../src/shared/prompt/shape.ts';

// The general language layer reads the form of a prompt, never its facts:
// what kind of sentence it is, which question word opens it, whether it is
// negated, and what subject phrase it carries. These tests pin that reading
// so the conversation can trust it when shaping a grounded reply.

test('the prompt kind is read from its form', () => {
  assert.equal(promptShape('hi').kind, 'greeting');
  assert.equal(promptShape('hello there').kind, 'greeting');
  assert.equal(promptShape('thanks').kind, 'thanks');
  assert.equal(promptShape('are you open to work?').kind, 'yes-no');
  assert.equal(promptShape('do you test models').kind, 'yes-no');
  assert.equal(promptShape('how do you choose models').kind, 'wh');
  assert.equal(promptShape('tell me about goal-loop').kind, 'imperative');
  assert.equal(promptShape('goal-loop is a workspace generator').kind, 'statement');
  assert.equal(promptShape('   ').kind, 'empty');
});

test('the question word is named, including whose', () => {
  assert.equal(promptShape('who are you').wh, 'who');
  assert.equal(promptShape('whose work is this').wh, 'who');
  assert.equal(promptShape('where is the repo').wh, 'where');
  assert.equal(promptShape('why do you break loops').wh, 'why');
  assert.equal(promptShape('which model do you use').wh, 'which');
  assert.equal(promptShape('are you open to work').wh, undefined);
});

test('negation is read from the words, not guessed', () => {
  assert.equal(promptShape("don't tilt the page").negated, true);
  assert.equal(promptShape('never spin the page').negated, true);
  assert.equal(promptShape('not dark mode').negated, true);
  assert.equal(promptShape('tilt the page').negated, false);
  assert.equal(promptShape('can you not tilt it').negated, true);
});

test('the subject phrase keeps inner words and drops the question frame', () => {
  assert.equal(
    contentPhrase('what is the airspeed of an unladen swallow?'),
    'airspeed of an unladen swallow',
  );
  assert.equal(contentPhrase('tell me about goal-loop'), 'goal-loop');
  assert.equal(contentPhrase('how do you choose models'), 'choose models');
  assert.equal(contentPhrase('who are you'), '');
  assert.equal(contentPhrase('   '), '');
});

test('a rambling subject phrase is capped at a phrase, not a paragraph', () => {
  const phrase = contentPhrase('what about alpha beta gamma delta epsilon zeta eta theta iota');
  assert.equal(phrase.split(' ').length, 8);
  assert.match(phrase, /^alpha /);
});

test('content words are the meaningful ones, in order', () => {
  assert.deepEqual(contentWords('how do you choose models'), ['choose', 'models']);
  assert.deepEqual(contentWords('who are you'), []);
});

test('a multi-part prompt is split on real separators only', () => {
  assert.deepEqual(questionParts('who are you and how do I reach you'), [
    'who are you',
    'how do I reach you',
  ]);
  assert.deepEqual(questionParts('what is this page? and what time is it'), [
    'what is this page',
    'what time is it',
  ]);
  assert.deepEqual(questionParts('goal loop and workspace'), ['goal loop', 'workspace']);
  assert.deepEqual(questionParts('what is X and why'), ['what is X', 'why']);
  // "plus" is arithmetic before it is a conjunction: a prompt that already
  // splits on "and" keeps each sum whole, and a plus-only prompt still splits.
  assert.deepEqual(questionParts('what is 2 plus 2 and 3 plus 3'), [
    'what is 2 plus 2',
    '3 plus 3',
  ]);
  assert.deepEqual(questionParts('who are you plus how do I reach you'), [
    'who are you',
    'how do I reach you',
  ]);
  assert.deepEqual(questionParts('one thousand and one plus 1 and 2 plus 2'), [
    'one thousand and one plus 1',
    '2 plus 2',
  ]);
  assert.equal(questionParts('what is goal-loop').length, 1);
  assert.equal(questionParts('one and two and three and four').length, 3);
});
