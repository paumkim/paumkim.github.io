import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ENTRIES,
  SESSION_KEY,
  formatTranscriptExport,
  loadEntries,
  parseEntries,
  saveEntries,
  trimEntries,
} from '../src/shared/prompt/session.ts';
import type { EntryStore } from '../src/shared/prompt/session.ts';

// A stored conversation must survive page navigations without trusting
// anything it reads back: malformed JSON, unknown roles, and card entries
// without a mailto URL are dropped rather than rendered.

function memoryStore(initial: string | null = null): EntryStore & { value: () => string | null } {
  let value = initial;
  return {
    getItem: (key) => (key === SESSION_KEY ? value : null),
    setItem: (key, next) => {
      if (key === SESSION_KEY) value = next;
    },
    value: () => value,
  };
}

test('parses only well-formed entries', () => {
  const raw = JSON.stringify([
    { role: 'prompt', text: 'Are you open to work?' },
    { role: 'reply', text: 'Yes.' },
    { role: 'fallback', text: 'Not in my notes.' },
    { role: 'mail', text: 'Email this prompt →', href: 'mailto:someone@example.com' },
    { role: 'mail', text: 'missing href' },
    { role: 'unknown', text: 'dropped' },
    { role: 'prompt', text: 42 },
    null,
  ]);

  assert.deepEqual(parseEntries(raw), [
    { role: 'prompt', text: 'Are you open to work?' },
    { role: 'reply', text: 'Yes.' },
    { role: 'fallback', text: 'Not in my notes.' },
    { role: 'mail', text: 'Email this prompt →', href: 'mailto:someone@example.com' },
  ]);
});

test('malformed or non-array storage reads as empty', () => {
  assert.deepEqual(parseEntries(null), []);
  assert.deepEqual(parseEntries(''), []);
  assert.deepEqual(parseEntries('{'), []);
  assert.deepEqual(parseEntries('{"role":"reply"}'), []);
  assert.deepEqual(parseEntries('"reply"'), []);
});

test('the oldest entries fall off at the limit', () => {
  const entries = Array.from({ length: MAX_ENTRIES + 3 }, (_, index) => ({
    role: 'prompt' as const,
    text: `entry ${index}`,
  }));

  const trimmed = trimEntries(entries);
  assert.equal(trimmed.length, MAX_ENTRIES);
  assert.equal(trimmed[0].text, 'entry 3');
  assert.equal(trimmed.at(-1)?.text, `entry ${MAX_ENTRIES + 2}`);
});

test('a conversation round-trips through the store', () => {
  const store = memoryStore();
  const entries = [
    { role: 'prompt' as const, text: 'What have you built?' },
    { role: 'reply' as const, text: 'Three projects.' },
  ];

  saveEntries(entries, store);
  assert.deepEqual(loadEntries(store), entries);
});

test('blocked or broken storage degrades to an empty session', () => {
  const throwing: EntryStore = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };

  assert.deepEqual(loadEntries(throwing), []);
  assert.doesNotThrow(() => saveEntries([{ role: 'prompt', text: 'hi' }], throwing));
  assert.deepEqual(loadEntries(memoryStore('not json')), []);
});

test('a browser storage access that throws is no storage', () => {
  // Private modes can throw on the access itself, before any method runs.
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      throw new Error('blocked');
    },
  });
  try {
    assert.deepEqual(loadEntries(), []);
    assert.doesNotThrow(() => saveEntries([{ role: 'prompt', text: 'hi' }]));
  } finally {
    Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
});

test('formats the full transcript as JSON for export', () => {
  const entries = [
    { role: 'prompt' as const, text: 'Who are you?', turn: 0 },
    { role: 'trace' as const, text: 'Trace · 2 steps', steps: ['Read the prompt: 12 characters, 0 earlier turns', 'Matched the site content: intent "who"'], turn: 0 },
    { role: 'reply' as const, text: 'I am Pau.', turn: 0 },
  ];
  const json = formatTranscriptExport(entries, {
    exportedAt: '2026-12-17T00:00:00.000Z',
    url: 'https://pau.foo/about',
  });
  const parsed = JSON.parse(json);
  assert.equal(parsed.exportedAt, '2026-12-17T00:00:00.000Z');
  assert.equal(parsed.url, 'https://pau.foo/about');
  assert.equal(parsed.entryCount, 3);
  assert.deepEqual(parsed.entries, entries);
});

test('export keeps an empty transcript honest', () => {
  const parsed = JSON.parse(formatTranscriptExport([], { exportedAt: '2026-12-17T00:00:00.000Z' }));
  assert.equal(parsed.entryCount, 0);
  assert.deepEqual(parsed.entries, []);
  assert.equal('url' in parsed, false);
});
