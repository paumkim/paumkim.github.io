import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coordinator = join(root, 'packages/coordinator/bin/coordinator');

function git(dir: string, args: string[]): string {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

function fixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'coordinator-saved-'));
  execFileSync('git', ['init', '-q', dir]);
  git(dir, ['config', 'user.email', 'test@example.com']);
  git(dir, ['config', 'user.name', 'Test']);
  writeFileSync(join(dir, 'tracked.txt'), 'before\n');
  git(dir, ['add', 'tracked.txt']);
  git(dir, ['commit', '-q', '-m', 'fixture']);
  return dir;
}

function saved(dir: string, args: string[] = []) {
  return spawnSync(coordinator, ['saved', ...args], {
    cwd: dir,
    encoding: 'utf8',
  });
}

test('saved reports an empty preserved-work inventory', () => {
  const result = saved(fixture(), ['--json']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { count: 0, refs: [] });
});

test('saved lists the ref, slug, epoch, and recovery command', () => {
  const dir = fixture();
  writeFileSync(join(dir, 'tracked.txt'), 'after\n');
  git(dir, ['stash', 'push', '-q', '-m', 'saved fixture']);
  const sha = git(dir, ['rev-parse', 'refs/stash']);
  git(dir, ['update-ref', 'refs/coordinator/saved/example-1700000000', sha]);

  const json = saved(dir, ['--json']);
  assert.equal(json.status, 0, json.stderr);
  const inventory = JSON.parse(json.stdout);
  assert.equal(inventory.count, 1);
  assert.equal(inventory.refs[0].ref, 'refs/coordinator/saved/example-1700000000');
  assert.equal(inventory.refs[0].sha, sha);
  assert.equal(inventory.refs[0].slug, 'example');
  assert.equal(inventory.refs[0].epoch, 1700000000);

  const text = saved(dir);
  assert.equal(text.status, 0, text.stderr);
  assert.match(
    text.stdout,
    /recover: git stash apply refs\/coordinator\/saved\/example-1700000000/,
  );
});
