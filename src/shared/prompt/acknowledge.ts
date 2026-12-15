/**
 * A prompt that is only a yes/no reply: "yes", "no", "ok", "sure", "maybe".
 *
 * An answer has no subject of its own. Read as keywords, "no" answers the
 * privacy page because the word appears in it, and "yes" matches nothing and
 * gets a cold fallback. Read as an answer, it gets one short honest line that
 * says where the conversation stands and how to continue. Only the polarity is
 * read here: this module never decides a fact and never treats an answer as a
 * question.
 */

import { normalize } from './memory.ts';

/** What a bare reply answers: yes, no, or not decided. */
export type Acknowledgement = 'yes' | 'no' | 'maybe';

const YES = new Set([
  'yes', 'yeah', 'yep', 'yup', 'sure', 'ok', 'okay', 'right', 'correct', 'true',
]);
const NO = new Set(['no', 'nope', 'nah', 'wrong', 'false']);
const MAYBE = new Set(['maybe', 'perhaps', 'unsure']);

/** Words that ride along with an answer without adding a subject. */
const POLITE = new Set(['please', 'thanks', 'thank', 'you']);

/**
 * Short replies whose meaning is not the sum of their words: "no way" is a
 * no, "yes and no" holds both, "of course" is a yes. Matched whole after
 * polite words are set aside, so "no way to reach you" keeps its subject.
 */
const PHRASES: [string, Acknowledgement][] = [
  ['no way', 'no'],
  ['not really', 'no'],
  ['yes and no', 'maybe'],
  ['kind of', 'maybe'],
  ['sort of', 'maybe'],
  ['of course', 'yes'],
  ['for sure', 'yes'],
  ['sure thing', 'yes'],
];

function polarity(token: string): Acknowledgement | null {
  if (YES.has(token)) return 'yes';
  if (NO.has(token)) return 'no';
  if (MAYBE.has(token)) return 'maybe';
  return null;
}

/**
 * The polarity of a prompt that is only an answer, or null when it carries a
 * subject. A short idiom is matched whole ("no way" is a no), and every other
 * word must be an answer word or a polite one: "no cookies" is a privacy
 * question and keeps its own path, while "no" is a reply.
 */
export function acknowledgement(prompt: string): Acknowledgement | null {
  const tokens = normalize(prompt).split(' ').filter((token) => token !== '' && !POLITE.has(token));
  const phrase = PHRASES.find(([text]) => text === tokens.join(' '));
  if (phrase) return phrase[1];
  let kind: Acknowledgement | null = null;
  for (const token of tokens) {
    const next = polarity(token);
    if (!next) return null;
    if (kind && kind !== next) return null;
    kind = next;
  }
  return kind;
}

const REPLY: Record<Acknowledgement, string> = {
  yes: 'Okay. Ask me anything else about my work.',
  no: 'All right. The transcript stays here until you clear it.',
  maybe: 'No rush. Ask me anything when you are ready.',
};

/** One short honest line back to a yes/no reply. */
export function acknowledgementReply(kind: Acknowledgement): string {
  return REPLY[kind];
}
