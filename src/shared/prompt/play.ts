/**
 * Page play: the small nostalgic pranks the Prompt bar can play on the page.
 *
 * The bar cannot move the page from a pure function, so this module only
 * decides: playRequest() reads a prompt and returns the effect to play (or
 * null), and the bar applies it as one attribute on <html>. Like the theme
 * tool, a false request is worse than a missed one: the prompt must be a
 * clear ask, and questions ("what is a barrel roll?"), opinions ("I like a
 * barrel roll"), negations ("don't tilt it"), and ordinary uses of the words
 * ("roll out a feature") never act. The effects are cheap: a static lean, one
 * spin, and a reset.
 */

import { normalize } from './memory.ts';

export type PlayEffect = 'tilt' | 'roll' | 'reset';

/** What the bar carries back to the page for a play request. */
export interface PlayTool {
  name: 'play';
  effect: PlayEffect;
}

const POLITE = /\b(?:please|pls|for me)\b|\b(?:can|could|would|will) you\b/;
const NEGATION = /\b(?:don t|do not|never|not|cannot)\b|^(?:no|nope)\b/;
const QUESTION =
  /^(?:what|why|how|where|when|which|who|is|are|was|were|does|did|has|have|am|can|could|would|will|should|shall|may|might|must)\b|^do (?:you|i|we|they)\b/;
// Statements about the joke are not requests: "I like a barrel roll" and
// "barrel roll looks fun" must get guidance rather than starting the page.
const OPINION =
  /\b(?:i|we)\b[^.]*\b(?:like|love|hate|prefer|fancy)\b|\b(?:looks?|seems?|feels?)\s+(?:fun|nice|cool|better|best|good|great|pretty)\b|\b(?:is|was|would be|could be)\s+(?:fun|nice|cool|better|best|good|great|pretty)\b/;
// Informational requests are not page actions, even when phrased politely.
const INFORMATIONAL =
  /\b(?:explain|describe|define)\b|\btell me\b[^.]*\b(?:about|what|why|how|where|when|which|who)\b/;

/** "reset", "reset the page", "undo", "normal again": put it back. */
const RESET_BARE =
  /^(?:please |can you |could you )?(?:reset|undo|straighten|untilt|normal)(?: (?:the )?(?:page|it|tilt|spin|rotation))?(?: please)?$/;
const RESET_PHRASE =
  /\b(?:undo (?:the )?(?:tilt|spin)|straighten (?:the )?(?:page|it)|put it back|back to normal|stop (?:the )?(?:spin|tilt)|stop spinning)\b/;

/** "tilt", "make it askew", "tilt the page": lean the content. */
const TILT_BARE =
  /^(?:please |can you |could you )?(?:make (?:it|the page|this page) )?(?:a bit |slightly )?(?:tilt|askew|wonky|crooked)(?: please)?$/;
const TILT_PHRASE =
  /\b(?:tilt|tip|lean|rotate) (?:the |this )?(?:page|site|screen)\b|\bmake (?:it|the page|this page) (?:tilt|askew|wonky|crooked)\b/;

/** "barrel roll", "do a barrel roll", "spin the page": one full turn. */
const ROLL_BARE =
  /^(?:please |can you |could you )?(?:do (?:a )?)?(?:barrel roll|roll|spin)(?: around)?(?: please)?$/;
const ROLL_PHRASE =
  /\bbarrel roll\b|\b(?:spin|roll) (?:the |this )?(?:page|site|it)\b|\bspin (?:it )?around\b|\b360 degrees?\b/;

const HINT = /\b(?:tilt|askew|barrel roll|flip)\b/;

/**
 * The effect a prompt asks for, or null when it asks nothing. Negation and
 * questions are checked before reset, so "don't undo the tilt" and "do you
 * stop the spin?" cannot reset; polite and affirmative requests remain asks.
 */
export function playRequest(prompt: string): PlayEffect | null {
  const text = normalize(prompt);
  if (!text) return null;

  if (NEGATION.test(text) || OPINION.test(text) || INFORMATIONAL.test(text)) return null;
  if (QUESTION.test(text) && !POLITE.test(text)) return null;
  if (RESET_BARE.test(text) || RESET_PHRASE.test(text)) return 'reset';

  if (ROLL_BARE.test(text) || ROLL_PHRASE.test(text)) return 'roll';
  if (TILT_BARE.test(text) || TILT_PHRASE.test(text)) return 'tilt';
  return null;
}

const REPLIES: Record<PlayEffect, string> = {
  tilt: 'Tilted the page. Say “reset” to straighten it.',
  roll: 'Barrel roll. It puts itself back.',
  reset: 'Straightened the page.',
};

/**
 * The reply for a played effect: what happened, and how to undo it. When the
 * device asks for reduced motion the page does not move at all (no lean, no
 * spin), and the reply says so instead of claiming something that did not
 * happen.
 */
export function playReply(effect: PlayEffect, reducedMotion = false): string {
  if (reducedMotion && effect !== 'reset') {
    return 'This device asks for reduced motion, so I left the page still. The theme toggle and everything else still work.';
  }
  return REPLIES[effect];
}

/**
 * A short hint for a prompt that is about the play without asking for it
 * ("what is a barrel roll?", "don't tilt it"): what the real triggers are.
 * Null when the prompt is not about the play at all.
 */
export function playGuidance(prompt: string): string | null {
  const text = normalize(prompt);
  if (!HINT.test(text)) return null;
  return 'That is a small joke for the page: say “tilt” or “barrel roll” and it happens, and “reset” puts it back.';
}
