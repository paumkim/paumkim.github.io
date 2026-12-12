/**
 * Answers a prompt from the footer Prompt bar using only what the site says
 * about Pau. Static and deterministic: no network, no model, no backend.
 *
 * Each intent has keywords to match and one or more replies. Replies are plain
 * strings; the bar renders them as text.
 */

export interface Intent {
  id: string;
  keywords: string[];
  replies: string[];
}

export interface Answer {
  text: string;
  /** True when nothing matched and the prompt should go to email instead. */
  fallback: boolean;
}

const EMAIL = 'paukim.portfolio@gmail.com';
const GITHUB = 'https://github.com/paumkim';

export const intents: Intent[] = [
  {
    id: 'who',
    keywords: ['who', 'who are you', 'yourself', 'name', 'bio', 'about you', 'background', 'identity'],
    replies: [
      'Pau Kim, automation engineer. I build the systems that let agents work: the workspace they start in, the harness they run in.',
      'I am Pau Kim. Most of my work starts with goal-loop, which sets up an agent workspace in milliseconds so the work starts immediately.',
    ],
  },
  {
    id: 'what',
    keywords: ['what do you do', 'what you do', 'work', 'job', 'role', 'automation', 'engineer'],
    replies: [
      'Automation engineering. I build agent workspaces and harnesses: the setup an agent needs before it can do useful work.',
      'I design the environment agents run in. That means project rules, docs, a spec, and a task loop, generated in the right shape before any work begins.',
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
    keywords: ['project', 'built', 'portfolio', 'case study', 'show me', 'examples'],
    replies: [
      'The finished project so far is goal-loop: a workspace generator for agents. Unfinished projects are left out on purpose. The Work page lists what is done.',
    ],
  },
  {
    id: 'hire',
    keywords: [
      'hire', 'available', 'open to', 'job', 'client', 'opportunit',
      'freelance', 'contract', 'build me', 'can you build', 'work with you',
      'help me',
    ],
    replies: [
      'Yes, I am open to job and client opportunities. Send me a note with what you have in mind and I will reply personally.',
    ],
  },
  {
    id: 'contact',
    keywords: ['contact', 'email', 'reach', 'talk', 'write', 'message', 'touch', 'github'],
    replies: [
      `Email is best: ${EMAIL}. I read everything and reply personally. GitHub is ${GITHUB}.`,
    ],
  },
  {
    id: 'skills',
    keywords: ['skill', 'stack', 'language', 'tech', 'tools', 'know', 'experience'],
    replies: [
      'I work on automation around agents: TypeScript and Astro on the web side, agent CLIs and workspace tooling on the harness side. The About page has my resume in progress.',
    ],
  },
  {
    id: 'this-site',
    keywords: ['site', 'website', 'built this', 'astro', 'how did you make'],
    replies: [
      'This site is static Astro on GitHub Pages: content collections for projects, a light and dark theme, and this prompt bar. No backend, so every answer here comes from a fixed script.',
    ],
  },
  {
    id: 'hello',
    keywords: ['hi', 'hello', 'hey', 'yo', 'hola'],
    replies: [
      'Hello. Ask me about my work, goal-loop, or whether I am open to new projects.',
    ],
  },
  {
    id: 'thanks',
    keywords: ['thanks', 'thank you', 'cheers', 'appreciate'],
    replies: ['You are welcome. Anything else you want to know?'],
  },
];

/** Words too common to decide an intent on their own. */
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'does', 'for', 'how', 'i', 'in', 'is',
  'it', 'me', 'my', 'of', 'on', 'or', 'the', 'to', 'what', 'who', 'with', 'you',
  'your', 'about', 'tell', 'more', 'please', 'would', 'could', 'should', 'have',
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function words(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/**
 * Score each intent by keyword hits. Whole-word hits score higher than prefix
 * hits, and a hit on a long keyword phrase counts once.
 */
export function answer(prompt: string): Answer {
  const normalized = normalize(prompt);
  const tokens = words(prompt);
  const tokenSet = new Set(tokens);

  let best: { intent: Intent; score: number } | null = null;

  for (const intent of intents) {
    let score = 0;
    for (const keyword of intent.keywords) {
      const phrase = normalize(keyword);
      if (phrase.includes(' ')) {
        if (hasPhrase(normalized, phrase)) score += 3;
        continue;
      }
      if (tokenSet.has(phrase)) {
        score += 2;
      } else if (tokens.some((token) => token.startsWith(phrase) || phrase.startsWith(token))) {
        score += 1;
      }
    }
    if (score > 0 && (!best || score > best.score)) best = { intent, score };
  }

  if (!best) {
    return {
      fallback: true,
      text: `I only know what is written on this site, and that did not match. Email me at ${EMAIL} and I will answer in my own words.`,
    };
  }

  // Vary the reply within an intent so repeated prompts do not repeat verbatim.
  const replies = best.intent.replies;
  const index = Math.abs(hash(normalized)) % replies.length;
  return { fallback: false, text: replies[index] };
}

function hasPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}

function hash(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) {
    value = (value * 31 + text.charCodeAt(i)) | 0;
  }
  return value;
}
