import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  usageForProject,
  usageText,
  type OpenCodeUsage,
  type UsageSnapshots,
} from '../src/features/usage/usage.ts';

// Fixtures are synthetic test data, not public usage values. A missing entry,
// a partial entry, and a complete entry exercise the row's three states.
const fixtures: Record<'missing' | 'partial' | 'complete', UsageSnapshots> = {
  missing: {},
  partial: { 'goal-loop': { tokens: 42, costUsd: null } },
  complete: { 'goal-loop': { tokens: 12345, costUsd: 1.25 } },
};

test('a missing public snapshot produces no usage metadata', () => {
  assert.equal(usageForProject(fixtures.missing, 'goal-loop', true), undefined);
  assert.equal(usageForProject(undefined, 'goal-loop', true), undefined);
});

test('a partial snapshot keeps available values and marks unavailable values', () => {
  const usage = usageForProject(fixtures.partial, 'goal-loop', true);
  assert.deepEqual(usage, { tokens: 42, costUsd: null });
  assert.equal(usageText(usage!), 'Tokens: 42 · OpenCode cost: unavailable');
  assert.equal(
    usageText({ tokens: null, costUsd: 0.5 } satisfies OpenCodeUsage),
    'Tokens: unavailable · OpenCode cost: $0.50',
  );
  assert.equal(usageText({}), 'Tokens: unavailable · OpenCode cost: unavailable');
});

test('a complete snapshot renders tokens and OpenCode cost, including zero', () => {
  const usage = usageForProject(fixtures.complete, 'goal-loop', true);
  assert.equal(usageText(usage!), 'Tokens: 12,345 · OpenCode cost: $1.25');
  assert.equal(usageText({ tokens: 0, costUsd: 0 }), 'Tokens: 0 · OpenCode cost: $0.00');
});

test('a private project never renders a matching snapshot', () => {
  assert.equal(usageForProject(fixtures.complete, 'goal-loop', false), undefined);
});

test('project rows load snapshots and render only matching public entries', () => {
  const list = readFileSync(
    new URL('../src/features/work/ProjectList.astro', import.meta.url),
    'utf8',
  );
  assert.match(list, /getUsageSnapshots/);
  assert.match(list, /usageForProject\(usage, project\.id, isPublic\)/);
  assert.match(list, /<UsageMeta usage=\{snapshot\} \/>/);
});

test('the content schema keeps token and USD cost units and unavailable values explicit', () => {
  const config = readFileSync(new URL('../src/content.config.ts', import.meta.url), 'utf8');
  assert.match(config, /tokens: z\.number\(\)\.int\(\)\.nonnegative\(\)\.nullable\(\)\.optional\(\)/);
  assert.match(config, /costUsd: z\.number\(\)\.nonnegative\(\)\.nullable\(\)\.optional\(\)/);
  assert.deepEqual(
    JSON.parse(readFileSync(new URL('../content/usage.json', import.meta.url), 'utf8')),
    {},
  );
});
