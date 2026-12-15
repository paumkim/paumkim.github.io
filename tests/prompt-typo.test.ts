import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { correctTypos, englishGuard } from '../src/shared/prompt/typo.ts';
import { realWords } from '../src/shared/prompt/generated-typo-guard.ts';
import { buildTypoGuard } from '../script/generate-typo-guard.mjs';

// Typo repair is deliberately narrow: only an unknown word, only four letters
// or more, only one edit away (including an adjacent swap). These tests pin
// that it helps a real typo and never rewrites a word the matcher already
// knows.

test('an unknown word one edit from a known word is read as that word', () => {
  assert.equal(correctTypos('give me emain', ['email', 'github']), 'give me email');
  assert.equal(correctTypos('open githb', ['email', 'github']), 'open github');
  // A swapped pair is the most common typo of all.
  assert.equal(correctTypos('emial please', ['email']), 'email please');
});

test('a known word is never rewritten', () => {
  assert.equal(correctTypos('email me', ['email', 'mail']), 'email me');
});

test('a real word is not rewritten into another real word', () => {
  // One edit apart, but both are real words the reader meant: a typo keeps
  // its first letter, so a pair that differs there is not a typo.
  assert.equal(correctTypos('where are you', ['here']), 'where are you');
  assert.equal(correctTypos('how much', ['such']), 'how much');
});

test('a four-letter real word is not rewritten by a wrong letter', () => {
  // Four-letter English is dense: a one-substitution neighbor is often another
  // real word, so a wrong letter at four letters is not trusted.
  assert.equal(correctTypos('life', ['live', 'like', 'line']), 'life');
  assert.equal(correctTypos('love', ['live']), 'love');
  assert.equal(correctTypos('hate', ['have']), 'hate');
});

test('a four-letter swapped pair is still repaired', () => {
  // A swap is what a fast typo actually produces, and it rarely lands on
  // another real word.
  assert.equal(correctTypos('waht', ['what']), 'what');
  assert.equal(correctTypos('taht', ['that']), 'that');
});

test('an ambiguous correction is not guessed', () => {
  // Two known words are equally close: taking either would be a coin flip.
  // The token is not itself a word, so the English guard does not stop it
  // first: the ambiguity is what leaves it alone.
  assert.equal(correctTypos('agentt', ['agent', 'agents']), 'agentt');
  // A real English word never reaches the ambiguity check: the guard keeps it.
  assert.equal(correctTypos('model', ['modal', 'motel']), 'model');
});

test('a first-letter typo is left alone: the guard is worth more than that repair', () => {
  // Documented trade-off: "wmail" stays, because blocking real-word rewrites
  // ("where" -> "here") matters more than the rare first-letter slip.
  assert.equal(correctTypos('wmail', ['email']), 'wmail');
});

test('short, distant, and non-word tokens are left alone', () => {
  assert.equal(correctTypos('onn', ['on']), 'onn');
  assert.equal(correctTypos('models here', ['modal']), 'models here');
  assert.equal(correctTypos('1234', ['123']), '1234');
  assert.equal(correctTypos('goal-loop', ['goal']), 'goal-loop');
});

test('a real English word is not rewritten into a site word', () => {
  // The first letter agrees and the site word is the only close one, but the
  // reader wrote a word: "status" must not become "states" (which would turn a
  // privacy question into a residence answer), nor "county" become "country".
  assert.equal(correctTypos('what is the status of my data', ['states']), 'what is the status of my data');
  assert.equal(correctTypos('what county do you live in', ['country']), 'what county do you live in');
});

test('a technical English word the frequency list misses is not rewritten', () => {
  // The 50k list is subtitles English, so technical words and some inflections
  // are absent: the supplement keeps "modal" from becoming "model" (a UI
  // question is not a model question), "const" from "cost", and "lints" from
  // "lists".
  assert.equal(correctTypos('close the modal', ['model']), 'close the modal');
  assert.equal(correctTypos('modals are hard', ['models']), 'modals are hard');
  assert.equal(correctTypos('const vs let', ['cost']), 'const vs let');
  assert.equal(correctTypos('fix the lints', ['lists']), 'fix the lints');
});

test('the technical supplement is plain lowercase words', () => {
  const words = readFileSync(new URL('../script/data/technical-words.txt', import.meta.url), 'utf8')
    .split('\n')
    .filter(Boolean);
  assert.ok(words.length > 0);
  for (const word of words) assert.match(word, /^[a-z]{4,}$/);
  assert.equal(new Set(words).size, words.length);
});

test('the shipped real-word guard is not stale', () => {
  // Generated from the English list and the Prompt bar's vocabulary; a
  // content change that moves the vocabulary must regenerate it.
  assert.deepEqual(realWords, buildTypoGuard());
});

test('the guard is the one-edit neighborhood of the vocabulary', () => {
  assert.deepEqual(englishGuard(['model', 'county', 'emain', 'abb'], ['models', 'country']), [
    'county',
    'model',
  ]);
});
