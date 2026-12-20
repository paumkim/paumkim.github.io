/** Whether larger or smaller raw values are preferable for a criterion. */
export type ScoreDirection = 'higher' | 'lower';

/** Optional units and direction metadata attached to an individual score. */
export interface ComparisonScoreMetadata {
  unit?: string;
  direction?: ScoreDirection;
}

/** Optional provenance and task metadata attached to a comparison record. */
export interface ComparisonRecordMetadata {
  provider?: string;
  model?: string;
  task?: string;
  source?: string;
  sourceUrl?: string;
  date?: string;
}

/** A raw value for one labeled comparison axis. */
export interface ComparisonScore extends ComparisonScoreMetadata {
  label: string;
  value: number;
}

/** One model and the scores recorded for it. */
export interface ModelComparison extends ComparisonRecordMetadata {
  id: string;
  name: string;
  scores: readonly ComparisonScore[];
}

export interface Point {
  x: number;
  y: number;
}

export interface RadarAxis {
  label: string;
  end: Point;
  labelEnd: Point;
}

export interface RadarPoint extends Point {
  label: string;
  value: number;
  normalized: number;
  unit?: string;
  direction?: ScoreDirection;
}

export interface RadarSeries {
  id: string;
  name: string;
  /** Available scores only; missing scores are never drawn as zero. */
  points: RadarPoint[];
  complete: boolean;
}

export interface RadarGeometry {
  criteria: string[];
  center: Point;
  radius: number;
  axes: RadarAxis[];
  /** Polygon point strings for the 25%, 50%, 75%, and 100% grid rings. */
  grid: string[];
  series: RadarSeries[];
}

export interface RadarOptions {
  center?: Point;
  radius?: number;
}

export const DEFAULT_RADAR_CENTER: Point = { x: 240, y: 240 };
export const DEFAULT_RADAR_RADIUS = 150;
export const DEFAULT_SCORE_DIRECTION: ScoreDirection = 'higher';

const LABEL_OFFSET = 28;
const GRID_LEVELS = [0.25, 0.5, 0.75, 1] as const;

/** Keep the first occurrence of each axis label, in content order. */
export function comparisonCriteria(models: readonly ModelComparison[]): string[] {
  const criteria: string[] = [];
  for (const model of models) {
    for (const score of model.scores) {
      if (!criteria.includes(score.label)) criteria.push(score.label);
    }
  }
  return criteria;
}

/** Return a raw score, or undefined when that model has no value for the axis. */
export function scoreFor(model: ModelComparison, label: string): number | undefined {
  return model.scores.find((score) => score.label === label)?.value;
}

/** Return the complete score, including optional unit and direction metadata. */
export function scoreEntryFor(
  model: ModelComparison,
  label: string,
): ComparisonScore | undefined {
  return model.scores.find((score) => score.label === label);
}

/** Return only the provenance fields that were supplied on a record. */
export function comparisonMetadata(record: ModelComparison): ComparisonRecordMetadata {
  return {
    ...(record.provider === undefined ? {} : { provider: record.provider }),
    ...(record.model === undefined ? {} : { model: record.model }),
    ...(record.task === undefined ? {} : { task: record.task }),
    ...(record.source === undefined ? {} : { source: record.source }),
    ...(record.sourceUrl === undefined ? {} : { sourceUrl: record.sourceUrl }),
    ...(record.date === undefined ? {} : { date: record.date }),
  };
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Scale one raw value to the radar's 0–1 radius.
 *
 * Each criterion is normalized against its own observed minimum and maximum.
 * A constant criterion uses the midpoint so it does not look like missing data.
 */
export function normalizeScore(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return 0;
  if (min === max) return 0.5;
  return clamp((value - min) / (max - min));
}

/** Normalize one criterion while preserving the input order. */
export function normalizeValues(values: readonly number[]): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (min === Infinity) return values.map(() => 0);
  return values.map((value) => normalizeScore(value, min, max));
}

/** Normalize with an explicit direction; omitted direction defaults to higher. */
export function normalizeScoreWithDirection(
  value: number,
  min: number,
  max: number,
  direction: ScoreDirection = DEFAULT_SCORE_DIRECTION,
): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return 0;
  const normalized = normalizeScore(value, min, max);
  return direction === 'lower' ? 1 - normalized : normalized;
}

/** Normalize a criterion without changing the existing higher-is-better API. */
export function normalizeValuesWithDirection(
  values: readonly number[],
  direction: ScoreDirection = DEFAULT_SCORE_DIRECTION,
): number[] {
  const normalized = normalizeValues(values);
  return values.map((value, index) =>
    direction === 'lower' && Number.isFinite(value)
      ? 1 - (normalized[index] ?? 0)
      : (normalized[index] ?? 0),
  );
}

/**
 * Read the direction shared by an axis's scores. Missing metadata is higher by
 * default; conflicting explicit directions fall back to that safe default.
 */
export function criterionDirection(
  models: readonly ModelComparison[],
  label: string,
): ScoreDirection {
  let direction: ScoreDirection | undefined;
  for (const model of models) {
    const candidate = scoreEntryFor(model, label)?.direction;
    if (!candidate) continue;
    if (direction && direction !== candidate) return DEFAULT_SCORE_DIRECTION;
    direction = candidate;
  }
  return direction ?? DEFAULT_SCORE_DIRECTION;
}

function round(value: number): number {
  return Number(value.toFixed(3));
}

function pointAt(
  center: Point,
  radius: number,
  index: number,
  count: number,
  scale = 1,
): Point {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return {
    x: round(center.x + Math.cos(angle) * radius * scale),
    y: round(center.y + Math.sin(angle) * radius * scale),
  };
}

function polygonPoints(count: number, center: Point, radius: number, scale: number): string {
  if (count < 3) return '';
  return Array.from({ length: count }, (_, index) => {
    const point = pointAt(center, radius, index, count, scale);
    return `${point.x},${point.y}`;
  }).join(' ');
}

/**
 * Build all SVG geometry without touching Astro or the browser.
 *
 * Axes start at twelve o'clock and proceed clockwise. A series with missing
 * scores is marked incomplete and has no closing polygon; its available points
 * remain visible, and the raw-value table identifies the gaps.
 */
export function buildRadarGeometry(
  models: readonly ModelComparison[],
  options: RadarOptions = {},
): RadarGeometry {
  const criteria = comparisonCriteria(models);
  const center = options.center ? { ...options.center } : { ...DEFAULT_RADAR_CENTER };
  const radius = Math.max(0, options.radius ?? DEFAULT_RADAR_RADIUS);
  const axes = criteria.map((label, index) => ({
    label,
    end: pointAt(center, radius, index, criteria.length),
    labelEnd: pointAt(center, radius + LABEL_OFFSET, index, criteria.length),
  }));

  const ranges = new Map<string, { min: number; max: number }>();
  const directions = new Map<string, ScoreDirection>();
  for (const label of criteria) {
    let min = Infinity;
    let max = -Infinity;
    for (const model of models) {
      const value = scoreFor(model, label);
      if (value === undefined || !Number.isFinite(value)) continue;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    ranges.set(label, Number.isFinite(min) ? { min, max } : { min: 0, max: 0 });
    directions.set(label, criterionDirection(models, label));
  }

  const series = models.map((model): RadarSeries => {
    const points: RadarPoint[] = [];
    criteria.forEach((label, index) => {
      const score = scoreEntryFor(model, label);
      if (!score) return;
      const range = ranges.get(label) ?? { min: 0, max: 0 };
      const direction = directions.get(label) ?? DEFAULT_SCORE_DIRECTION;
      const normalized = normalizeScoreWithDirection(
        score.value,
        range.min,
        range.max,
        direction,
      );
      points.push({
        label,
        value: score.value,
        normalized,
        ...(score.unit === undefined ? {} : { unit: score.unit }),
        ...(score.direction === undefined ? {} : { direction: score.direction }),
        ...pointAt(center, radius, index, criteria.length, normalized),
      });
    });
    return {
      id: model.id,
      name: model.name,
      points,
      complete: criteria.length > 0 && points.length === criteria.length,
    };
  });

  return {
    criteria,
    center,
    radius,
    axes,
    grid: GRID_LEVELS.map((level) => polygonPoints(criteria.length, center, radius, level)),
    series,
  };
}
