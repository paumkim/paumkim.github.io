import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// merge-next's advancement guard must recognize the same test suite the
// advancement checklist counts: test/ or tests/ source files, or *.test.*
// anywhere. A repo whose suite lives in tests/ used to skip the checklist
// silently because the guard only looked for test/.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mergeNext = join(root, 'packages/coordinator/bin/merge-next.sh');

const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

function treeHasTests(dir: string): boolean {
  const script = `source ${quote(mergeNext)}; tree_has_tests ${quote(dir)}`;
  try {
    execFileSync('bash', ['-c', script], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function fixture(): string {
  return mkdtempSync(join(tmpdir(), 'merge-next-tests-'));
}

test('a test/ directory counts as a test suite', () => {
  const dir = fixture();
  mkdirSync(join(dir, 'test'));
  assert.equal(treeHasTests(dir), true);
});

test('a tests/ directory counts as a test suite', () => {
  const dir = fixture();
  mkdirSync(join(dir, 'tests'));
  assert.equal(treeHasTests(dir), true);
});

test('tracked *.test.ts files count without a test directory', () => {
  const dir = fixture();
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'example.test.ts'), '');
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'add', 'src/example.test.ts']);
  execFileSync('git', [
    '-C', dir,
    '-c', 'user.email=test@example.com',
    '-c', 'user.name=test',
    'commit', '-q', '-m', 'fixture',
  ]);
  assert.equal(treeHasTests(dir), true);
});

test('a tree with no test suite does not count', () => {
  const dir = fixture();
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'index.ts'), '');
  assert.equal(treeHasTests(dir), false);
});
