/**
 * Conversational lines for prompts about the bar itself that the site has no
 * fact for.
 *
 * The bar's speech is free where it makes no claim: it may say what it is
 * (a script), what it cannot have (a body, tastes, an age), and how the
 * conversation works, without inventing anything. Only assertions about
 * Pau's work, projects, or contact must come from the site, so this layer
 * runs late: after the grounded sources have had their chance, and only
 * when nothing matched.
 *
 * Each entry is a class of prompts, not one phrasing: every "do you like X"
 * is answered by the same honest stance, so the vocabulary grows by rule
 * instead of by adding one sentence per wording.
 */

import { normalize } from './memory.ts';

const LINES: { pattern: RegExp; reply: string }[] = [
  {
    // Tastes, favorites, and preferences: the one thing a script cannot have.
    pattern:
      /\b(?:do|did|would) you (?:like|love|enjoy|hate|prefer)\b|\bwhat(?: is| s) your favou?rite\b|\bdo you have a favou?rite\b/,
    reply:
      'I have no tastes or favorites: I am a script, not a person. I can tell you about my work, projects, or how to reach Pau.',
  },
  {
    // A body and its needs: sleeping, eating, dreaming, getting tired.
    pattern:
      /\bdo you (?:have )?(?:a )?(?:body|face|hands|heart|brain)\b|\bdo you (?:sleep|eat|drink|dream|breathe|get tired|feel pain)\b|\bare you (?:alive|mortal)\b/,
    reply:
      'I have no body: I am a script running in your browser, so I do not sleep, eat, or dream. What would you like to know about my work?',
  },
  {
    // Learning and memory: nothing persists between visits.
    pattern:
      /\b(?:can|could|do) you learn\b|\bdo you (?:remember|keep|store) (?:everything|all|stuff)\b|\bdo you forget\b|\bdo you have (?:a )?memory\b/,
    reply:
      'I do not learn between visits: I am a static script, and nothing is sent anywhere. Within one conversation I use the turns you already sent, and that transcript stays in this browser.',
  },
  {
    // Age and birth: a script has none, and each page load starts fresh.
    pattern: /^how old are you$|^what is your age$|^when were you born$/,
    reply:
      'I have no age of my own: I am a script, and each page load starts fresh. What the site says about Pau is on the About page.',
  },
  {
    // Presence and activity, without claiming to be busy or idle.
    pattern: /^what are you doing(?: right now)?$|^what s new$|^are you busy$/,
    reply:
      'Answering questions about Pau: work, projects, model testing, privacy, or how to get in touch. What would you like to know?',
  },
  {
    // Social closings: courtesy back, and a door left open.
    pattern: /^(?:have a )?(?:nice|good) day$|^(?:you too|same to you|likewise)$/,
    reply: 'Thanks, you too. Anything else you want to know before you go?',
  },
];

/** A conversational line for a prompt about the bar itself, or null. */
export function personaLines(prompt: string): string | null {
  const text = normalize(prompt);
  for (const line of LINES) if (line.pattern.test(text)) return line.reply;
  return null;
}
