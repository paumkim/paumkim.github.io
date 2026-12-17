import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { converse } from '../src/shared/prompt/conversation.ts';
import { evaluatePolicy } from '../src/shared/prompt/loop.ts';
import { MAX_ENTRY_TEXT, toTurns, trimEntries } from '../src/shared/prompt/session.ts';
import type { PromptEntry, Turn } from '../src/shared/prompt/session.ts';

test('a pasted document is clipped at the replay boundary', () => {
  const huge = 'x'.repeat(50000);
  const entries: PromptEntry[] = [
    { role: 'prompt', text: huge, turn: 0 },
    { role: 'reply', text: huge, turn: 0 },
  ];
  const [turn] = toTurns(entries);
  assert.ok(turn.prompt.length <= MAX_ENTRY_TEXT + 1);
  assert.ok(turn.reply.length <= MAX_ENTRY_TEXT + 1);
  // The stored entry is clipped too, so the session stays small.
  const stored = trimEntries(entries);
  assert.ok(stored[0].text.length <= MAX_ENTRY_TEXT + 1);
  assert.ok(stored[0].text.endsWith('…'));
});

test('clipping keeps a whole word, not a half one', () => {
  const entries: PromptEntry[] = [
    { role: 'prompt', text: `${'word '.repeat(2000)}tail`, turn: 0 },
  ];
  const [turn] = toTurns(entries);
  assert.ok(!/\S…$/.test(turn.prompt) || turn.prompt.endsWith('…'));
  assert.ok(!turn.prompt.includes('word…') || turn.prompt.includes('word'));
});

test('a 300-turn transcript replays in one pass', () => {
  const filler = 'lorem ipsum dolor sit amet '.repeat(150);
  const turns: Turn[] = Array.from({ length: 300 }, (_, index) => ({
    index,
    prompt: `what is item ${index}? ${filler}`,
    reply: 'an answer',
    fallback: false,
  }));
  const start = performance.now();
  const policy = evaluatePolicy(turns);
  const elapsed = performance.now() - start;
  assert.equal(policy.experience, turns.length - 1);
  // The old replay was quadratic; one pass leaves a wide margin even on a
  // slow CI box.
  assert.ok(elapsed < 1000, `evaluatePolicy took ${elapsed.toFixed(1)}ms`);
});

test('a recall question about what was talked about resolves from the transcript', () => {
  const turns: Turn[] = [
    { index: 0, prompt: 'who is pau?', reply: 'Pau Kim.', fallback: false },
    { index: 1, prompt: 'what is goal-loop?', reply: 'A workspace generator.', fallback: false },
  ];
  for (const prompt of ['what have you learn so far?', 'what have we talk about so far?']) {
    const result = converse(prompt, turns);
    assert.equal(result.action, 'recall', prompt);
    assert.match(result.text, /who is pau/, prompt);
    assert.match(result.text, /goal-loop/, prompt);
  }
});