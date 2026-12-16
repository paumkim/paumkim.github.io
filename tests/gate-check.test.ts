import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The coordinator's merged-tree gate is this repo's `check` script
// (`bun run check`); its docs fold also skips its standalone spec probe
// only when the check chain names check:spec. So `check` must carry every
// machine gate SPEC.md's Verification section lists — typecheck,
// boundaries, generated-file freshness, the test suite (also re-run inside
// check:spec, which spawns `npm test`), and the build whose postbuild runs
// the sitemap guard. The read-only --check gates come before build so the
// build's prebuild regenerators cannot mask drift by rewriting first.
// This test reads package.json only and never spawns `check`: check runs
// the suite, and the suite spawning check would recurse.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
};
const chain = pkg.scripts.check ?? '';
const segments = chain.split('&&').map((s) => s.trim());

test('check chain carries every Verification machine gate, in order', () => {
  const expected = [
    'astro check',
    'npm run check:boundaries',
    'npm run knowledge:check',
    'npm run typo-guard:check',
    'npm test',
    'npm run check:spec',
    'npm run build',
  ];
  let at = -1;
  for (const segment of expected) {
    const idx = segments.indexOf(segment);
    assert.ok(idx > at, `check chain has "${segment}" after the previous gate (chain: ${chain})`);
    at = idx;
  }
});

test('check chain never invokes itself (no recursion through the suite)', () => {
  for (const segment of segments) {
    assert.notEqual(segment, 'npm run check');
    assert.notEqual(segment, 'bun run check');
    assert.notEqual(segment, 'npm run gate');
  }
});
