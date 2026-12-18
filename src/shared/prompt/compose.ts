/**
 * Composes the final reply: the matched answer, shaped to the prompt that
 * asked for it.
 *
 * The responder picks what to say; this module decides how it reads back:
 * a greeting is greeted, a vague follow-up names the topic it continues, a
 * weak match is labeled as the closest thing instead of pretending, a
 * fallback suggests the subjects this site actually has, and questions
 * about being a person or a model are answered honestly. Pure and
 * deterministic, and it never adds a fact that is not already in the reply,
 * the prompt, or the site knowledge.
 */

import { normalize } from './memory.ts';
import { contentPhrase, contentWords } from './shape.ts';
import { sentences, synthesize } from './synthesize.ts';
import { HEDGE } from './voice.ts';

export interface ComposeContext {
  /** The prompt this reply answers, so a fallback can name what it missed. */
  prompt?: string;
  /** The prompt before this one, for a follow-up that continues it. */
  previousPrompt?: string;
  /** False when the match was thin: offer a rephrase instead of pretending. */
  confident?: boolean;
  /** True when the same prompt just got the same answer: say so, once. */
  repeated?: boolean;
  /** Project titles, for a fallback that suggests real subjects. */
  topics?: string[];
  email?: string;
}

const GREETING = /^(?:hi|hello|hey|yo|hola|good (?:morning|afternoon|evening))\b/;

/**
 * Questions about the bar itself: whether it is a person or a model, and what
 * it is. Every phrasing is anchored to the prompt's own subject, so a work
 * question ("how do you choose models", "what are you working on") or a
 * question about someone else ("is pau a person", "who is a person i can
 * contact") is not answered as a self report.
 */
const SELF =
  '(?:real person|human|a person|an? (?:language )?(?:ai|bot|robot|model|llm|chatbot)|chatgpt|chat gpt|gpt|gemini|claude|copilot)';

const ASKS_ABOUT_ITSELF = new RegExp(
  [
    `\\bare you (?:an? )?${SELF}\\b`,
    '\\bare you (?:real|alive|sentient|conscious|a machine|a computer)\\b',
    `\\bare you (?:actually |really )?(?:real|a real person|human|a bot|an ai|a robot|a model)\\b`,
    `\\byou are (?:not |n t )?(?:actually |really )?(?:an? )?${SELF}\\b`,
    `\\byou re (?:not |n t )?(?:actually |really )?(?:an? )?${SELF}\\b`,
    '\\byou are (?:not |n t )?(?:actually |really )?(?:real|alive|sentient|conscious|a machine|a computer)\\b',
    '\\byou re (?:not |n t )?(?:actually |really )?(?:real|alive|sentient|conscious|a machine|a computer)\\b',
    `\\b(?:not sure|unsure|doubt|don t think|do not think|wondering)\\b.*\\b(?:you|this)\\b.*\\b(?:real|human|person|bot|ai|robot|model|llm|fake|person)\\b`,
    `\\bhow do you know\\b.*\\byou (?:are|re|r)\\b.*\\b(?:real|human|person|bot|ai|robot|model|fake)\\b`,
    `\\bhow do you know\\b.*\\b(?:not (?:a |an )?(?:real|human|person|bot|ai|robot|model)|not real|not human)\\b`,
    `\\bam i (?:talking|speaking|chatting) (?:to|with) (?:an? )?${SELF}\\b`,
    `\\bis (?:this|it) (?:an? )?${SELF}\\b`,
    '^(?:what|which) (?:model|llm|ai) (?:are you|do you use|is this)$',
    '^do you use (?:a |an )?(?:language )?model$',
    '^what are you$',
  ].join('|'),
);

/**
 * Mood and help are about the bar only when the whole prompt is: a prompt
 * that carries another subject ("help me choose a model", "how are you open
 * to work", "what do you know about goal-loop") keeps that subject.
 */
const ASKS_HOW_IT_IS =
  /^(?:how are you(?: doing)?|how s it going|what s up|how do you feel)(?: today| right now| this morning| lately)?$/;

const ASKS_FOR_HELP =
  /^(?:(?:(?:can|could|would|will) you |do you have )?(?:help(?: me)?|what can you do|what do you know|what are the commands|commands?|what can i ask(?: you)?|what should i ask(?: you)?|(?:use|access|run|call)(?: any| a| the)? tools?|(?:any |some )?tools?)|(?:can|could|do) you (?:use|access|run|call|have)(?: any| a| the| some)? tools?)(?: (?:here|please|with that))?$/;

const SMALL_TALK: { pattern: RegExp; reply: string }[] = [
  {
    pattern: ASKS_ABOUT_ITSELF,
    reply:
      'I am not a person: I am a small script running in your browser, answering from what this site says about Pau. No model, no server, no network.',
  },
  {
    pattern: ASKS_HOW_IT_IS,
    reply:
      'I have no mood to report, but the conversation is going fine. What would you like to know about my work?',
  },
  {
    pattern: /^do you have (?:feelings|emotions)$/,
    reply:
      'No feelings: I am a small script running in your browser, not a person. What would you like to know about my work?',
  },
  {
    pattern: /^who (?:made|built|created|wrote|post|posts|posted|publish|published|owns?|runs?|maintains?) (?:this |the )?(?:site|website|page|portfolio)\??$/,
    reply:
      'Pau Kim made this site. This page is part of the same static portfolio.',
  },
  {
    pattern: /^who (?:made|built|created|wrote) you$/,
    reply:
      'Pau Kim made this site and the script in it. I am not a person: just a small program in your browser, answering from what the site says.',
  },
  {
    pattern: ASKS_FOR_HELP,
    reply:
      'I answer from what this site says: my work and projects, model testing, how I choose models, the lucid loop, and whether I am open to work. I also know which page you are on, the local time from your device, do arithmetic exactly and show the steps (1+1, 15% of 80, sqrt 16), switch this site between light and dark mode, and play a small joke on the page if you say “tilt” or “barrel roll” (“reset” undoes it). Anything I do not know goes to email.',
  },
  {
    pattern:
      /^(?:how long (?:can|could|will) (?:you|we|i|this) (?:talk|chat|keep (?:talking|chatting|going)|go on)(?: for)?|can (?:we|you|i) (?:keep (?:talking|chatting|going)|talk (?:more|longer))|are you (?:still )?(?:there|here|online|available))(?:\?)?$/,
    reply:
      'As long as you like. There is no time limit here: ask as many questions as you want about my work, projects, or how to get in touch.',
  },
  {
    pattern: /^are you sure(?: about (?:that|this|it))?$/,
    reply:
      'I can only be sure about what is written on this site. For anything that needs a real confirmation, ask Pau directly.',
  },
  // Everyday conversational moves. The bar does not invent sentences, so a
  // move it has no line for falls through to the content match (and then to
  // the fallback); these are the lines it can say on its own.
  {
    pattern: /^(?:that|this)(?: is| s| was)? (?:not|isn t|wasn t) what i (?:meant|asked|wanted)$|^(?:that|this) is wrong$|^not helpful$|^(?:you )?(?:did not|didn t|don t) answer(?: my question)?$/,
    reply:
      'You are right, that missed. Ask it another way, or name the subject (goal-loop, Model Lab, privacy, contact) and I will answer from what the site says.',
  },
  {
    pattern: /^(?:can t|cant|why can t|why don t) you just (?:tell|answer|say)(?: me)?$|^just (?:tell|answer|say)(?: me)?(?: already)?$/,
    reply:
      'Of course. What would you like to know? I can answer about my work, projects, model testing, privacy, or how to reach Pau.',
  },
  {
    pattern: /^nice to meet you(?: too)?$|^(?:good|great|pleased) to meet you$/,
    reply: 'Nice to meet you too. Ask me about my work, projects, or how to reach Pau.',
  },
  {
    pattern: /^(?:(?:ha){2,}h?|(?:he){2,}h?|lol|lmao|rofl)$/,
    reply: 'Glad you are enjoying it. What else can I help with?',
  },
  {
    pattern: /^(?:tell me|do you know|got any|any) (?:a |an |some )?jokes?$|^make me laugh$/,
    reply:
      'I would tell you a joke about infinite loops, but I would just say it again. And again. And again. What else can I help with?',
  },
  {
    // Hobbies and other small-talk objects only: a work question ("do you
    // like model lab?") keeps its own subject instead of getting this line.
    pattern: /^do you (?:like|love|enjoy|hate) (?:music|movies?|films?|books?|reading|food|coffee|tea|dogs?|cats?|animals?|games?|gaming|sports?|art|painting)\b/,
    reply:
      'I do not have tastes to report: I am a script, not a person. Ask me about my work, projects, or how to reach Pau.',
  },
  {
    pattern: /^do you (?:sleep|eat|drink|dream|get tired|have a body)\b/,
    reply:
      'I have no body: I am a script running in your browser, so I do not sleep, eat, or dream. What would you like to know about my work?',
  },
  {
    pattern: /^(?:(?:can|do) you )?speak (?:other )?languages?$|^what languages do you speak$/,
    reply: 'I answer in English only: the site content is in English. What would you like to know about my work?',
  },
];

/** A prompt that is only a greeting: "hi", "hello!" */
export function isGreetingOnly(prompt: string): boolean {
  const rest = normalize(prompt).replace(GREETING, '').trim();
  return GREETING.test(normalize(prompt)) && rest === '';
}

/** A short honest answer to questions about the Prompt bar itself, or null. */
export function smallTalk(prompt: string): string | null {
  const text = normalize(prompt);
  for (const entry of SMALL_TALK) {
    if (entry.pattern.test(text)) return entry.reply;
  }
  return null;
}

/** "On “what was goal-loop”: ..." for a follow-up that continues the last prompt. */
function continuation(previousPrompt: string): string {
  const short = previousPrompt.replace(/\s+/g, ' ').trim();
  const clipped =
    short.length > 60 ? `${short.slice(0, 57).replace(/\s+\S*$/, '')}…` : short;
  return `On “${clipped}”: `;
}

/**
 * Shape a reply to the prompt. The reply is always kept as the body; the
 * only additions are an honest frame around it.
 */
export function composeReply(prompt: string, reply: string, context: ComposeContext = {}): string {
  if (!reply.trim()) return reply;

  const talk = smallTalk(prompt);
  if (talk) return talk;

  // A greeting, alone or followed by a real question ("hi, are you open to
  // work?"), is greeted once before the answer.
  if (GREETING.test(normalize(prompt)) && !/^(?:hi|hello|hey|yo|hola)\b/i.test(reply)) {
    return `Hello. ${synthesizeReply(reply)}`;
  }

  if (context.confident === false && !reply.endsWith(HEDGE.trim())) {
    return `${synthesizeReply(reply)}${HEDGE}`;
  }

  if (context.previousPrompt && /^(?:and|so|but|then|also)\b|^(?:what about|how about)\b/.test(normalize(prompt))) {
    return `${continuation(context.previousPrompt)}${synthesizeReply(reply)}`;
  }

  return synthesizeReply(reply);
}

/**
 * The synth pass over a source reply. A one-sentence reply is already one
 * sentence: it is returned untouched, so short answers never gain or lose
 * emphasis from punctuation tidying.
 */
export function synthesizeReply(reply: string): string {
  return sentences(reply).length > 1 ? synthesize(reply) : reply;
}

/**
 * Join part answers into one reply: each part is synthesised on its own (so a
 * repeated sentence disappears), then parts that restate the part before them
 * are merged, and the rest read as consecutive sentences of one answer.
 */
export function joinParts(parts: string[]): string {
  return synthesize(parts.map((part) => synthesizeReply(part)).join(' '));
}

/**
 * Topics ordered by how many of their words the prompt actually used, so a
 * fallback can name the closest real subject first instead of listing the
 * first three in file order. Stable: equal scores keep their original order.
 */
function rankTopics(topics: string[], prompt: string): string[] {
  const asked = new Set(contentWords(prompt));
  if (asked.size === 0) return topics;
  const overlap = (topic: string) =>
    contentWords(topic).filter((word) => asked.has(word)).length;
  return topics
    .map((topic, index) => ({ topic, index, score: overlap(topic) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.topic);
}

/**
 * The reply when nothing matched: say what is known, name the subject that
 * was asked about when the prompt has one, offer real subjects, and keep
 * email as the honest exit.
 */
export function fallbackReply(context: ComposeContext = {}): string {
  const topics = rankTopics(context.topics ?? [], context.prompt ?? '').slice(0, 3);
  const email = context.email ?? 'paukim.portfolio@gmail.com';
  const phrase = contentPhrase(context.prompt ?? '');
  // Echo the subject only when it reads like one: one short token is usually
  // noise ("asdf"), not a question about something.
  const subject =
    phrase && (phrase.includes(' ') || phrase.length >= 4) ? `“${phrase}”` : '';
  const offer =
    topics.length > 0
      ? ` I can talk about ${topics.length === 1 ? topics[0] : `${topics.slice(0, -1).join(', ')}, or ${topics.at(-1)}`}.`
      : '';
  // Asking twice is a signal: say the answer has not changed instead of
  // printing the same paragraph again.
  const opening = context.repeated
    ? `Still nothing${subject ? ` about ${subject}` : ' new'} on this site.`
    : `I only know what is written on this site, and that did not match.${subject ? ` I have nothing about ${subject}.` : ''}`;
  return `${opening}${offer} Email me at ${email} for anything else.`;
}
