/**
 * The shape of a prompt: the kind of sentence it is, the question word it
 * opens with, and the subject phrase it is about.
 *
 * This is the Prompt bar's general language layer. It reads form only: it
 * never decides what is true and never adds a fact. The conversation uses it
 * to answer in the shape the reader asked in: each part of a multi-part
 * question can get its own grounded answer, a fallback can echo the subject
 * it could not answer instead of dropping it, and a negated prompt is not
 * treated as a plain request.
 *
 * Pure string work over the normalized prompt: no model, no lookup table of
 * everything, just the words that carry no subject on their own.
 */

import { normalize } from './memory.ts';

export type PromptKind =
  | 'greeting'
  | 'thanks'
  | 'yes-no'
  | 'wh'
  | 'imperative'
  | 'statement'
  | 'empty';

export type WhWord = 'who' | 'what' | 'when' | 'where' | 'why' | 'how' | 'which';

export interface PromptShape {
  kind: PromptKind;
  /** The question word, when the prompt has one. */
  wh?: WhWord;
  /** True when the prompt carries a negation: "don't", "not", "never". */
  negated: boolean;
  /** The subject phrase: the span from the first to the last meaningful word. */
  topic: string;
}

/**
 * Words that carry no subject on their own: articles, auxiliaries, pronouns,
 * question words, and the verbs a question uses to ask rather than to say.
 */
const FILLER = new Set([
  'a', 'about', 'again', 'all', 'also', 'am', 'an', 'and', 'any', 'anything', 'are',
  'as', 'at', 'be', 'been', 'being', 'but', 'by', 'can', 'could', 'did', 'do', 'does',
  'done', 'each', 'every', 'find', 'for', 'from', 'get', 'give', 'go', 'going', 'got',
  'had', 'has', 'have', 'he', 'her', 'here', 'him', 'his', 'how', 'i', 'if', 'in',
  'is', 'it', 'its', 'just', 'know', 'like', 'list', 'made', 'make', 'may', 'me',
  'mean', 'means', 'might', 'more', 'must', 'my', 'name', 'need', 'never', 'no',
  'not', 'nothing', 'now', 'of', 'ok', 'okay', 'on', 'one', 'ones', 'open', 'or',
  'our', 'please', 'really', 'send', 'she', 'should', 'show', 'so', 'some',
  'something', 'tell', 'than', 'that', 'the', 'their', 'them', 'then', 'there',
  'these', 'they', 'thing', 'things', 'this', 'those', 'to', 'today', 'us', 'very',
  'want', 'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'whom',
  'whose', 'why', 'will', 'with', 'would', 'yes', 'you', 'your',
  // Contraction remnants after normalize turns "don't" into "don t".
  'don', 'doesn', 'didn', 'isn', 'aren', 'wasn', 'weren', 'won', 'wouldn',
  'couldn', 'shouldn', 't',
]);

const GREETING = new Set([
  'hi', 'hello', 'hey', 'yo', 'hola', 'howdy', 'good', 'morning', 'afternoon',
  'evening', 'there',
]);

const THANKS = new Set(['thanks', 'thank', 'cheers', 'appreciate', 'appreciated']);

const AUXILIARY = new Set([
  'am', 'is', 'are', 'was', 'were', 'do', 'does', 'did', 'can', 'could', 'would',
  'will', 'should', 'have', 'has', 'may', 'might', 'must',
]);

const IMPERATIVE = new Set([
  'tell', 'show', 'give', 'explain', 'describe', 'list', 'name', 'find', 'open',
  'send', 'compare', 'summarize', 'define', 'help', 'email', 'contact', 'walk',
]);

const WH_WORDS: Record<string, WhWord> = {
  who: 'who',
  whom: 'who',
  whose: 'who',
  what: 'what',
  when: 'when',
  where: 'where',
  why: 'why',
  how: 'how',
  which: 'which',
};

const NEGATION =
  /\b(?:not|never|no|without|don t|doesn t|didn t|isn t|aren t|wasn t|weren t|won t|wouldn t|couldn t|shouldn t|can t)\b/;

function tokensOf(prompt: string): string[] {
  return normalize(prompt).split(' ').filter(Boolean);
}

function isContent(token: string): boolean {
  return token.length > 1 && !FILLER.has(token);
}

/** The meaningful words of a prompt, in order, with the filler removed. */
export function contentWords(prompt: string): string[] {
  return tokensOf(prompt).filter(isContent);
}

/**
 * The subject phrase: the span from the first to the last meaningful word, so
 * inner stop words survive ("airspeed of an unladen swallow") while a leading
 * "what is" or a trailing "please" does not. Capped so a rambling prompt does
 * not become a paragraph; the caller may clip it further.
 */
export function contentPhrase(prompt: string, limit = 8): string {
  const tokens = tokensOf(prompt);
  const first = tokens.findIndex(isContent);
  if (first === -1) return '';
  let last = tokens.length - 1;
  while (last > first && !isContent(tokens[last])) last -= 1;
  const capped = tokens.slice(first, last + 1).slice(0, limit);
  while (capped.length > 1 && !isContent(capped[capped.length - 1])) capped.pop();
  return capped.join(' ');
}

/**
 * Split a prompt that asks more than one thing into its parts. Only real
 * separators are used (a question mark, a semicolon, "and", "also", "plus");
 * the caller decides whether a part actually matched something, so a bare
 * "why" is kept here and dropped there.
 */
export function questionParts(prompt: string, limit = 3): string[] {
  // Keep the conjunction in a written scale ("one thousand and one") out of
  // the separator split; the calculator removes it after the parts are whole.
  const text = prompt
    .trim()
    .replace(
      /\b(hundred|thousand|million|billion|trillion)(\s+)(and)\b/gi,
      '$1$2\uE000$3',
    );
  if (!text) return [];
  const clean = (pieces: string[]) =>
    pieces
      .map((piece) =>
        piece
          .trim()
          .replace(/^(?:and|also|plus|so|but|then)\s+/i, '')
          .replace(/\uE000/g, ''),
      )
      .filter(Boolean)
      .slice(0, limit);
  const parts = clean(text.split(/\s*(?:\?|;)\s*|\s+(?:and|also)\s+/i));
  // "plus" is arithmetic before it is a conjunction: it only separates when
  // nothing stronger already did, so "2 plus 2 and 3 plus 3" keeps two whole
  // sums instead of breaking them into number fragments.
  return parts.length > 1 ? parts : clean(text.split(/\s+plus\s+/i));
}

function allIn(tokens: string[], allowed: Set<string>): boolean {
  return tokens.every((token) => allowed.has(token) || FILLER.has(token));
}

/** Read the prompt's form: kind, question word, negation, subject phrase. */
export function promptShape(prompt: string): PromptShape {
  const tokens = tokensOf(prompt);
  const negated = NEGATION.test(tokens.join(' '));
  const topic = contentPhrase(prompt);
  const wh = tokens.map((token) => WH_WORDS[token]).find(Boolean);

  if (tokens.length === 0) {
    return { kind: 'empty', negated, topic: '' };
  }
  if (tokens.some((token) => GREETING.has(token)) && allIn(tokens, GREETING)) {
    return { kind: 'greeting', wh, negated, topic };
  }
  if (tokens.some((token) => THANKS.has(token)) && allIn(tokens, THANKS)) {
    return { kind: 'thanks', wh, negated, topic };
  }
  if (wh) return { kind: 'wh', wh, negated, topic };
  if (AUXILIARY.has(tokens[0])) return { kind: 'yes-no', negated, topic };
  if (IMPERATIVE.has(tokens[0])) return { kind: 'imperative', negated, topic };
  return { kind: 'statement', negated, topic };
}
