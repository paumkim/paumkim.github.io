import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleReply,
  groundingGaps,
  seededPick,
  sentences,
} from '../src/shared/prompt/procedural.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

// The procedural layer is world generation, not understanding: a seed, small
// layers, and a placement check. These tests pin determinism, the layers, and
// the validator that keeps a reply inside its palette.

const fallbackTurn: Turn = {
  index: 0,
  prompt: 'zzz',
  reply: 'I only know what is written on this site.',
  fallback: true,
};

test('seededPick is deterministic and salt-sensitive', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];
  assert.equal(seededPick(items, 'seed', 'x'), seededPick(items, 'seed', 'x'));
  const picks = new Set(
    Array.from({ length: 20 }, (_, index) => seededPick(items, 'seed', `salt-${index}`)),
  );
  assert.ok(picks.size > 1);
  assert.ok(items.includes(seededPick(items, 'seed', 'x')));
  assert.throws(() => seededPick([], 'seed', 'x'));
});

test('sentences splits a fact and keeps its punctuation', () => {
  assert.deepEqual(sentences('One. Two! Three?'), ['One.', 'Two!', 'Three?']);
  assert.deepEqual(sentences('No stop'), ['No stop']);
  assert.deepEqual(sentences(''), []);
});

test('a supporting sentence comes from the same intent, after the fact', () => {
  const assembled = assembleReply({
    prompt: 'tell me about the lab',
    reply: 'Many models tested on the same real tasks.',
    replies: [
      'Many models tested on the same real tasks.',
      'Field notes come from long sessions with real tools.',
    ],
  });
  assert.deepEqual(assembled.gaps, []);
  assert.deepEqual(assembled.moves, ['fact', 'support']);
  assert.match(
    assembled.text,
    /^Many models tested on the same real tasks\. (?:Also|Beyond that): Field notes come from long sessions with real tools\.$/,
  );
});

test('no support when the fact already says it all', () => {
  const assembled = assembleReply({ prompt: 'p', reply: 'Only this.', replies: ['Only this.'] });
  assert.deepEqual(assembled.moves, ['fact']);
  assert.equal(assembled.text, 'Only this.');
});

test('no support when the primary is already a full reply', () => {
  const long = 'One. Two.';
  const assembled = assembleReply({
    prompt: 'p',
    reply: long,
    replies: [long, 'A third different sentence with new words.'],
  });
  assert.deepEqual(assembled.moves, ['fact']);
});

test('a frame continues the transcript after a fallback', () => {
  const assembled = assembleReply({
    prompt: 'who are you',
    reply: 'Pau Kim, an automation engineer.',
    replies: ['Pau Kim, an automation engineer.'],
    turns: [fallbackTurn],
  });
  assert.deepEqual(assembled.gaps, []);
  assert.deepEqual(assembled.moves, ['frame', 'fact']);
  assert.match(assembled.text, /^(?:That one I can answer|This one I can): Pau Kim/);
});

test('no frame without something to continue', () => {
  const assembled = assembleReply({
    prompt: 'who are you',
    reply: 'Pau Kim.',
    replies: ['Pau Kim.'],
  });
  assert.deepEqual(assembled.moves, ['fact']);
});

test('a framed and supported reply stays grounded', () => {
  const assembled = assembleReply({
    prompt: 'how do you pick models',
    reply: 'Script first, then cheap and fast.',
    replies: ['Script first, then cheap and fast.', 'Caps and a fallback keep cost bounded.'],
    turns: [fallbackTurn],
    topics: ['goal-loop'],
    email: 'me@example.com',
  });
  assert.deepEqual(assembled.gaps, []);
  assert.deepEqual(assembled.moves, ['frame', 'fact', 'support']);
});

test('the same input assembles the same reply', () => {
  const input = {
    prompt: 'who are you',
    reply: 'Pau Kim, an automation engineer.',
    replies: ['Pau Kim, an automation engineer.', 'Most work starts with goal-loop.'],
    turns: [fallbackTurn],
  };
  assert.deepEqual(assembleReply(input), assembleReply(input));
});

test('the validator names words the palette does not have', () => {
  const gaps = groundingGaps('I built a rocket to Mars.', ['I built a workspace generator.']);
  assert.ok(gaps.includes('rocket'));
  assert.ok(gaps.includes('mars'));
  assert.deepEqual(groundingGaps('A workspace generator.', ['A workspace generator.']), []);
  // One-character remnants are punctuation, not claims; a longer remnant is
  // still flagged, which is fine because the validator is conservative.
  assert.deepEqual(groundingGaps('worry t', ['worry']), []);
  assert.deepEqual(groundingGaps('don t worry', ['worry']), ['don']);
});

test('a frame continues a reply on the same subject', () => {
  const assembled = assembleReply({
    prompt: 'model lab',
    reply: 'Field notes.',
    replies: ['Many models.', 'Field notes.'],
    turns: [{ index: 0, prompt: 'model lab', reply: 'Many models.', fallback: false }],
  });
  assert.deepEqual(assembled.moves, ['frame', 'fact']);
  assert.match(assembled.text, /^(?:More on that|On the same subject): Field notes\.$/);
});

test('no frame when the fact was already said', () => {
  const assembled = assembleReply({
    prompt: 'model lab',
    reply: 'Many models.',
    replies: ['Many models.', 'Field notes.'],
    turns: [{ index: 0, prompt: 'model lab', reply: 'Many models.', fallback: false }],
  });
  assert.deepEqual(assembled.moves, ['fact']);
});

test('support already said is not repeated', () => {
  const assembled = assembleReply({
    prompt: 'model lab',
    reply: 'Many models tested on real tasks.',
    replies: ['Many models tested on real tasks.', 'Field notes come from long sessions.'],
    turns: [
      {
        index: 0,
        prompt: 'model lab',
        reply:
          'Many models tested on real tasks. Beyond that: Field notes come from long sessions.',
        fallback: false,
      },
    ],
  });
  assert.deepEqual(assembled.moves, ['fact']);
});

test('every generated fact assembles inside its palette', () => {
  for (const intent of generated.intents) {
    for (const reply of intent.replies) {
      const assembled = assembleReply({
        prompt: intent.keywords[0] ?? '',
        reply,
        replies: intent.replies,
        topics: generated.topics.map((topic) => topic.title),
        email: 'paukim.portfolio@gmail.com',
      });
      assert.deepEqual(assembled.gaps, [], `${intent.id}: ${assembled.gaps.join(', ')}`);
      assert.ok(assembled.text.includes(reply), intent.id);
    }
  }
});
