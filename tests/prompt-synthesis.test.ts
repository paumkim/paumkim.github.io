import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentences as sentenceList, synthesize } from '../src/shared/prompt/synthesize.ts';
import { joinParts, synthesizeReply } from '../src/shared/prompt/compose.ts';
import { firstSentences } from '../src/shared/prompt/knowledge.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';

// Synthesis: the reply is one answer, not a pile of fragments. The pass may
// drop a sentence that was already said; it never rewrites one.

const NOTHING =
  'Nothing by me: no cookies, no analytics, no ads, no trackers, no fingerprinting, and no third-party scripts or fonts.';

test('a sentence said twice is said once', () => {
  const text = `${NOTHING} My inbox, for replies. ${NOTHING} Hosting: the site runs on Cloudflare Workers.`;
  const out = synthesize(text);
  assert.equal(out.split(NOTHING).length - 1, 1, out);
  assert.match(out, /My inbox, for replies\./);
  assert.match(out, /Hosting: the site runs on Cloudflare Workers\./);
});

test('a sentence that only restates an earlier one is dropped', () => {
  const text =
    'This site is a few static pages, served from Cloudflare Workers with GitHub Pages as the fallback. ' +
    'Hosting: The site is hosted on Cloudflare Workers, with GitHub Pages as the fallback.';
  const out = synthesize(text);
  assert.equal(out, 'This site is a few static pages, served from Cloudflare Workers with GitHub Pages as the fallback.');
});

test('a sentence that adds a fact is kept, even when it shares words', () => {
  const text =
    'The site is hosted on Cloudflare Workers, with GitHub Pages as the fallback. ' +
    'The theme toggle stores one value in your browser.';
  assert.equal(synthesize(text), text);
});

test('the opening sentence stays first and the order is kept', () => {
  const text = 'First fact. Second fact. Third fact.';
  assert.equal(synthesize(text), text);
});

test('an empty or single-sentence reply passes through unchanged', () => {
  assert.equal(synthesize(''), '');
  assert.equal(synthesizeReply('Just one line.'), 'Just one line.');
});

test('part answers that land on the same page read as one answer', () => {
  const out = joinParts([
    'This site is a few static pages. It does not try to collect you.',
    `${NOTHING} Hosting: the site runs on Cloudflare Workers.`,
  ]);
  assert.equal(out.split(NOTHING).length - 1, 1, out);
  assert.ok(out.startsWith('This site is a few static pages.'), out);
});

test('a privacy question is answered without repeating a sentence', () => {
  const result = converse('tell me about the privacy and policy', [], { ...generated });
  assert.equal(result.fallback, false);
  const said = result.text.split(NOTHING).length - 1;
  assert.ok(said <= 1, result.text);
  // Every fragment ends like a sentence, and the answer opens with a fact.
  assert.match(result.text, /^This site is a few static pages/);
  assert.match(result.text.trim(), /[.!?]$/);
  // No sentence appears twice, whatever its wording.
  const sentences = sentenceList(result.text);
  assert.equal(new Set(sentences).size, sentences.length, result.text);
});

test('the generated privacy facts state at most one thing per sentence', () => {
  for (const intent of generated.intents.filter((entry) => entry.origin === 'privacy')) {
    for (const reply of intent.replies) {
      assert.doesNotMatch(reply, /…/, `${intent.id} is clipped mid-sentence`);
      for (const sentence of sentenceList(reply)) {
        // A sentence starts with a capital, or with a code name it names as
        // code ("robots.txt", "llms.txt").
        assert.match(
          sentence,
          /^(?:[A-Z]|[a-z]+\.[a-z]+\b)/,
          `${intent.id}: “${sentence}” should start a sentence`,
        );
      }
    }
  }
});

test('a fact keeps whole sentences, never half of one', () => {
  const source = 'This site is a few static pages. It does not try to collect you.';
  assert.equal(firstSentences(source), source);
  assert.deepEqual(sentenceList('robots.txt is open. llms.txt is listed.'), [
    'robots.txt is open.',
    'llms.txt is listed.',
  ]);
});
