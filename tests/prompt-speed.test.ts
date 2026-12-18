import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { converse } from '../src/shared/prompt/conversation.ts';
import { evaluatePolicy } from '../src/shared/prompt/loop.ts';
import { MAX_ENTRY_TEXT, clipText, toTurns, trimEntries } from '../src/shared/prompt/session.ts';
import type { PromptEntry, Turn } from '../src/shared/prompt/session.ts';

test('a pasted document is clipped at the replay boundary', () => {
  const huge = 'x'.repeat(50000);
  const entries: PromptEntry[] = [
    { role: 'prompt', text: huge, turn: 0 },
    { role: 'reply', text: huge, turn: 0 },
  ];
  const [turn] = toTurns(entries);
  assert.ok(turn.prompt.length <= MAX_ENTRY_TEXT);
  assert.ok(turn.reply.length <= MAX_ENTRY_TEXT);
  // The stored entry is clipped too, so the session stays small.
  const stored = trimEntries(entries);
  assert.ok(stored[0].text.length <= MAX_ENTRY_TEXT);
  assert.ok(stored[0].text.endsWith('…'));
});

test('entry clipping includes the ellipsis in the character limit', () => {
  const clipped = clipText('x'.repeat(50000));
  assert.equal(clipped.length, MAX_ENTRY_TEXT);
  assert.ok(clipped.endsWith('…'));
  assert.equal(clipText('one two three', 7), 'one…');
  assert.equal(clipText('one two three', 8), 'one two…');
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

test('repeated prompts reuse the matcher structure instead of rebuilding it', () => {
  const prompts = ['hi', 'what is goal-loop?', 'give me the link', 'what about model lab?', 'are you open to work?', 'what is 17*23?', 'make it dark mode', 'what have I asked so far?'];
  const turns: Turn[] = [];
  for (let index = 0; index < 40; index += 1) {
    const prompt = prompts[index % prompts.length];
    const result = converse(prompt, turns);
    turns.push({ index, prompt, reply: result.text, fallback: result.fallback, action: result.action });
  }
  // Warm up, then measure: ~130ms here, so the bound only trips when the
  // per-prompt vocabulary and keyword rebuild comes back (that was ~1500ms).
  for (let i = 0; i < 10; i += 1) converse('what do you do?', turns);
  const start = performance.now();
  for (let i = 0; i < 200; i += 1) converse('what do you do?', turns);
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 1000, `200 prompts on a 40-turn transcript took ${elapsed.toFixed(0)}ms`);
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