import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findStoredCounts, parseTestSummary } from '../script/gate/spec-check.ts';

// Coordinator invariant 4: counts are computed at gate time by
// script/gate/spec-check.ts; no count is stored in SPEC.md. These cases
// pin the probe's stored-count rules and summary parser, and keep the
// real SPEC.md Verification section count-free. The probe itself is never
// spawned here: it runs `npm test`, so spawning it from a test recurses.

const spec = (verificationBody: string, before = ''): string => [
  '# SPEC', '', before, '## Verification', verificationBody, '', '## Open decisions', '- x',
].join('\n');

test('finds a stored test count in Verification, with its line', () => {
  const found = findStoredCounts(spec('- [x] `npm test` passes: 325 tests, 0 failures'));
  assert.deepEqual(found.map((f) => [f.rule, f.match]), [['test count', '325 tests']]);
  assert.equal(found[0].line, 5);
});

test('finds stored file and page counts', () => {
  const found = findStoredCounts(spec([
    '- [x] `npm run check` passes: 0 errors (93 files).',
    '- [x] `npm run build` succeeds: 10 page(s) built.',
    '- `check-sitemap: ok - 9 pages, sitemap agree`.',
  ].join('\n')));
  assert.deepEqual(found.map((f) => f.match), ['(93 files)', '10 page(s)', '9 pages']);
});

test('a count outside Verification is prose, not a stored gate count', () => {
  const found = findStoredCounts(spec('- [x] `npm test` passes.', 'A tour mentions 12 pages of history.'));
  assert.deepEqual(found, []);
});

test('missing Verification section stores nothing', () => {
  assert.deepEqual(findStoredCounts('# SPEC\n\n- 325 tests\n'), []);
});

test('parseTestSummary reads the node:test summary block', () => {
  const out = 'ℹ tests 399\nℹ suites 0\nℹ pass 399\nℹ fail 0\n';
  assert.deepEqual(parseTestSummary(out), { tests: 399, pass: 399, fail: 0 });
});

test('parseTestSummary rejects output with no summary', () => {
  assert.equal(parseTestSummary('tests 399 passed somehow\n'), null);
});

test('the real SPEC.md Verification section stores no counts', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const text = readFileSync(join(root, 'SPEC.md'), 'utf8');
  assert.deepEqual(findStoredCounts(text), []);
});
