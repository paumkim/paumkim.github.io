/**
 * Conversation memory for the Prompt bar: reads the replayed turns and
 * decides when a prompt is really about the conversation itself.
 *
 * Pure functions over Turn[]: recall ("what have I asked before"), ordinal
 * recall ("the first question", "last one"), repeat ("what did you say"),
 * link requests ("give me that link"), and follow-ups ("why?", "tell me more")
 * that only make sense on top of the previous turn.
 */

import type { Turn } from './session.ts';

const RECALL =
  /\b(?:asked?|asking)\b.*\b(?:before|earlier|previously|so far|already)\b|\b(?:recall|remember|recap|history|previous questions?|earlier questions?|conversation so far)\b|\bwhat (?:have|did) (?:i|you|we) (?:ask|asked|say|said|learn|learned|talk|talked|discuss|discussed|cover|covered|go over|gone over)\b/;

const REPEAT =
  /\b(?:repeat|say (?:that|it) again|what did you (?:mean|say)|come again|one more time)\b/;

// A clarification with no new topic: the reader wants the last answer made
// clearer, not a new search. Anchored so "what do you mean by goal-loop" (a
// real question with a subject) is not swallowed.
const CLARIFY =
  /^(?:(?:wait )?(?:so )?(?:what|huh|what do you mean|what does (?:that|this|it) mean|what did (?:that|this) mean|what is that supposed to mean|what are you (?:talking|saying)|what do you mean by (?:that|this|it)|i (?:do not|don t|dont) (?:understand|get it|follow)(?: (?:that|this|it))?|i m (?:confused|lost)(?: (?:here|now))?|(?:i m )?not sure (?:what you mean|i (?:understand|get it|follow))|say what|pardon))\?*$/;

// A page named in a request: "where is the FAQ", "open the about page",
// "show me your GitHub", "give me the privacy page". The page name is the
// subject, so the catalog answers it. Only the named forms count: "show me an
// example" carries no page name and stays a content question.
const LINK =
  /\b(?:link|links|url|href|where (?:is|can i find)|read more|learn more|more (?:info|information|details)|open (?:the|your)|(?:show|give) me (?:the|your))\b/;

const ORDINAL = /\b(first|second|third|fourth|fifth|last|latest|\d+(?:st|nd|rd|th)?)\b/;

const QUESTIONISH = /\b(?:question|one|ask|asked|prompt)s?\b/;

const CONNECTIVE = new Set(['and', 'so', 'but', 'then', 'also']);

/** Words that carry no topic on their own; a prompt made only of these is a follow-up. */
const FILLER = new Set([
  'a', 'about', 'again', 'an', 'and', 'also', 'are', 'but', 'can', 'could', 'did',
  'do', 'does', 'explain', 'go', 'how', 'i', 'in', 'is', 'it', 'mean', 'me', 'more',
  'no', 'of', 'ok', 'okay', 'on', 'please', 'really', 'should', 'so', 'tell', 'than',
  'that', 'the', 'then', 'these', 'this', 'those', 'to', 'was', 'we', 'were', 'what',
  'why', 'with', 'would', 'yes', 'you', 'your',
]);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A slug reads as its words: "model-lab" is "model lab". Matching a name or a
 * phrase built from the words of a project slug must not depend on whether the
 * prompt kept the hyphen.
 */
export function slugWords(text: string): string {
  return normalize(text).replace(/-+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isRecall(prompt: string): boolean {
  return RECALL.test(normalize(prompt));
}

export function isRepeat(prompt: string): boolean {
  const text = normalize(prompt);
  return REPEAT.test(text) || CLARIFY.test(text);
}

export function isLinkRequest(prompt: string): boolean {
  return LINK.test(normalize(prompt));
}

/**
 * True when the prompt is a bare follow-up: it carries no topic of its own
 * beyond connectives and filler ("why?", "tell me more", "and then?").
 * A connector plus real content ("and how much does it cost?") is a
 * question in its own right and keeps its own topic.
 */
/** Complete questions whose words are all filler: not a bare follow-up. */
const WHOLE_QUESTION = new Set([
  'how are you',
  'what are you',
  'what can you do',
  'what do you do',
  'what do you know',
  'what is it',
  'what is this',
  'what time is it',
  'where are you',
  'who are you',
]);
export function isFollowUp(prompt: string): boolean {
  const normalized = normalize(prompt);
  if (WHOLE_QUESTION.has(normalized)) return false;
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length === 0) return false;
  return tokens.every((token) => FILLER.has(token) || CONNECTIVE.has(token));
}

export function lastTurn(turns: Turn[]): Turn | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    if (turns[index].reply) return turns[index];
  }
  return null;
}

/**
 * True when the prompt asks for one earlier turn by ordinal ("the second
 * one", "question 3", "the 2nd question"). The same words pickTurn reads, so
 * the conversation's gate and the picker cannot drift apart.
 */
export function isOrdinalRecall(prompt: string): boolean {
  const normalized = normalize(prompt);
  if (!normalized.match(ORDINAL)) return false;
  return isRecall(prompt) || QUESTIONISH.test(normalized);
}

/** Pick an earlier turn by ordinal: "first", "second", "3", "last". */
export function pickTurn(turns: Turn[], prompt: string): Turn | null {
  if (turns.length === 0) return null;
  if (!isOrdinalRecall(prompt)) return null;
  const normalized = normalize(prompt);
  const match = normalized.match(ORDINAL);
  if (!match) return null;

  const word = match[1];
  const named: Record<string, number> = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4 };
  let index: number;
  if (word in named) index = named[word];
  else if (word === 'last' || word === 'latest') index = turns.length - 1;
  else index = Number(word.replace(/(?:st|nd|rd|th)$/, '')) - 1;

  if (!Number.isInteger(index) || index < 0 || index >= turns.length) return null;
  return turns[index];
}

/** A short numbered recap of what was asked, oldest first. */
export function recallAnswer(turns: Turn[]): string {
  const asked = turns.filter((turn) => turn.prompt);
  if (asked.length === 0) {
    return 'This is the first thing you have asked me, so there is nothing earlier to recall yet.';
  }
  if (asked.length === 1) {
    return `So far you have asked one thing: “${asked[0].prompt}”.`;
  }

  const shown = asked.slice(-6);
  const hidden = asked.length - shown.length;
  const lines = shown.map((turn, index) => `${hidden + index + 1}. ${turn.prompt}`);
  return [
    hidden > 0
      ? `You have asked ${asked.length} things; the last ${shown.length}:`
      : `You have asked ${asked.length} things so far:`,
    ...lines,
    'Say “the first one” or “question 2” and I will pick one back up.',
  ].join('\n');
}

/** Repeat the latest exchange. */
export function repeatAnswer(turns: Turn[]): string | null {
  const turn = lastTurn(turns);
  if (!turn) return null;
  return `You asked: “${turn.prompt}”\n\nI answered: ${turn.reply}`;
}

/**
 * The most recent turn a follow-up can continue: the last turn that carried
 * a subject of its own. A request ("give me the link") or a bare follow-up
 * quotes the subject rather than being it, a fallback had no subject to
 * continue, and a recall continues what it recalled, so all of those are
 * skipped: "tell me more" after "what was my third question?" expands onto
 * the third question, not onto the recall request.
 */
export function followUpSubject(turns: Turn[]): Turn | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (!turn.reply || turn.fallback) continue;
    if (isRecall(turn.prompt) || isOrdinalRecall(turn.prompt)) {
      const picked = pickTurn(turns.slice(0, index), turn.prompt);
      if (picked) return picked;
      continue;
    }
    if (isRepeat(turn.prompt) || isLinkRequest(turn.prompt) || isFollowUp(turn.prompt)) continue;
    return turn;
  }
  return null;
}

/** Turn a bare follow-up into a full prompt by borrowing the last subject. */
export function expandFollowUp(prompt: string, turns: Turn[]): string | null {
  if (!isFollowUp(prompt)) return null;
  const turn = followUpSubject(turns);
  if (!turn) return null;
  return `${turn.prompt} ${prompt}`;
}

/**
 * The most recent earlier prompt that named one of these topics, so "that
 * link" still resolves after an unrelated turn ("what time is it?") sat
 * between the topic and the request. A topic is named when one of its words
 * appears whole in the prompt; hyphens and spaces are equivalent boundaries.
 */
export function recentTopicPrompt(
  turns: Turn[],
  topics: { words: string[] }[],
): string | null {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const prompt = ` ${slugWords(turns[index].prompt)} `;
    if (
      topics.some((topic) =>
        topic.words.some((word) => prompt.includes(` ${slugWords(word)} `)),
      )
    ) {
      return turns[index].prompt;
    }
  }
  return null;
}
