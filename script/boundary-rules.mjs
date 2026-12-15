/**
 * The vertical-slice import rule (ADR 0001), as a pure policy over the graph.
 *
 * `app -> features -> shared` means:
 * - shared imports nothing from features or app;
 * - a feature imports shared, its own files, and another feature only through
 *   that feature's public index.ts;
 * - app imports shared and feature index.ts files, never feature internals.
 *
 * `boundaryViolations` takes import-graph edges ({ from, specifier, to }) and
 * returns one readable line per broken edge. Bare specifiers (external
 * packages) have no target and are skipped.
 */

/** The layer a source path belongs to: app, feature (with its name), or shared. */
export function layerOf(path) {
  if (path.startsWith('pages/') || path === 'content.config.ts') return { layer: 'app' };
  const feature = path.match(/^features\/([^/]+)\//);
  if (feature) return { layer: 'feature', name: feature[1] };
  if (path.startsWith('shared/')) return { layer: 'shared' };
  // Anything else at the src root is entry wiring, held to the app's rules.
  return { layer: 'app' };
}

const isIndex = (path) => /^features\/[^/]+\/index\.[^/]+$/.test(path);

/** One line per edge that breaks the one-way rule; empty when the tree is clean. */
export function boundaryViolations(edges) {
  const violations = [];
  for (const { from, to } of edges) {
    if (!to) continue;
    const source = layerOf(from);
    const target = layerOf(to);

    if (source.layer === 'shared' && target.layer !== 'shared') {
      violations.push(
        `${from} -> ${to}: shared imports ${target.layer === 'feature' ? 'a feature' : 'app code'} (one-way: app -> features -> shared)`,
      );
      continue;
    }

    if (source.layer === 'feature' && target.layer === 'app') {
      violations.push(`${from} -> ${to}: a feature imports app code (one-way: app -> features -> shared)`);
      continue;
    }

    if (source.layer === 'feature' && target.layer === 'feature' && target.name !== source.name && !isIndex(to)) {
      violations.push(`${from} -> ${to}: cross-feature import must go through features/${target.name}/index.ts`);
      continue;
    }

    if (source.layer === 'app' && target.layer === 'feature' && !isIndex(to)) {
      violations.push(`${from} -> ${to}: app imports feature internals (import features/${target.name}/index.ts instead)`);
    }
  }
  return violations;
}
