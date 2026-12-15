/**
 * The Prompt bar as a conversation: one entry point that sees the whole
 * transcript, not just the latest prompt.
 *
 * converse() replays the turns in order and answers like a chat model would:
 * recall what was asked before, repeat the last exchange, pull a link by
 * name, expand a bare follow-up onto the previous topic, and otherwise fall
 * back to the deterministic Responder. Still no network, no model, no
 * backend: every branch is a pure function of the conversation.
 */

import { answer, projectMatch, type Answer, type Knowledge } from './responder.ts';
import {
  expandFollowUp,
  isLinkRequest,
  isRecall,
  isRepeat,
  lastTurn,
  normalize,
  pickTurn,
  recallAnswer,
  repeatAnswer,
} from './memory.ts';
import { findLink, type PromptLink } from './links.ts';
import { composeReply, fallbackReply, smallTalk } from './compose.ts';
import { hereAnswer, isHereQuestion, isTimeQuestion, timeAnswer, type PageContext } from './here.ts';
import type { Turn } from './session.ts';

export interface ConversationAnswer extends Answer {
  /** A link the reply points at, when the reader asked for one. */
  href?: string;
}

export interface ConverseOptions extends Knowledge {
  links?: PromptLink[];
  /** The site's email, used when nothing else matches. */
  email?: string;
  /** The page the reader is on, so "what is this page about?" resolves exactly. */
  page?: PageContext;
  /** The device clock, read at submit time. */
  now?: Date;
}

const EMAIL = 'paukim.portfolio@gmail.com';

/** A score this low is a keyword coincidence, not a real match. */
export const CONFIDENT_SCORE = 3;

/** Answer one prompt in the context of the turns before it. */
export function converse(
  prompt: string,
  turns: Turn[] = [],
  options: ConverseOptions = {},
): ConversationAnswer {
  const text = prompt.trim();
  if (!text) {
    return { fallback: false, text: 'Ask me anything about my work.' };
  }

  const topics = (options.topics ?? []).map((topic) => topic.title);

  // Questions about the bar itself ("are you a person?") get an honest
  // answer before any keyword matching.
  const talk = smallTalk(text);
  if (talk) return { fallback: false, text: talk };

  // "What is this page about?" and "what time is it?" are about where the
  // reader is, not about the site's content: answer from the page the bar
  // was rendered on and from the device clock.
  if (isHereQuestion(text) && options.page) {
    return { fallback: false, text: hereAnswer(options.page) };
  }
  if (isTimeQuestion(text)) {
    const now = options.now ?? new Date();
    return { fallback: false, text: timeAnswer(now, { prompt: text }) };
  }

  // "Say that again" / "what did you mean" is about the last exchange.
  if (isRepeat(text)) {
    const repeated = repeatAnswer(turns);
    if (repeated) return { fallback: false, text: repeated };
  }

  // "What was the second question?" picks one turn; a plain "what have I
  // asked" recaps them all.
  if (isRecall(text) || /\b(?:first|second|third|fourth|fifth|last)\b/.test(normalize(text))) {
    const picked = pickTurn(turns, text);
    if (picked) {
      return {
        fallback: false,
        text: `You asked: “${picked.prompt}”\n\nI answered: ${picked.reply || '(no answer yet)'}`,
      };
    }
    if (isRecall(text)) return { fallback: false, text: recallAnswer(turns) };
  }

  // "Give me that link" pulls a real link: named in the prompt, or from the
  // topic of the previous turn.
  if (isLinkRequest(text)) {
    const link = findLink(text, options.links ?? [], lastTurn(turns)?.prompt ?? '');
    if (link) {
      return {
        fallback: false,
        href: link.url,
        text: `Here it is: ${link.label}${link.note ? ` (${link.note})` : ''}.`,
      };
    }
    return {
      fallback: true,
      text: `I do not have a link for that. Email me at ${options.email ?? EMAIL} and I will send it.`,
    };
  }

  // "Why?" / "Tell me more" borrows the previous question, then falls back
  // to the prompt on its own if that combination matches nothing.
  const previousPrompt = lastTurn(turns)?.prompt;
  const compose = (reply: string, confident = true) =>
    composeReply(text, reply, { previousPrompt, confident, topics, email: options.email });

  const expanded = expandFollowUp(text, turns);
  if (expanded) {
    const contextual = answer(expanded, options);
    if (!contextual.fallback) return { ...contextual, text: compose(contextual.text) };
  }

  // A prompt that names a project gets that project's page link appended,
  // so "tell me about goal-loop" ends with where to read more.
  const result = answer(text, options);
  if (result.fallback) {
    return { fallback: true, text: fallbackReply({ topics, email: options.email }) };
  }

  // Greetings and thanks are complete answers on their own; only a topical
  // match can be too thin to trust.
  const conversational = result.match?.id === 'hello' || result.match?.id === 'thanks';
  const confident =
    conversational ||
    (result.match?.phrase ?? false) ||
    (result.match?.score ?? CONFIDENT_SCORE) >= CONFIDENT_SCORE;
  const topic = projectMatch(text, options.topics ?? []);
  if (topic) {
    const page = (options.links ?? []).find((link) => link.url === `/work/${topic.slug}/`);
    if (page) {
      return { ...result, text: compose(result.text, confident), href: page.url };
    }
  }
  return { ...result, text: compose(result.text, confident) };
}
