/**
 * Answers a prompt from the footer Prompt bar using only what the site says
 * about Pau. Static and deterministic: no network, no model, no backend.
 *
 * Each intent has keywords to match and one or more replies. Replies are plain
 * strings; the bar renders them as text.
 */

import { slugWords } from './memory.ts';
import { correctTypos } from './typo.ts';

export interface Intent {
  id: string;
  keywords: string[];
  replies: string[];
}

export interface Answer {
  text: string;
  /** True when nothing matched and the prompt should go to email instead. */
  fallback: boolean;
  /**
   * The intent that matched, its score, and whether a multi-word keyword
   * phrase hit (a phrase is a real question, not a keyword coincidence).
   */
  match?: { id: string; score: number; phrase: boolean };
}

/** Extra knowledge from the site content, generated at build time. */
export interface Knowledge {
  intents?: Intent[];
  topics?: { slug: string; title: string; words: string[] }[];
}

const EMAIL = 'paukim.portfolio@gmail.com';
const GITHUB = 'https://github.com/paumkim';

export const intents: Intent[] = [
  {
    id: 'who',
    // The name reaches the same answer as "you": the site's own copy asks
    // "who is Pau", and a visitor may use either voice. The bare name scores
    // below every intent that owns a stronger word ("contact Pau", "Pau's
    // projects"), so it only decides prompts nothing else answers.
    keywords: ['who', 'who are you', 'yourself', 'name', 'bio', 'about you', 'background', 'identity', 'pau', 'pau kim'],
    replies: [
      'Pau Kim, early-career automation engineer. I am starting my career around AI agents: setting them up, supervising them through long sessions, and breaking loops when they get stuck. I build the workspace they start in and the harness they run in.',
      'I am Pau Kim, early-career and model-agnostic. Most of my work starts with goal-loop, which sets up an agent workspace in milliseconds so the work starts immediately.',
    ],
  },
  {
    id: 'what',
    keywords: ['what do you do', 'what you do', 'work', 'your job', 'your role', 'automation', 'engineer', 'developer', 'programmer'],
    replies: [
      'Early-career agent automation. I build agent workspaces and harnesses, supervise agents through sustained sessions, and test models on real tasks. No loyalty to any provider or model.',
      'I design the environment agents run in: project rules, docs, a spec, and a task loop generated in the right shape before work begins. Then I supervise the run and break loops when the agent gets stuck.',
    ],
  },
  {
    id: 'goal-loop',
    keywords: ['goal-loop', 'goalloop', 'goal loop', 'workspace', 'harness', 'cli'],
    replies: [
      'goal-loop generates a ready workspace for an agent in milliseconds: project rules, docs, a spec, and a task loop. You open your CLI and everything is set up.',
      'Most of my projects begin with goal-loop. The workspace is created in milliseconds, so I never start from zero. The goal-loop project page has the details.',
    ],
  },
  {
    id: 'projects',
    keywords: ['project', 'projects', 'built', 'what have you built', 'what did you build', 'portfolio', 'case study', 'show me', 'examples', 'model lab', 'lab'],
    replies: [
      'Three things so far: goal-loop, a workspace generator for agents; Model Lab, self-directed sustained multi-model testing and loop-breaking field notes, not client work; and this site, a static Astro portfolio with a local Prompt bar and no backend. The Work page lists them.',
    ],
  },
  {
    id: 'model-testing',
    keywords: [
      'model testing', 'testing models', 'test a model', 'evaluate', 'evaluation',
      'early access', 'early-access', 'stealth', 'stealth model', 'access',
      'test', 'testing', 'tried models', 'benchmark',
    ],
    replies: [
      'Yes. I am open to authorized early-access model testing, including stealth models under agreed terms. I run the same real tasks across models and measure task success, retries and interventions, instruction following, tool use and error recovery, time, and cost per successful task.',
      'I do sustained high-volume model testing within an agreed budget: authorized access only, provider terms and confidentiality respected, budget caps and stopping rules set before a run. Verdicts are by role, not a universal winner.',
    ],
  },
  {
    id: 'model-choice',
    keywords: [
      'choose models', 'how do you choose', 'which model', 'model choice',
      'choose', 'models', 'model', 'cost', 'expensive', 'cheap', 'fast',
      'routing', 'route', '24/7', 'frontier', 'budget', 'tier', 'tiers',
    ],
    replies: [
      'Script first, then cheap and fast as the default. A strong model is bounded to planning, review, and ambiguous work. Expensive frontier models are not the default for continuous 24/7 automation; budget and step caps with a fallback keep cost per successful task in bounds.',
      'I choose by task role and cost, with no loyalty to any provider or model: a script where a script works, a cheap fast model for routine steps, and a strong model only where judgment matters, always with caps and a fallback.',
    ],
  },
  {
    id: 'lucid-loop',
    keywords: [
      'lucid loop', 'lucid', 'loop', 'loops', 'looping', 'stuck',
      'repeats', 'repeating', 'keeps failing',
    ],
    replies: [
      'A lucid loop is when the agent knows it is stuck, can describe the problem and the fix perfectly, and still repeats the failed action. I break it by stopping, inspecting actual state (logs, diffs, tests), shrinking the task, changing the tool, model, or context, then handing off or resetting and verifying against real state.',
      'The lucid loop: correct words, repeated failure. The agent could describe the exit perfectly and still could not take it. Stop, inspect logs, diffs, and tests, shrink the task, change something real, then verify — asking again does not break it.',
    ],
  },
  {
    id: 'hire',
    keywords: [
      'hire', 'hire you', 'available', 'open to', 'open for work',
      'job', 'role', 'position', 'client', 'clients', 'opportunit',
      'freelance', 'contract', 'build me', 'can you build', 'work with you',
      'help me', 'what are you looking for', 'looking for work', 'looking for a role',
      'looking for a job', 'job hunting',
    ],
    replies: [
      'Yes. I am early-career and open to a junior automation role, small pilot projects, and authorized early-access model testing. Send me a note with the task and budget and I will reply personally.',
    ],
  },
  {
    id: 'contact',
    keywords: ['contact', 'email', 'email address', 'reach', 'how do i reach you', 'get in touch', 'talk to you', 'talk with you', 'speak with you', 'speak to you', 'write to you', 'send a message', 'message you', 'message', 'touch', 'github', 'reach out'],
    replies: [
      `Email is best: ${EMAIL}. I read everything and reply personally. GitHub is ${GITHUB}.`,
    ],
  },
  {
    id: 'skills',
    keywords: ['skill', 'skills', 'stack', 'tech stack', 'programming language', 'experience', 'what do you know', 'what tools do you use', 'code', 'coding', 'write code'],
    replies: [
      'Early-career, with sustained hands-on agent work: supervising and correcting agents through long sessions, breaking loops, building goal-loop and this site in TypeScript and Astro, and testing many models on real tasks by task success, retries, tool use, time, and cost per successful task.',
    ],
  },
  {
    id: 'this-site',
    // "deployed" is the reader's word for where the site runs; the reply
    // names both hosts, so the deployment words belong to it. "live" alone is
    // the residence intent's word, so the status question keeps its two-word
    // phrase ("site live") and outranks it.
    keywords: ['site', 'website', 'site live', 'live site', 'built this', 'astro', 'how did you make', 'deploy', 'deployed', 'deployment'],
    replies: [
      'This site is static Astro served from Cloudflare Workers, with GitHub Pages as the fallback: content collections for projects, a light and dark theme, and this prompt bar. No backend, so every answer here comes from a fixed script.',
    ],
  },
  {
    id: 'hello',
    // Every greeting the reply composition already recognizes, so a polite
    // opener is greeted instead of falling through to the email fallback.
    keywords: [
      'hi', 'hello', 'hey', 'yo', 'hola',
      'greetings', 'good morning', 'good afternoon', 'good evening',
    ],
    replies: [
      'Hello. Ask me about my work, goal-loop, or whether I am open to new projects.',
    ],
  },
  {
    id: 'thanks',
    keywords: ['thanks', 'thank you', 'cheers', 'appreciate'],
    replies: ['You are welcome. Anything else you want to know?'],
  },
  {
    id: 'goodbye',
    // A farewell is small talk too: it closes the conversation instead of
    // being reported as an unknown subject.
    keywords: [
      'bye', 'goodbye', 'good bye', 'good night', 'goodnight',
      'see you', 'see ya', 'take care',
    ],
    replies: ['Goodbye. Thanks for stopping by.'],
  },
];

/** Words too common to decide an intent on their own. */
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'does', 'for', 'how', 'i', 'in', 'is',
  'it', 'me', 'my', 'of', 'on', 'or', 'the', 'this', 'to', 'what', 'who', 'with',
  'you', 'your', 'about', 'tell', 'more', 'please', 'would', 'could', 'should',
  'have', 'new',
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(text: string): string[] {
  // A slug reads as its words: "model-lab" offers "model" and "lab".
  return slugWords(text)
    .split(' ')
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/** A scored intent, best first: the shape the conversation reads confidence from. */
export interface IntentMatch {
  intent: Intent;
  score: number;
  phrase: boolean;
}

/**
 * Every word the matcher could see, for one-edit typo repair. Replies count
 * too: a word the site itself writes is a real word, so a same-first-letter
 * swap like "from"/"form" is never read as a typo. The guard generator builds
 * the same set, so it is exported.
 */
export function vocabulary(list: Intent[]): Set<string> {
  const known = new Set<string>();
  const learn = (text: string) => {
    for (const token of normalize(text).split(' ')) {
      if (token.length >= 4) known.add(token);
    }
  };
  for (const intent of list) {
    for (const keyword of intent.keywords) learn(keyword);
    for (const reply of intent.replies) learn(reply);
  }
  return known;
}

/** One keyword, normalized once: the matcher reads the same intents on every prompt. */
interface KeywordForm {
  word: string;
  /** More than one word: matched as a phrase. */
  phrase: boolean;
  /** A phrase made only of stop words is a question frame, not a subject. */
  frame: boolean;
  /** A hyphenated compound name ("model-lab") must match whole. */
  compound: boolean;
  /** The phrase with its word boundaries, for a whole-phrase test. */
  padded: string;
}

const KEYWORD_FORMS = new WeakMap<Intent, KeywordForm[]>();

function keywordForms(intent: Intent): KeywordForm[] {
  const cached = KEYWORD_FORMS.get(intent);
  if (cached) return cached;
  const forms = intent.keywords.map((keyword) => {
    const word = normalize(keyword);
    return {
      word,
      phrase: word.includes(' '),
      frame: word.split(' ').every((part) => STOP_WORDS.has(part)),
      compound: word.includes('-'),
      padded: ` ${word} `,
    };
  });
  KEYWORD_FORMS.set(intent, forms);
  return forms;
}

const NO_EXTRA_INTENTS: Intent[] = [];

/** The intents and the typo vocabulary for one knowledge set, built once. */
interface KnowledgeIndex {
  all: Intent[];
  known: Set<string>;
}

const KNOWLEDGE_INDEXES = new WeakMap<Intent[], KnowledgeIndex>();

function knowledgeIndex(extra: Intent[]): KnowledgeIndex {
  const cached = KNOWLEDGE_INDEXES.get(extra);
  if (cached) return cached;
  const all = extra.length > 0 ? [...intents, ...extra] : intents;
  const index: KnowledgeIndex = { all, known: vocabulary(all) };
  KNOWLEDGE_INDEXES.set(extra, index);
  return index;
}

/**
 * Score each intent by keyword hits, best first. Whole-word hits score higher
 * than prefix hits, a hit on a long keyword phrase counts once, and an unknown
 * word one edit from a known one is read as that word first. A tied score goes
 * to the longer exact word ("cookies" over "site"): a longer word is the more
 * specific evidence. A phrase hit is specific by itself, so ties there and
 * between equally long words keep the intent order.
 *
 * A phrase made only of stop words is a question frame ("what do you do"), not
 * a subject: it scores as one exact hit, so the prompt's real subject can
 * outrank it ("what do you do with my email" is about email).
 *
 * The intents' normalized keywords and the typo vocabulary are structural:
 * they are built once per intent set and reused, so a prompt pays for its own
 * words only.
 */
export function rankIntents(prompt: string, knowledge: Knowledge = {}): IntentMatch[] {
  const { all, known } = knowledgeIndex(knowledge.intents ?? NO_EXTRA_INTENTS);
  const normalized = correctTypos(normalize(prompt), known);
  const padded = ` ${normalized} `;
  const tokens = normalized.split(' ').filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  const tokenSet = new Set(tokens);

  const ranked: IntentMatch[] = [];
  const specific = new Map<IntentMatch, number>();
  for (const intent of all) {
    let score = 0;
    let phrase = false;
    let longest = 0;
    for (const form of keywordForms(intent)) {
      if (form.phrase) {
        if (padded.includes(form.padded)) {
          score += form.frame ? 2 : 3;
          phrase = true;
        }
        continue;
      }
      if (tokenSet.has(form.word)) {
        score += 2;
        longest = Math.max(longest, form.word.length);
      } else if (
        // A hyphenated keyword is a compound name ("model-lab", "goal-loop"):
        // half of a name is not the name, so it matches whole only. Its
        // segments are keywords of their own where they mean something
        // ("model", "goal"), and counting the slug again for them would let
        // Model Lab outrank the answer that owns the word model choice.
        !form.compound &&
        tokens.some((token) => sharesPrefix(token, form.word))
      ) {
        score += 1;
      }
    }
    if (score > 0) {
      const match: IntentMatch = { intent, score, phrase };
      ranked.push(match);
      specific.set(match, longest);
    }
  }
  return ranked.sort(
    (a, b) => b.score - a.score || (specific.get(b) ?? 0) - (specific.get(a) ?? 0),
  );
}

/** The single best answer for a prompt, or the honest fallback. */
export function answer(prompt: string, knowledge: Knowledge = {}): Answer {
  const [best] = rankIntents(prompt, knowledge);

  if (!best) {
    return {
      fallback: true,
      text: `I only know what is written on this site, and that did not match. Email me at ${EMAIL} and I will answer in my own words.`,
    };
  }

  // Vary the reply within an intent so repeated prompts do not repeat verbatim.
  // A generated project intent puts its summary first; the later replies are
  // section sentences, some of which lean on the section that came before
  // ("Every project begins with the same structure"). A direct project
  // question gets that summary, while the other intents keep their variation.
  const replies = best.intent.replies;
  const index = best.intent.id.startsWith('project-')
    ? 0
    : Math.abs(hash(normalize(prompt))) % replies.length;
  return { fallback: false, text: replies[index], match: { id: best.intent.id, score: best.score, phrase: best.phrase } };
}

/**
 * The project a prompt is about, from the generated topic words. Longest
 * shared word wins so "model lab" beats "model".
 */
export function projectMatch(
  prompt: string,
  topics: { slug: string; title: string; words: string[] }[],
): { slug: string; title: string; score: number } | null {
  const tokens = new Set(words(prompt));
  const padded = ` ${slugWords(prompt)} `;
  let best: { slug: string; title: string; score: number } | null = null;
  for (const topic of topics) {
    let score = 0;
    for (const word of topic.words) {
      const phrase = slugWords(word);
      if (tokens.has(word) || (word.includes('-') && padded.includes(` ${phrase} `))) {
        score += word.length;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { slug: topic.slug, title: topic.title, score };
    }
  }
  return best;
}

/**
 * A prefix hit needs three shared letters: "site" for "sitemap" is evidence,
 * "no" for "nothing" is a coincidence.
 */
function sharesPrefix(a: string, b: string): boolean {
  return Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a));
}

function hash(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) {
    value = (value * 31 + text.charCodeAt(i)) | 0;
  }
  return value;
}
