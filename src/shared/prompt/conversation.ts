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
import type { Turn } from './session.ts';

export interface ConversationAnswer extends Answer {
  /** A link the reply points at, when the reader asked for one. */
  href?: string;
}

export interface ConverseOptions extends Knowledge {
  links?: PromptLink[];
  /** The site's email, used when nothing else matches. */
  email?: string;
}

const EMAIL = 'paukim.portfolio@gmail.com';

function previousPrompt(turns: Turn[]): string {
  return lastTurn(turns)?.prompt ?? '';
}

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
    const link = findLink(text, options.links ?? [], previousPrompt(turns));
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
  const expanded = expandFollowUp(text, turns);
  if (expanded) {
    const contextual = answer(expanded, options);
    if (!contextual.fallback) return contextual;
  }

  // A prompt that names a project gets that project's page link appended,
  // so "tell me about goal-loop" ends with where to read more.
  const result = answer(text, options);
  const topic = result.fallback ? null : projectMatch(text, options.topics ?? []);
  if (topic) {
    const page = (options.links ?? []).find((link) => link.url === `/work/${topic.slug}/`);
    if (page) return { ...result, href: page.url };
  }
  return result;
}
