/**
 * The Prompt bar's voice: the small wording set that makes a reply read like
 * a person answering, not like a page excerpt.
 *
 * The responder owns the facts. This module owns the connective tissue around
 * them, and it is the only place that wording lives: an opener that continues
 * the conversation, a lead-in for a supporting sentence, and the line that
 * admits a thin match. Every string here is decoration — a reply that drops
 * all of it still states the fact, which is what makes the procedural layer's
 * palette check sound.
 *
 * Rules the wording follows (see PORTFOLIO_STYLE.md): first person, present
 * tense, one clause per comma, no hype, no exclamation marks, and no phrase
 * that claims more than the site can prove.
 */

/**
 * Openers chosen by what the transcript already said. A frame promises
 * something more, so the procedural layer uses one only when the previous
 * turn gives a reason: an unanswered prompt, or a reply on the same subject.
 */
export const FRAMES = {
  /** The last prompt fell back to email and this one can actually be answered. */
  afterFallback: ['That one I can answer: ', 'This one I can: '],
  /** The last reply was on the same subject, so this reads as a continuation. */
  sameSubject: ['More on that: ', 'On the same subject: '],
};

/**
 * Lead-ins for one supporting sentence. Written as complete phrases so the
 * sentence after them keeps its capital and its own punctuation.
 */
export const CONNECTIVES = ['Also: ', 'Beyond that: '];

/**
 * Appended to a thin match: the answer stands, the door stays open. Kept as
 * one sentence and always the last thing in the reply.
 */
export const HEDGE = ' If that missed, name a project or ask what I have built.';

/** Every voice string, for the palette the procedural layer checks against. */
export const VOICE_TEMPLATES: string[] = [
  ...FRAMES.afterFallback,
  ...FRAMES.sameSubject,
  ...CONNECTIVES,
  HEDGE,
];
