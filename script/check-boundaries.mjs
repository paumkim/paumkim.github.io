#!/usr/bin/env node
/**
 * Boundary check: the import graph of src/ obeys `app -> features -> shared`
 * (ADR 0001, CONVENTIONS.md rule 4).
 *
 * The rule is checked over the real import graph instead of a linter: every
 * relative import is resolved to its file, each file is mapped to a layer, and
 * any edge against the one-way direction (or a cross-feature import that skips
 * the feature's index.ts) fails. This needs no extra dependency and encodes the
 * same rule as a stack-specific tool would.
 *
 * Run: node script/check-boundaries.mjs
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { importGraph } from './import-graph.mjs';
import { boundaryViolations } from './boundary-rules.mjs';

const root = process.cwd();
const src = join(root, 'src');

if (!existsSync(src)) {
  // A content-only checkout has no module graph to guard.
  process.stdout.write('check-boundaries: no src/ directory; nothing to check.\n');
  process.exit(0);
}

const edges = importGraph(src);
const violations = boundaryViolations(edges);

if (violations.length > 0) {
  process.stderr.write(`check-boundaries: ${violations.length} violation(s)\n`);
  for (const violation of violations) process.stderr.write(`  - ${violation}\n`);
  process.exit(1);
}

const checked = edges.filter((edge) => edge.to).length;
process.stdout.write(
  `check-boundaries: ok - ${checked} internal import(s) obey app -> features -> shared; cross-feature only via index.ts\n`,
);
