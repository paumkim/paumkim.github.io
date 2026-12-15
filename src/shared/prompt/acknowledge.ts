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

function polarity(token: string): Acknowledgement | null {
  if (YES.has(token)) return 'yes';
  if (NO.has(token)) return 'no';
  if (MAYBE.has(token)) return 'maybe';
  return null;
}

/**
 * The polarity of a prompt that is only an answer, or null when it carries a
 * subject. Every word must be an answer word or a polite one: "no cookies" is
 * a privacy question and keeps its own path, while "no" is a reply.
 */
export function acknowledgement(prompt: string): Acknowledgement | null {
  const tokens = normalize(prompt).split(' ').filter(Boolean);
  let kind: Acknowledgement | null = null;
  for (const token of tokens) {
    const next = polarity(token);
    if (next) {
      if (kind && kind !== next) return null;
      kind = next;
      continue;
    }
    if (!POLITE.has(token)) return null;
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
