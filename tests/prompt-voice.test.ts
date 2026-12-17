import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTIVES,
  FRAMES,
  HEDGE,
  VOICE_TEMPLATES,
} from '../src/shared/prompt/voice.ts';
import { assembleReply, groundingGaps } from '../src/shared/prompt/procedural.ts';
import { composeReply, fallbackReply, smallTalk } from '../src/shared/prompt/compose.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import { intents } from '../src/shared/prompt/responder.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

// The voice layer is the wording around a fact, so these tests pin it three
// ways: the copy obeys the site's style rules, the procedural palette accepts
// every voice string (a string the palette refused would never be shown), and
// the reply path still reads as one answer.

const BANNED = [
  'powerful', 'seamless', 'robust', 'cutting-edge', 'innovative', 'comprehensive',
  'leverage', 'empower', 'delve', 'holistic', 'effortless', 'game-changing',
  'ai-powered',
];

const voiceCopy = [HEDGE, ...VOICE_TEMPLATES];

test('every voice string is style-clean', () => {
  for (const line of voiceCopy) {
    assert.ok(line.trim().length > 0, 'a voice string is empty');
    const lower = line.toLowerCase();
    for (const word of BANNED) {
      assert.ok(!lower.includes(word), `${word} in ${JSON.stringify(line)}`);
    }
    assert.doesNotMatch(line, /!/, `exclamation in ${JSON.stringify(line)}`);
    assert.doesNotMatch(line, /\b(?:I'm excited|amazing|incredible)\b/i, line);
  }
});

test('a frame or connective is a phrase, not a sentence on its own', () => {
  // It is prepended to a fact, so it must end where the fact can start.
  for (const line of [...FRAMES.afterFallback, ...FRAMES.sameSubject, ...CONNECTIVES]) {
    assert.match(line, /[:\s]$/, `${JSON.stringify(line)} would run into the fact`);
  }
  // The hedge is appended to a sentence, so it brings its own leading space
  // and closes with a period of its own.
  assert.equal(HEDGE, ` ${HEDGE.trim()}`);
  assert.match(HEDGE.trim(), /^[A-Z].*\.$/);
});

test('the procedural palette accepts every voice string', () => {
  // assembleReply checks its own output against a palette; a voice string that
  // was missing from the palette would be rejected and the reply would silently
  // lose its frame. Every template must therefore be grounded by itself.
  const previous: Turn = {
    index: 0,
    prompt: 'zzz',
    reply: 'I only know what is written on this site.',
    fallback: true,
  };
  for (const frame of VOICE_TEMPLATES) {
    assert.deepEqual(groundingGaps(frame, VOICE_TEMPLATES), [], JSON.stringify(frame));
  }
  const framed = assembleReply({
    prompt: 'who are you',
    reply: 'Pau Kim, early-career automation engineer.',
    replies: ['Pau Kim, early-career automation engineer.'],
    turns: [previous],
  });
  assert.deepEqual(framed.gaps, []);
  assert.deepEqual(framed.moves, ['frame', 'fact']);
  assert.equal(framed.rejected, false);
});

test('a thin match keeps the fact and states the hedge once', () => {
  const once = composeReply('asdf', 'Some reply.', { confident: false });
  assert.equal(once, `Some reply.${HEDGE}`);
  // A reply that already ends in the hedge is not hedged twice.
  assert.equal(composeReply('asdf', once, { confident: false }), once);
});

test('the reply path never stacks two hedges or two openers', () => {
  const history: Turn[] = [
    { index: 0, prompt: 'zzz', reply: fallbackReply({ prompt: 'zzz' }), fallback: true },
  ];
  const answer = converse('who are you', history, generated);
  assert.equal(answer.fallback, false);
  assert.equal(answer.text.split(HEDGE.trim()).length - 1, 0, answer.text);
  for (const line of [...FRAMES.afterFallback, ...FRAMES.sameSubject]) {
    assert.ok(!answer.text.includes(line + line), answer.text);
  }
});

test('the responder facts stay in the site voice', () => {
  // The facts are the body of every reply: hype there cannot be worded away.
  for (const intent of intents) {
    for (const reply of intent.replies) {
      const lower = reply.toLowerCase();
      for (const word of BANNED) {
        assert.ok(!lower.includes(word), `${word} in ${intent.id}`);
      }
      assert.doesNotMatch(reply, /!/, intent.id);
    }
  }
});

test('small talk answers as the bar, not as a model', () => {
  // A reader asking who they are talking to gets the honest answer, and it
  // names what the bar actually is: a local script.
  const self = smallTalk('are you a real person') ?? '';
  assert.match(self, /not a person/);
  assert.match(self, /script/);
});
