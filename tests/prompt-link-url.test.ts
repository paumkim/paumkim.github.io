import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const bar = readFileSync(
  new URL('../src/shared/layout/PromptBar.astro', import.meta.url),
  'utf8',
);

const match = bar.match(
  /const hrefFromSite = \(path: string\): string => \{[\s\S]*?\n    \};/,
);
assert.ok(match, 'the Prompt bar keeps its site-link prefix function');
const functionSource = match[0]
  .replace(
    'const hrefFromSite = (path: string): string =>',
    'const hrefFromSite = (path) =>',
  )
  .replace(/;\s*$/, '');
const makeHrefFromSite = (base: string) =>
  runInNewContext(`${functionSource}\nhrefFromSite;`, {
    form: { getAttribute: () => base },
  });

test('prompt links do not prefix a project-site base twice', () => {
  for (const base of ['/repo', '/repo/']) {
    const hrefFromSite = makeHrefFromSite(base);
    assert.equal(hrefFromSite('/repo/about/'), '/repo/about/');
    assert.equal(hrefFromSite('/about/'), '/repo/about/');
    assert.equal(hrefFromSite('/repository/about/'), '/repo/repository/about/');
  }
});
