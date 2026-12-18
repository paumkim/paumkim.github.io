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
 * The lines are realised, not pasted: each class is a set of clauses and the
 * grammar in realize.ts inflects and orders them. A compound ask ("do you
 * sleep and eat?") becomes one grammatical sentence ("I do not sleep or
 * eat.") because the verbs are coordinated, not because that sentence was
 * written down.
 */

import { normalize } from './memory.ts';
import { coordinated, finish, relative, sentence } from './realize.ts';

const OFFER = 'What would you like to know about my work?';
const SCRIPT = relative('a script', { verb: 'run', object: 'in your browser' });

/** What the bar cannot do, read from the prompt so a compound ask is one sentence. */
const CANNOT: { pattern: RegExp; verb: string }[] = [
  { pattern: /\bsleep\b/, verb: 'sleep' },
  { pattern: /\beat\b|\bfood\b/, verb: 'eat' },
  { pattern: /\bdrink\b/, verb: 'drink' },
  { pattern: /\bdream\b/, verb: 'dream' },
  { pattern: /\bbreathe\b/, verb: 'breathe' },
  { pattern: /\b(?:get )?tired\b/, verb: 'get tired' },
  { pattern: /\bfeel pain\b/, verb: 'feel pain' },
];

interface Line {
  pattern: RegExp;
  /** The reply, realised from the prompt so compounds are covered. */
  reply: (text: string) => string;
}

const LINES: Line[] = [
  {
    // Tastes, favorites, and preferences: the one thing a script cannot have.
    pattern:
      /\b(?:do|did|would) you (?:like|love|enjoy|hate|prefer)\b|\bwhat(?: is| s) your favou?rite\b|\bdo you have a favou?rite\b/,
    reply: () =>
      [
        sentence({ subject: 'I', verb: 'have', object: 'no tastes or favorites' }),
        sentence({ subject: 'I', verb: 'be', object: 'a script, not a person' }),
      ].join(' '),
  },
  {
    // A body and its needs: sleeping, eating, dreaming, getting tired.
    pattern:
      /\bdo you (?:have )?(?:a )?(?:body|face|hands|heart|brain)\b|\bdo you (?:sleep|eat|drink|dream|breathe|get tired|feel pain)\b|\bare you (?:alive|mortal)\b/,
    reply: (text) => {
      const parts: string[] = [];
      if (/\b(?:body|face|hands|heart|brain)\b/.test(text)) {
        parts.push(sentence({ subject: 'I', verb: 'have', object: 'no body' }));
      }
      parts.push(sentence({ subject: 'I', verb: 'be', object: SCRIPT }));
      const cannot = CANNOT.filter((entry) => entry.pattern.test(text)).map((entry) => ({
        subject: 'I',
        verb: entry.verb,
        negated: true,
      }));
      if (cannot.length > 0) parts.push(finish(coordinated(cannot)));
      return parts.join(' ');
    },
  },
  {
    // Learning and memory: nothing persists between visits.
    pattern:
      /\b(?:can|could|do) you learn\b|\bdo you (?:remember|keep|store) (?:everything|all|stuff)\b|\bdo you forget\b|\bdo you have (?:a )?memory\b/,
    reply: () =>
      [
        sentence({ subject: 'I', verb: 'learn', negated: true, object: 'between visits' }),
        'I am a static script, and nothing is sent anywhere.',
        'Within one conversation I use the turns you already sent, and that transcript stays in this browser.',
      ].join(' '),
  },
  {
    // Age and birth: a script has none, and each page load starts fresh.
    pattern: /^how old are you$|^what is your age$|^when were you born$/,
    reply: () =>
      [
        sentence({ subject: 'I', verb: 'have', object: 'no age of my own' }),
        'I am a script, and each page load starts fresh.',
        'What the site says about Pau is on the About page.',
      ].join(' '),
  },
  {
    // Presence and activity, without claiming to be busy or idle.
    pattern: /^what are you doing(?: right now)?$|^what s new$|^are you busy$/,
    reply: () =>
      'Answering questions about Pau: work, projects, model testing, privacy, or how to get in touch. What would you like to know?',
  },
  {
    // Social closings: courtesy back, and a door left open.
    pattern: /^(?:have a )?(?:nice|good) day$|^(?:you too|same to you|likewise)$/,
    reply: () => 'Thanks, you too. Anything else you want to know before you go?',
  },
];

/**
 * A conversational answer for a prompt about the bar itself, or null.
 *
 * Every matching class contributes its claim, so a compound ask ("do you
 * have a body and can you learn?") answers both halves. One offer closes the
 * reply unless a claim already ends with its own question.
 */
export function personaLines(prompt: string): string | null {
  const text = normalize(prompt);
  const matched = LINES.filter((line) => line.pattern.test(text));
  if (matched.length === 0) return null;
  const claims = matched.map((line) => line.reply(text)).join(' ');
  return /\?/.test(claims) ? claims : `${claims} ${OFFER}`;
}
