import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importGraph as realGraph, importSpecifiers, resolveSpecifier } from '../script/import-graph.mjs';
import { boundaryViolations, layerOf } from '../script/boundary-rules.mjs';

// ADR 0001 says the slice rule is enforced, not just documented. These cases
// pin the enforcement itself: the policy on synthetic edges, the graph reader on
// synthetic files, and the real src/ tree staying clean.

test('layers map from paths: pages are app, feature files are features, shared is shared', () => {
  assert.deepEqual(layerOf('pages/index.astro'), { layer: 'app' });
  assert.deepEqual(layerOf('content.config.ts'), { layer: 'app' });
  assert.deepEqual(layerOf('features/work/projects.ts'), { layer: 'feature', name: 'work' });
  assert.deepEqual(layerOf('features/work/index.ts'), { layer: 'feature', name: 'work' });
  assert.deepEqual(layerOf('shared/prompt/trace.ts'), { layer: 'shared' });
});

test('a clean slice tree has no violations', () => {
  const edges = [
    { from: 'pages/index.astro', specifier: '../features/work/index', to: 'features/work/index.ts' },
    { from: 'features/work/index.ts', specifier: './projects', to: 'features/work/projects.ts' },
    { from: 'features/work/projects.ts', specifier: '../../shared/url', to: 'shared/url.ts' },
    { from: 'shared/prompt/trace.ts', specifier: 'node:path', to: null },
  ];
  assert.deepEqual(boundaryViolations(edges), []);
});

test('shared importing a feature is a violation', () => {
  const violations = boundaryViolations([
    { from: 'shared/layout/Base.astro', specifier: '../../features/work', to: 'features/work/index.ts' },
  ]);
  assert.equal(violations.length, 1);
  assert.match(violations[0], /shared imports a feature/);
});

test('shared importing app code is a violation', () => {
  const violations = boundaryViolations([
    { from: 'shared/url.ts', specifier: '../pages/index.astro', to: 'pages/index.astro' },
  ]);
  assert.equal(violations.length, 1);
  assert.match(violations[0], /shared imports app code/);
});

test('a feature importing app code is a violation', () => {
  const violations = boundaryViolations([
    { from: 'features/about/record.ts', specifier: '../../pages/about.astro', to: 'pages/about.astro' },
  ]);
  assert.equal(violations.length, 1);
  assert.match(violations[0], /feature imports app code/);
});

test('a cross-feature import must go through the feature index', () => {
  const deep = boundaryViolations([
    { from: 'features/about/record.ts', specifier: '../work/projects', to: 'features/work/projects.ts' },
  ]);
  assert.equal(deep.length, 1);
  assert.match(deep[0], /cross-feature import must go through features\/work\/index\.ts/);

  const viaIndex = boundaryViolations([
    { from: 'features/about/record.ts', specifier: '../work/index', to: 'features/work/index.ts' },
  ]);
  assert.deepEqual(viaIndex, []);
});

test('app importing feature internals is a violation; the index is fine', () => {
  const deep = boundaryViolations([
    { from: 'pages/about.astro', specifier: '../features/about/record', to: 'features/about/record.ts' },
  ]);
  assert.equal(deep.length, 1);
  assert.match(deep[0], /app imports feature internals/);

  const viaIndex = boundaryViolations([
    { from: 'pages/about.astro', specifier: '../features/about', to: 'features/about/index.ts' },
  ]);
  assert.deepEqual(viaIndex, []);
});

test('specifier reading covers static, re-export, and dynamic imports', () => {
  const source = [
    "import Base from '../shared/layout/Base.astro';",
    "import type { X } from './x.ts';",
    "export { y } from './y';",
    "import './side-effect.css';",
    "const lazy = () => import('../shared/prompt/play');",
    "const notAnImport = 'import x from \\'./fake\\'';",
  ].join('\n');
  assert.deepEqual(importSpecifiers(source), [
    '../shared/layout/Base.astro',
    './x.ts',
    './y',
    './side-effect.css',
    '../shared/prompt/play',
  ]);
});

test('a template interpolation with braces does not swallow the code after it', () => {
  // The PromptBar's mailto template: `...${email}?subject=${encodeURIComponent(subject)}`
  // sits above the client script's imports. A tokenizer that keeps the closing
  // brace inside the interpolation loses every import below it.
  const source = [
    'const mail = `mailto:${email}?subject=${encodeURIComponent(subject)}`;',
    'const nested = `${count === 1 ? `one` : `many`}`;',
    "import { converse } from '../prompt/conversation';",
  ].join('\n');
  assert.deepEqual(importSpecifiers(source), ['../prompt/conversation']);
});

test('an import written in a comment is not an edge', () => {
  const source = [
    "// import { gone } from './commented';",
    "/* import { alsoGone } from './block-commented'; */",
    "import { real } from './real';",
  ].join('\n');
  assert.deepEqual(importSpecifiers(source), ['./real']);
});

test('a regex literal does not swallow the imports after it', () => {
  // A quote, backtick, or "//" inside a regex is literal text, not a string,
  // template, or comment opener. The tree already holds all three shapes
  // (calc.ts replaces /['']/g, knowledge.ts /[*_`>#]/g and /https?:\/\/\S+/g);
  // a scan that misreads one loses every import below it — a false green.
  const source = [
    "const tick = /'/g;",
    'const cls = /[`>#]/g;',
    'const url = /https?:\\/\\//g;',
    'function f() { return /"/g.test(tick); }',
    "import { real } from './real';",
    'const q = (1 + 2) / 3;',
    'const r = a1 / b2 / c3;',
    'const s = tick.length / 2;',
    "import { also } from './also';",
  ].join('\n');
  assert.deepEqual(importSpecifiers(source), ['./real', './also']);
});

test('resolution follows extensions, index files, and the TypeScript .js rewrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'boundaries-'));
  try {
    mkdirSync(join(dir, 'feature'));
    writeFileSync(join(dir, 'feature', 'index.ts'), '');
    writeFileSync(join(dir, 'feature', 'record.ts'), '');
    writeFileSync(join(dir, 'feature', 'About.astro'), '');
    const from = join(dir, 'feature', 'index.ts');

    assert.equal(resolveSpecifier(from, './record'), join(dir, 'feature', 'record.ts'));
    assert.equal(resolveSpecifier(from, './record.js'), join(dir, 'feature', 'record.ts'));
    assert.equal(resolveSpecifier(from, './About.astro'), join(dir, 'feature', 'About.astro'));
    assert.equal(resolveSpecifier(from, '.'), join(dir, 'feature', 'index.ts'));
    assert.equal(resolveSpecifier(from, './missing'), null);
    assert.equal(resolveSpecifier(from, 'astro:content'), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the real src/ tree obeys the slice rule', () => {
  const root = new URL('../src/', import.meta.url);
  const edges = realGraph(root.pathname);
  assert.ok(edges.length > 0, 'the graph should find imports');
  assert.deepEqual(boundaryViolations(edges), []);
});
