/**
 * The agent loop's topic: one canonical subject per turn.
 *
 * The state tracker needs a stable key for "what is this turn about". A raw
 * subject phrase changes with the phrasing ("tell me about goal-loop" versus
 * "how much do you know about goal-loop?"), so the same site intent was
 * counted as a new topic on every ask. The loop therefore names a turn by the
 * intent the responder matched, and only falls back to the prompt's subject
 * phrase when nothing on the site matches.
 *
 * Pure and deterministic: the same prompt and knowledge always resolve to the
 * same topic, with no model and no network.
 */
import { normalize } from './memory.ts';
import { rankIntents, type Knowledge } from './responder.ts';
import { contentPhrase, contentWords } from './shape.ts';

/** How a prompt becomes the loop's topic. */
export type TopicResolver = (text: string) => string;

/** A topic match this strong is a real subject, not a keyword coincidence (a prefix hit can score 2). */
const TOPIC_SCORE = 3;

/** The prompt's own subject phrase, used when no site intent matches. */
export function fallbackTopic(text: string): string {
  const phrase = contentPhrase(text);
  if (phrase) return phrase;
  const words = contentWords(text);
  if (words.length > 0) return words.slice(0, 4).join(' ');
  // Fall back to raw normalized words so short prompts still name a topic.
  const raw = normalize(text).split(' ').filter((word) => word.length > 1);
  return raw.slice(0, 4).join(' ');
}

/**
 * The canonical topic of a prompt: the matched intent's id when the match is
 * real, otherwise the prompt's subject phrase. The intent id is stable across
 * phrasings, so "tell me about goal-loop" and "how much do you know about
 * goal-loop?" are the same topic.
 */
export function canonicalTopic(text: string, knowledge: Knowledge = {}): string {
  const [best] = rankIntents(text, knowledge);
  if (best && (best.phrase || best.score >= TOPIC_SCORE)) return best.intent.id;
  return fallbackTopic(text);
}

/**
 * A memoized resolver for one conversation replay. A transcript that repeats
 * a prompt resolves it once, and a long conversation keeps one lookup per
 * distinct prompt instead of one per turn.
 */
export function topicResolver(knowledge: Knowledge = {}): TopicResolver {
  const cache = new Map<string, string>();
  return (text: string): string => {
    const hit = cache.get(text);
    if (hit !== undefined) return hit;
    const topic = canonicalTopic(text, knowledge);
    cache.set(text, topic);
    return topic;
  };
}