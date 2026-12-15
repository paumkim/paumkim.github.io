import { getCollection } from 'astro:content';
import type { Celebration } from './celebrations';

/**
 * The celebration events from content/celebrations.json, as the ribbon reads
 * them. The file is a content collection, so a malformed entry fails the
 * build instead of shipping a broken line.
 */
export async function getCelebrations(): Promise<Celebration[]> {
  const entries = await getCollection('celebrations');
  return entries
    .map((entry): Celebration => ({
      id: entry.data.id,
      month: entry.data.month,
      day: entry.data.day,
      title: entry.data.title,
      note: entry.data.note,
    }))
    .sort((a, b) => a.month - b.month || a.day - b.day || a.id.localeCompare(b.id));
}
