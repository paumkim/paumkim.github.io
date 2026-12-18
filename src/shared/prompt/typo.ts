/**
 * One-edit typo repair for prompt matching.
 *
 * The matcher is exact on purpose, but a reader types "emain" for "email" or
 * "githb" for "github" and the whole answer is lost to one letter. This module
 * corrects a token only when it is unknown to the vocabulary, at least four
 * letters long, and exactly one edit away (a missing, extra, wrong, or swapped
 * letter) from a known word. A known word is never touched, and the first
 * letter must match: one-edit pairs of real words ("where"/"here",
 * "much"/"such", "live"/"give") usually differ there, so a real word is not
 * rewritten into a different one.
 *
 * Two more guards keep a real word from being rewritten when the first letter
 * agrees. At exactly four letters a wrong letter is not trusted, only a
 * missing, extra, or swapped one: four-letter English is dense, so a
 * one-substitution neighbor is often another real word ("life"/"live",
 * "love"/"live", "hate"/"have"), while a swap is what a fast typo actually
 * produces ("waht"). And the correction must be unambiguous: when two known
 * words are equally close, the intended one is a guess, so neither is taken.
 *
 * The last guard is English itself: a token that is a real word is never
 * rewritten, however close it sits to a site word. "status" is one edit from
 * "states" and "county" from "country", but a reader who writes one meant it.
 * The word list is generated (script/generate-typo-guard.mjs) from common
 * English plus a technical supplement, and ships only the words that collide
 * with the Prompt bar's vocabulary, so it follows the content as it grows
 * without carrying a dictionary.
 *
 * Pure and small: the edit distance runs on short tokens, and the vocabulary
 * is built by the caller from the words it already matches on.
 */

import { realWords } from './generated-typo-guard.ts';

const real = new Set(realWords);

/**
 * The vocabulary indexed for one-edit lookup: candidates share the token's
 * first letter and are within one letter of its length, so a token only ever
 * compares against the words that could possibly match it.
 */
interface Candidates {
  byLetter: Map<string, Map<number, string[]>>;
}

const CANDIDATES = new WeakMap<Set<string>, Candidates>();

function candidatesFor(known: Set<string>): Candidates {
  const cached = CANDIDATES.get(known);
  if (cached) return cached;
  const byLetter = new Map<string, Map<number, string[]>>();
  for (const word of known) {
    let byLength = byLetter.get(word[0]);
    if (!byLength) {
      byLength = new Map();
      byLetter.set(word[0], byLength);
    }
    const bucket = byLength.get(word.length);
    if (bucket) bucket.push(word);
    else byLength.set(word.length, [word]);
  }
  const index: Candidates = { byLetter };
  CANDIDATES.set(known, index);
  return index;
}

/** Correct the unknown tokens of an already-normalized prompt. */
export function correctTypos(text: string, vocabulary: Iterable<string>): string {
  const known = vocabulary instanceof Set ? vocabulary : new Set(vocabulary);
  const { byLetter } = candidatesFor(known);
  return text
    .split(' ')
    .map((token) => {
      if (token.length < 4 || known.has(token) || !/^[a-z]+$/.test(token)) return token;
      if (real.has(token)) return token;
      let best: string | null = null;
      let ambiguous = false;
      // Only same-letter words one edit can reach: same length or one off.
      const byLength = byLetter.get(token[0]);
      const nearby = [
        ...(byLength?.get(token.length - 1) ?? []),
        ...(byLength?.get(token.length) ?? []),
        ...(byLength?.get(token.length + 1) ?? []),
      ];
      for (const word of nearby) {
        if (token.length === 4 && isSubstitution(token, word)) continue;
        if (editDistance(token, word) !== 1) continue;
        if (best) {
          ambiguous = true;
          break;
        }
        best = word;
      }
      return !ambiguous && best ? best : token;
    })
    .join(' ');
}

/** True when a and b have the same length and differ at exactly one letter. */
function isSubstitution(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let differing = 0;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) differing += 1;
  }
  return differing === 1;
}

/** Optimal string alignment: Levenshtein plus one adjacent transposition. */
function editDistance(a: string, b: string): number {
  const previous: number[] = Array.from({ length: b.length + 1 }, (_, index) => index);
  const beforePrevious: number[] = [];
  for (let row = 1; row <= a.length; row += 1) {
    const current: number[] = [row];
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + cost,
      );
      if (
        row > 1 &&
        column > 1 &&
        a[row - 1] === b[column - 2] &&
        a[row - 2] === b[column - 1]
      ) {
        current[column] = Math.min(current[column], beforePrevious[column - 2] + 1);
      }
    }
    beforePrevious.splice(0, beforePrevious.length, ...previous);
    previous.splice(0, previous.length, ...current);
  }
  return previous[b.length];
}

/**
 * The words in `english` that one-edit repair could rewrite into a word of
 * `vocabulary`: same first letter, length within one, exactly one edit. This is
 * the neighborhood rule `correctTypos` applies, shared with the guard
 * generator (script/generate-typo-guard.mjs) so the shipped list cannot drift
 * from the runtime. It is deliberately conservative: the four-letter and
 * ambiguity refinements are left out, since guarding an extra word only means
 * leaving it alone.
 */
export function englishGuard(english: Iterable<string>, vocabulary: Iterable<string>): string[] {
  const targets = [...vocabulary];
  const guarded = new Set<string>();
  for (const word of english) {
    if (word.length < 4 || !/^[a-z]+$/.test(word)) continue;
    for (const target of targets) {
      if (target[0] !== word[0]) continue;
      if (Math.abs(target.length - word.length) > 1) continue;
      if (editDistance(word, target) !== 1) continue;
      guarded.add(word);
      break;
    }
  }
  return [...guarded].sort();
}
