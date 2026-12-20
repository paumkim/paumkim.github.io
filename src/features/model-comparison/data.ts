import { getCollection } from 'astro:content';
import type { ModelComparison } from './comparison';

/** Load recorded model scores from content/model-comparison.json. */
export async function getModelComparison(): Promise<ModelComparison[]> {
  const entries = await getCollection('modelComparison');
  return entries.map((entry): ModelComparison => ({ ...entry.data }));
}
