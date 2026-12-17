/**
 * Synthesis: the pass that shapes a reply into one coherent answer before it
 * is shown.
 *
 * Sources are assembled from page prose, so the same fact can arrive twice
 * (a summary's opening line and the section it summarizes, two parts of a
 * multi-part question that both land on the privacy page). Stitching those
 * verbatim produces a reply that repeats itself and reads like a list of
 * fragments, not like someone answering.
 *
 * This module does the three things a writer would: keep the first telling
 * of a fact, drop a sentence that only re-says what earlier sentences
 * already said, and join what is left into paragraphs. It never rewrites
 * wording and never adds a fact: every sentence shown is a sentence from a
 * source, and a sentence is only ever removed.
 *
 * Pure and deterministic: same sentences in, same reply out.
 */

import { normalize } from './memory.ts';

/**
 * A sentence is redundant when most of its words were already said and what
 * it adds is small. Both bounds matter: "The site is hosted on Cloudflare
 * Workers, with GitHub Pages as the fallback" repeats the opening sentence
 * over 70%, while "Thanks for stopping by" repeats nothing and stays.
 */
const REDUNDANT_SHARE = 0.7;
const REDUNDANT_MIN_SHARED = 3;

/** Words that carry a fact; short ones ("to", "is") prove no overlap. */
function factWords(sentence: string): string[] {
  return normalize(sentence)
    .split(' ')
    .filter((word) => word.length > 2);
}

/**
 * The reply's sentences. A period inside a token — an email, a URL, a file
 * name ("paukim.portfolio@gmail.com", "robots.txt") — belongs to the word, not
 * the sentence, so those tokens are masked before the split and put back.
 */
export function sentences(text: string): string[] {
  const masked: string[] = [];
  const guard = text.replace(
    /\S+@\S+|https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)+\b/gu,
    (token) => `\u0001${masked.push(token) - 1}\u0001`,
  );
  return guard
    .split(/(?<=[.!?])\s+/)
    .map((part) =>
      part
        .replace(/\u0001(\d+)\u0001/g, (_, index: string) => masked[Number(index)] ?? '')
        .trim(),
    )
    .filter(Boolean);
}

/** A sentence with its spacing tidied and its first letter capitalised. */
function tidy(sentence: string): string {
  const text = sentence.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text[0].toUpperCase() + text.slice(1);
}

/** True when `sentence` restates what `earlier` sentences already said. */
function restates(sentence: string, spoken: string[]): boolean {
  const words = factWords(sentence);
  if (words.length < REDUNDANT_MIN_SHARED) return false;
  const seen = new Set(words.filter((word) => spoken.includes(word)));
  if (seen.size < REDUNDANT_MIN_SHARED) return false;
  return seen.size / words.length >= REDUNDANT_SHARE;
}

/**
 * The reply as one answer: repeated sentences removed, restated sentences
 * dropped, the rest joined in the order they were given so the first fact
 * stays the opening line.
 */
export function synthesize(text: string): string {
  const kept: string[] = [];
  const said = new Set<string>();
  const spoken: string[] = [];

  for (const raw of sentences(text)) {
    const sentence = tidy(raw);
    const key = normalize(sentence);
    // The same sentence twice is one sentence, however it arrived.
    if (!key || said.has(key)) continue;
    if (restates(sentence, spoken)) continue;
    said.add(key);
    spoken.push(...factWords(sentence));
    kept.push(sentence);
  }

  // An answer that lost every sentence keeps the source rather than nothing.
  return kept.length > 0 ? kept.join(' ') : text.trim();
}
