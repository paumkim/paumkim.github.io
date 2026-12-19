import { getCollection } from 'astro:content';
import type { OpenCodeUsage, UsageSnapshots } from './usage';

/** Load the build-time public snapshots, keyed by their project slug. */
export async function getUsageSnapshots(): Promise<UsageSnapshots> {
  const entries = await getCollection('usage');
  return Object.fromEntries(
    entries.map((entry): [string, OpenCodeUsage] => [entry.id, entry.data.opencode]),
  );
}
