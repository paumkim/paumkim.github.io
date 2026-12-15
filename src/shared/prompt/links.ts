/**
 * The links the Prompt bar can hand back by name.
 *
 * The catalog itself is generated from content/ (see knowledge.ts and
 * script/generate-knowledge.mjs); this module only matches a prompt to it.
 */

import { normalize } from './memory.ts';
import { correctTypos } from './typo.ts';

export interface PromptLink {
  /** Lowercase names a reader might use; the title is always included. */
  names: string[];
  label: string;
  url: string;
  /** A short line on where it goes, printed with the link. */
  note?: string;
}

export const EMAIL = 'paukim.portfolio@gmail.com';
export const GITHUB = 'https://github.com/paumkim';

/**
 * Find the link a prompt is asking for. A named link wins; a bare link
 * request with no name falls back to the previous turn's topic, then to
 * the only link when exactly one is plausible.
 */
export function findLink(
  prompt: string,
  links: PromptLink[],
  previousPrompt = '',
): PromptLink | null {
  const known = new Set<string>();
  for (const link of links) {
    for (const name of [...link.names, link.label]) {
      for (const token of normalize(name).split(' ')) {
        if (token.length >= 4) known.add(token);
      }
    }
  }
  const search = ` ${correctTypos(normalize(`${prompt} ${previousPrompt}`), known)} `;

  let best: { link: PromptLink; score: number } | null = null;
  for (const link of links) {
    let score = 0;
    for (const name of link.names) {
      // Whole words only: "about" must not match inside another word, and a
      // longer name ("goal-loop repo") beats a shorter one ("goal-loop").
      if (search.includes(` ${normalize(name)} `)) score = Math.max(score, name.length);
    }
    if (score > 0 && (!best || score > best.score)) best = { link, score };
  }
  return best?.link ?? null;
}
