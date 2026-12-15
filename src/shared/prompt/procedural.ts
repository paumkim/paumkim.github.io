/**
 * The Prompt bar's procedural reply layer: one fact, shaped in layers, checked
 * before it is shown.
 *
 * The idea is world generation, not understanding. A seed is derived from the
 * prompt, the fact, and the transcript before it; small rules choose a frame
 * that continues the conversation and at most one supporting sentence from
 * the same intent's facts. The last layer is the placement check: the
 * assembled text may only use words that already exist in its palette (the
 * intent's facts, the surface templates, the prompt, real topic titles, the
 * email). A line that would introduce new material is rejected and the plain
 * fact is returned instead.
 *
 * Pure and deterministic: the same conversation always assembles the same
 * reply, and every choice is a cheap hash, not a search.
 */

import { lastTurn, normalize } from './memory.ts';
import type { Turn } from './session.ts';

export interface AssembleInput {
  /** The prompt being answered. */
  prompt: string;
  /** The fact already chosen for it. */
  reply: string;
  /** Every fact the matched intent can state, for one supporting sentence. */
  replies: string[];
  /** The turns before this prompt: the chunk this reply borders. */
  turns?: Turn[];
  /** Real topic titles, usable in the palette. */
  topics?: string[];
  /** The site's email, usable in the palette. */
  email?: string;
}

export interface Assembled {
  text: string;
  /** The layers that survived, in text order: "frame", "fact", "support". */
  moves: string[];
  /** Words the assembled text used that the palette did not have. */
  gaps: string[];
}

/** Openers that continue the conversation instead of starting over. */
const FRAMES = {
  afterFallback: ['That one I can answer: ', 'This one I can: '],
  sameSubject: ['More on that: ', 'On the same subject: '],
};

/** Lead-ins for a supporting sentence; the fact itself is kept verbatim. */
const CONNECTIVES = ['Also: ', 'Beyond that: '];

/** A supporting sentence must add at least this many words of its own. */
const MIN_FRESH_WORDS = 3;

/**
 * Pick one item deterministically: the same seed and salt always give the
 * same item, and changing either reshuffles. FNV-1a over the seed, one
 * multiply per character, so it stays cheap on a long transcript.
 */
export function seededPick<T>(items: T[], seed: string, salt: string): T {
  if (items.length === 0) throw new Error('seededPick needs at least one item');
  return items[hash(`${salt}|${seed}`) % items.length];
}

/** Split a fact into its sentences, punctuation kept. */
export function sentences(text: string): string[] {
  return (
    text
      .match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g)
      ?.map((part) => part.trim())
      .filter(Boolean) ?? []
  );
}

/**
 * The validator: words in `text` that the palette does not contain. The
 * palette is everything the reply is allowed to be made of, so an empty
 * result means the text introduces no new material. Words of one character
 * are ignored: they are punctuation remnants, not claims.
 */
export function groundingGaps(text: string, palette: string[]): string[] {
  const known = new Set(
    palette.flatMap((source) => normalize(source).split(' ')).filter(Boolean),
  );
  const gaps: string[] = [];
  for (const token of normalize(text).split(' ')) {
    if (token.length < 2 || known.has(token) || gaps.includes(token)) continue;
    gaps.push(token);
  }
  return gaps;
}

/**
 * Assemble a reply from the matched fact, a transcript frame, and one
 * supporting sentence, then check it. The returned `gaps` is the validator's
 * finding: when it is not empty, `text` is the plain fact and the decoration
 * was dropped.
 */
export function assembleReply(input: AssembleInput): Assembled {
  const seed = seedOf(input);
  const frame = frameFor(input, seed);
  const support = supportFor(input, seed);
  const templates = [...FRAMES.afterFallback, ...FRAMES.sameSubject, ...CONNECTIVES];
  const text = `${frame ?? ''}${input.reply}${support ? ` ${support}` : ''}`;

  const palette = [
    input.reply,
    ...input.replies,
    ...templates,
    input.prompt,
    ...(input.topics ?? []),
    input.email ?? '',
  ];
  const gaps = groundingGaps(text, palette);
  if (gaps.length > 0) {
    // The placement check failed: keep the fact, drop the decoration.
    return { text: input.reply, moves: ['fact'], gaps };
  }

  const moves: string[] = [];
  if (frame) moves.push('frame');
  moves.push('fact');
  if (support) moves.push('support');
  return { text, moves, gaps };
}

/** The seed: this prompt, this fact, and the prompts that came before. */
function seedOf(input: AssembleInput): string {
  return [
    normalize(input.prompt),
    normalize(input.reply),
    ...(input.turns ?? []).map((turn) => normalize(turn.prompt)),
  ].join('|');
}

/** A frame is chosen only when the transcript gives a reason for one. */
function frameFor(input: AssembleInput, seed: string): string | null {
  const last = lastTurn(input.turns ?? []);
  if (!last) return null;
  // A frame promises something more. When the fact is already in the last
  // reply (the same prompt asked twice), there is nothing more to promise.
  const said = normalize(last.reply);
  const alreadySaid = (line: string) => ` ${said} `.includes(` ${normalize(line)} `);
  if (sentences(input.reply).some(alreadySaid)) return null;
  if (last.fallback) return seededPick(FRAMES.afterFallback, seed, 'frame:fallback');
  const known = new Set(sentences(input.replies.join(' ')).map((line) => normalize(line)));
  if (sentences(last.reply).some((line) => known.has(normalize(line)))) {
    return seededPick(FRAMES.sameSubject, seed, 'frame:subject');
  }
  return null;
}

/** At most one extra sentence, only to extend a one-sentence fact. */
function supportFor(input: AssembleInput, seed: string): string | null {
  const own = sentences(input.reply);
  if (own.length > 1) return null;
  const said = new Set(normalize(input.reply).split(' '));
  const seen = new Set(own.map((line) => normalize(line)));
  // Support already stated in the last reply is not support any more.
  const lastSaid = normalize(lastTurn(input.turns ?? [])?.reply ?? '');
  const candidates: string[] = [];
  for (const line of sentences(input.replies.join(' '))) {
    const key = normalize(line);
    if (seen.has(key) || ` ${lastSaid} `.includes(` ${key} `)) continue;
    seen.add(key);
    const fresh = key
      .split(' ')
      .filter((token) => token.length > 2 && !said.has(token)).length;
    if (fresh >= MIN_FRESH_WORDS) candidates.push(line);
  }
  if (candidates.length === 0) return null;
  return `${seededPick(CONNECTIVES, seed, 'connect')}${seededPick(candidates, seed, 'support')}`;
}

function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}
