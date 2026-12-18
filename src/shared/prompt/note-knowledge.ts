/**
 * Add the published Notes collection to the Prompt bar's generated link catalog.
 *
 * Notes have their own content schema and publication rules. Keep that logic in
 * this shared Prompt module so the generator can remain a pure string pipeline.
 */

import {
  frontmatter,
  type GeneratedKnowledge,
  type GeneratedLink,
} from './knowledge.ts';

export interface RawNote {
  slug: string;
  source: string;
}

/** Return a new knowledge dataset with one link for each published note. */
export function withNoteLinks(
  knowledge: GeneratedKnowledge,
  notes: RawNote[],
): GeneratedKnowledge {
  const noteLinks: GeneratedLink[] = [];

  for (const note of notes) {
    const meta = frontmatter(note.source);
    // Match the Notes routes: drafts are unpublished and /notes/all/ is a page,
    // not a note detail route.
    if (meta.draft === 'true' || note.slug === 'all') continue;

    const title = meta.title || note.slug;
    const name = title.toLowerCase();
    noteLinks.push({
      names: [...new Set([name, `${name} page`, note.slug])],
      label: title,
      url: `/notes/${note.slug}/`,
      note: 'the note here',
    });
  }

  return { ...knowledge, links: [...knowledge.links, ...noteLinks] };
}
