import { getCollection, type CollectionEntry } from 'astro:content';
import { sortNotes } from './order';

export type Note = CollectionEntry<'notes'>;

/** Every published note, newest first. Drafts stay out of the site. */
export async function getNotes(): Promise<Note[]> {
  const notes = await getCollection('notes', ({ data }) => !data.draft);
  return sortNotes(notes);
}
