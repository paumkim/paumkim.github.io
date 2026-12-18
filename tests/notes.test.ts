import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sortNotes } from '../src/features/notes/order.ts';

// Notes are dated strings (YYYY-MM-DD), so lexicographic order is calendar
// order. These cases pin the newest-first rule and the stable tie-break the
// list and llms.txt both rely on.

const note = (date: string, title: string) => ({ data: { date, title } });

test('notes sort newest first', () => {
  const sorted = sortNotes([
    note('2026-01-02', 'old'),
    note('2026-12-15', 'new'),
    note('2026-05-01', 'middle'),
  ]);
  assert.deepEqual(
    sorted.map((entry) => entry.data.title),
    ['new', 'middle', 'old'],
  );
});

test('same-day notes break ties by title, and the input stays in place', () => {
  const input = [note('2026-12-15', 'zeta'), note('2026-12-15', 'alpha')];
  const sorted = sortNotes(input);
  assert.deepEqual(
    sorted.map((entry) => entry.data.title),
    ['alpha', 'zeta'],
  );
  assert.deepEqual(
    input.map((entry) => entry.data.title),
    ['zeta', 'alpha'],
  );
});

test('the shelf landing shows three notes and links to the full list', () => {
  // The landing is the shelf: the three newest notes, plus a way to the rest.
  // A source check keeps the page's shape pinned without a browser.
  const landing = readFileSync('src/pages/notes/index.astro', 'utf8');
  assert.match(landing, /notes\.slice\(0, 3\)/);
  assert.match(landing, /href\('\/notes\/all\/'\)/);
});

test('/work reuses the published newest-first notes list', () => {
  const page = readFileSync('src/pages/work/index.astro', 'utf8');
  assert.match(
    page,
    /import \{ getNotes, NotesList \} from '\.\.\/\.\.\/features\/notes\/index'/,
  );
  assert.match(page, /const notes = await getNotes\(\);/);
  assert.match(page, /<NotesList notes=\{notes\} \/>/);
});
