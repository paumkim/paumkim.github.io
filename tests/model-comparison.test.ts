import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildRadarGeometry,
  comparisonMetadata,
  normalizeScoreWithDirection,
  normalizeValues,
  normalizeValuesWithDirection,
  scoreEntryFor,
  scoreFor,
  type ModelComparison,
} from '../src/features/model-comparison/comparison.ts';

// Synthetic fixtures only. They exercise geometry without publishing benchmark results.
const fixtures: ModelComparison[] = [
  {
    id: 'fixture-a',
    name: 'Fixture A',
    scores: [
      { label: 'Speed', value: 0 },
      { label: 'Quality', value: 5 },
      { label: 'Cost', value: 10 },
    ],
  },
  {
    id: 'fixture-b',
    name: 'Fixture B',
    scores: [
      { label: 'Speed', value: 10 },
      { label: 'Quality', value: 5 },
      { label: 'Cost', value: 0 },
    ],
  },
];

const lowerFixtures: ModelComparison[] = [
  {
    id: 'fixture-low-cost',
    name: 'Fixture low cost',
    scores: [
      { label: 'Cost', value: 2, unit: 'USD', direction: 'lower' },
      { label: 'Latency', value: 100, unit: 'ms', direction: 'lower' },
      { label: 'Quality', value: 5, direction: 'higher' },
    ],
  },
  {
    id: 'fixture-high-cost',
    name: 'Fixture high cost',
    scores: [
      { label: 'Cost', value: 10, unit: 'USD', direction: 'lower' },
      { label: 'Latency', value: 300, unit: 'ms', direction: 'lower' },
      { label: 'Quality', value: 5, direction: 'higher' },
    ],
  },
];

const metadataFixture: ModelComparison = {
  id: 'fixture-metadata',
  name: 'Fixture metadata',
  provider: 'Fixture Provider',
  model: 'Fixture Model',
  task: 'Fixture Task',
  source: 'Fixture Source',
  sourceUrl: 'https://example.com/fixture-source',
  date: '2026-01-02',
  scores: [{ label: 'Cost', value: 2, unit: 'USD', direction: 'lower' }],
};

test('normalization scales each criterion to the radar radius', () => {
  assert.deepEqual(normalizeValues([0, 5, 10]), [0, 0.5, 1]);
  assert.deepEqual(normalizeValues([-10, 0, 10]), [0, 0.5, 1]);
  assert.deepEqual(normalizeValues([4, 4]), [0.5, 0.5]);
  assert.deepEqual(normalizeValues([]), []);
});

test('lower-is-better normalization plots lower raw values farther out', () => {
  assert.deepEqual(normalizeValuesWithDirection([2, 10], 'lower'), [1, 0]);
  assert.deepEqual(normalizeValuesWithDirection([2, 10]), [0, 1]);
  assert.equal(normalizeScoreWithDirection(2, 2, 10, 'lower'), 1);
  assert.equal(normalizeScoreWithDirection(10, 2, 10, 'lower'), 0);
  assert.equal(normalizeScoreWithDirection(2, 2, 10), 0);

  const geometry = buildRadarGeometry(lowerFixtures);
  const lowCost = geometry.series[0].points.find((point) => point.label === 'Cost');
  const highCost = geometry.series[1].points.find((point) => point.label === 'Cost');
  const lowLatency = geometry.series[0].points.find((point) => point.label === 'Latency');
  const highLatency = geometry.series[1].points.find((point) => point.label === 'Latency');
  assert.equal(lowCost?.normalized, 1);
  assert.equal(highCost?.normalized, 0);
  assert.equal(lowLatency?.normalized, 1);
  assert.equal(highLatency?.normalized, 0);
});

test('curated metadata and score metadata remain available to the table', () => {
  assert.deepEqual(comparisonMetadata(metadataFixture), {
    provider: 'Fixture Provider',
    model: 'Fixture Model',
    task: 'Fixture Task',
    source: 'Fixture Source',
    sourceUrl: 'https://example.com/fixture-source',
    date: '2026-01-02',
  });
  assert.deepEqual(
    comparisonMetadata({ id: 'fixture-empty', name: 'Fixture empty', scores: [] }),
    {},
  );
  const score = scoreEntryFor(metadataFixture, 'Cost');
  assert.equal(score?.unit, 'USD');
  assert.equal(score?.direction, 'lower');

  const table = readFileSync(
    new URL('../src/features/model-comparison/ComparisonTable.astro', import.meta.url),
    'utf8',
  );
  for (const field of ['provider', 'model', 'task', 'source', 'sourceUrl', 'date']) {
    assert.match(table, new RegExp(`metadata\\.${field}`));
  }
  assert.match(table, /score\.unit/);
  assert.match(table, /score\.direction/);
});

test('radar geometry labels axes and places normalized points', () => {
  const geometry = buildRadarGeometry(fixtures, {
    center: { x: 100, y: 100 },
    radius: 80,
  });

  assert.deepEqual(geometry.criteria, ['Speed', 'Quality', 'Cost']);
  assert.deepEqual(
    geometry.axes.map((axis) => axis.label),
    ['Speed', 'Quality', 'Cost'],
  );
  assert.equal(geometry.grid.length, 4);

  const first = geometry.series[0].points[0];
  const second = geometry.series[1].points[0];
  assert.equal(first.normalized, 0);
  assert.deepEqual({ x: first.x, y: first.y }, { x: 100, y: 100 });
  assert.equal(second.normalized, 1);
  assert.deepEqual({ x: second.x, y: second.y }, { x: 100, y: 20 });
});

test('missing scores stay missing instead of becoming zero-radius results', () => {
  const partial: ModelComparison[] = [
    {
      id: 'partial-a',
      name: 'Partial A',
      scores: [{ label: 'Speed', value: 1 }],
    },
    fixtures[1],
  ];
  const geometry = buildRadarGeometry(partial);

  assert.equal(scoreFor(partial[0], 'Quality'), undefined);
  assert.equal(geometry.series[0].complete, false);
  assert.equal(geometry.series[0].points.length, 1);
  assert.equal(geometry.series[1].complete, true);
});

test('the shipped dataset is empty and the page has an empty state and project link', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(read('../content/model-comparison.json')), []);
  assert.deepEqual(buildRadarGeometry([]).series, []);
  assert.match(read('../src/features/model-comparison/ModelComparisonView.astro'), /No comparison results yet/);
  assert.match(read('../content/projects/model-lab.md'), /\]\(\.\.\/model-comparison\/\)/);
});

test('the reference image credits its creator and links to the original post', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const component = read('../src/features/model-comparison/ReferenceBenchmark.astro');
  assert.match(component, /https:\/\/x\.com\/J0_mart/);
  assert.match(component, /https:\/\/x\.com\/J0_mart\/status\/2134686863214469402/);
  assert.match(component, /Reference image by/);
  assert.match(component, /model-comparison-reference\.jpg/);
  assert.match(read('../src/pages/work/model-comparison.astro'), /ReferenceBenchmark/);
  assert.ok(readFileSync(new URL('../public/images/model-comparison-reference.jpg', import.meta.url)).length > 0);
});
