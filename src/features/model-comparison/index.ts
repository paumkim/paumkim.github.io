export {
  DEFAULT_RADAR_CENTER,
  DEFAULT_RADAR_RADIUS,
  DEFAULT_SCORE_DIRECTION,
  buildRadarGeometry,
  comparisonCriteria,
  comparisonMetadata,
  criterionDirection,
  normalizeScore,
  normalizeScoreWithDirection,
  normalizeValues,
  normalizeValuesWithDirection,
  scoreEntryFor,
  scoreFor,
  type ComparisonRecordMetadata,
  type ComparisonScore,
  type ComparisonScoreMetadata,
  type ModelComparison,
  type ScoreDirection,
  type Point,
  type RadarAxis,
  type RadarGeometry,
  type RadarOptions,
  type RadarPoint,
  type RadarSeries,
} from './comparison';
export { getModelComparison } from './data';
export { default as ComparisonTable } from './ComparisonTable.astro';
export { default as RadarChart } from './RadarChart.astro';
export { default as ModelComparisonView } from './ModelComparisonView.astro';
export { default as ReferenceBenchmark } from './ReferenceBenchmark.astro';
