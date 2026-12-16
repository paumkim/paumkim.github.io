/**
 * Spec count probe — the coordinator's gate-time count check.
 *
 * Counts are COMPUTED at gate time; no count is stored in SPEC.md, so
 * there is no marker to hand-bump or re-count (coordinator invariant 4).
 * This probe exits 1 when SPEC.md's Verification section stores a
 * test/file/page count (stored counts go stale silently — the section
 * once claimed 325 tests while the suite ran 399), or when `npm test`
 * is red or its summary cannot be parsed. Exit 0 means green.
 *
 * Run: bun script/gate/spec-check.ts   (also works under node)
 */

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface StoredCount {
  line: number;
  match: string;
  rule: string;
}

export interface TestSummary {
  tests: number;
  pass: number;
  fail: number;
}

const RULES: Array<{ rule: string; re: RegExp }> = [
  { rule: 'test count', re: /\b\d+\s+tests\b/ },
  { rule: 'file count', re: /\(\d+\s+files\)/ },
  { rule: 'page count', re: /\b\d+\s+page\(s\)/ },
  { rule: 'page count', re: /\b\d+\s+pages\b/ },
];

/** Lines of the `## Verification` section: [startLine, endLine) in 0-based indices, or null. */
export function verificationSpan(lines: string[]): [number, number] | null {
  const start = lines.findIndex((l) => /^##\s+Verification\b/.test(l));
  if (start === -1) return null;
  let end = lines.length;
  for (let idx = start + 1; idx < lines.length; idx++) {
    if (/^##\s+/.test(lines[idx])) { end = idx; break; }
  }
  return [start, end];
}

/** Stored gate counts inside the Verification section only; prose elsewhere is not a gate claim. */
export function findStoredCounts(specText: string): StoredCount[] {
  const lines = specText.split('\n');
  const span = verificationSpan(lines);
  if (!span) return [];
  const [start, end] = span;
  const found: StoredCount[] = [];
  for (let idx = start; idx < end; idx++) {
    for (const { rule, re } of RULES) {
      const match = lines[idx].match(re);
      if (match) found.push({ line: idx + 1, match: match[0], rule });
    }
  }
  return found;
}

/** Parse the node:test summary block (`ℹ tests N` / `ℹ pass N` / `ℹ fail N`). */
export function parseTestSummary(output: string): TestSummary | null {
  const grab = (key: string): number | null => {
    const match = output.match(new RegExp(`(?:^|\\n)[^\\S\\n]*ℹ\\s+${key}\\s+(\\d+)`));
    return match ? Number(match[1]) : null;
  };
  const tests = grab('tests');
  const pass = grab('pass');
  const fail = grab('fail');
  if (tests === null || pass === null || fail === null) return null;
  return { tests, pass, fail };
}

export function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), '..', '..');
}

export function main(): number {
  const root = repoRoot();
  let red = false;

  const specText = readFileSync(join(root, 'SPEC.md'), 'utf8');
  const stored = findStoredCounts(specText);
  for (const hit of stored) {
    console.error(`spec-check: stored ${hit.rule} "${hit.match}" at SPEC.md:${hit.line} (counts are computed at gate time, none stored)`);
    red = true;
  }

  const run = spawnSync('npm', ['test'], { cwd: root, encoding: 'utf8' });
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`;
  const summary = parseTestSummary(output);
  if (run.status !== 0 || !summary || summary.fail !== 0) {
    console.error('spec-check: test suite is not green (run: npm test)');
    red = true;
  }
  const computed = summary
    ? `tests=${summary.tests} pass=${summary.pass} fail=${summary.fail}`
    : 'tests=unparsed pass=unparsed fail=unparsed';
  console.log(`spec-check: computed ${computed} stored-counts=${stored.length}`);
  return red ? 1 : 0;
}

const invokedDirectly = process.argv[1] !== undefined
  && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  process.exit(main());
}
