/**
 * The Prompt bar as a conversation: one entry point that sees the whole
 * transcript, not just the latest prompt.
 *
 * converse() replays the turns in order and answers like a chat model would:
 * recall what was asked before, repeat the last exchange, pull a link by
 * name, expand a bare follow-up onto the previous topic, and otherwise fall
 * back to the deterministic Responder. Still no network, no model, no
 * backend: every branch is a pure function of the conversation.
 *
 * Every decision is recorded as a Thought step (see thought.ts), so the bar
 * can show what actually ran in an expandable block instead of cluttering the
 * transcript. A step is recorded only when a check decided something: the
 * trace is the real path, not a script of what a model might do.
 */

import { answer, projectMatch, type Answer, type Knowledge } from './responder.ts';
import {
  expandFollowUp,
  isFollowUp,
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
import { calcAnswer, explainText, isStepsRequest, stripStepsRequest } from './calc.ts';
import { matchScript, recite, type PageScript } from './page-script.ts';
import {
  resolveTheme,
  themeGuidance,
  themeRequest,
  type PromptTool,
  type Theme,
} from './theme.ts';
import { playGuidance, playReply, playRequest, type PlayTool } from './play.ts';
import type { ThoughtRecorder, ThoughtStep } from './thought.ts';
import type { Turn } from './session.ts';

export interface ConversationAnswer extends Answer {
  /** A link the reply points at, when the reader asked for one. */
  href?: string;
  /** A change the page should make, when the prompt asked for one. */
  tool?: PromptTool | PlayTool;
  /** The decisions taken, in order, for the Thought block. */
  steps: ThoughtStep[];
}

export interface ConverseOptions extends Knowledge {
  links?: PromptLink[];
  /** The site's email, used when nothing else matches. */
  email?: string;
  /** The page the reader is on, so "what is this page about?" resolves exactly. */
  page?: PageContext;
  /** The device clock, read at submit time. */
  now?: Date;
  /** The theme currently on, so "toggle the theme" flips instead of guessing. */
  theme?: Theme;
  /** The script compiled for this page: every fact it states, recited. */
  script?: PageScript;
  /** True when the device asks for reduced motion, so a spin is not claimed. */
  reducedMotion?: boolean;
}

/** What the decision script returns before the trace is attached. */
type Decision = Answer & { href?: string; tool?: PromptTool | PlayTool };

const EMAIL = 'paukim.portfolio@gmail.com';

/** A score this low is a keyword coincidence, not a real match. */
export const CONFIDENT_SCORE = 3;

/** Answer one prompt in the context of the turns before it, with its trace. */
export function converse(
  prompt: string,
  turns: Turn[] = [],
  options: ConverseOptions = {},
): ConversationAnswer {
  const steps: ThoughtStep[] = [];
  const record: ThoughtRecorder = (title, detail) =>
    steps.push(detail ? { title, detail } : { title });
  const result = decide(prompt.trim(), turns, options, record);
  return { ...result, steps, text: result.text };
}

/** The decision script itself: checks in a fixed order, first decisive one wins. */
function decide(
  text: string,
  turns: Turn[],
  options: ConverseOptions,
  record: ThoughtRecorder,
): Decision {
  if (!text) {
    record('Read the prompt', 'it was empty');
    return { fallback: false, text: 'Ask me anything about my work.' };
  }
  record('Read the prompt', `${text.length} characters, ${turns.length} earlier turns`);

  const topics = (options.topics ?? []).map((topic) => topic.title);

  // A theme request is the one prompt that changes the page: decide the
  // theme here (pure), and let the bar apply it through the header toggle.
  // Anything merely about the theme ("what is dark mode?", "don't") gets
  // guidance instead of an action.
  const theme = themeRequest(text);
  if (theme) {
    const next = resolveTheme(theme, options.theme);
    record('Recognized a theme request', `${options.theme ?? 'unknown'} → ${next}`);
    return {
      fallback: false,
      text:
        options.theme === next
          ? `It is already ${next} mode.`
          : `Switched to ${next} mode.`,
      tool: { name: 'theme', theme: next },
    };
  }
  const guidance = themeGuidance(text, options.theme);
  if (guidance) {
    record('The theme was mentioned, not requested', 'answered with guidance');
    return { fallback: false, text: guidance };
  }

  // Page play: the small nostalgic pranks ("tilt", "barrel roll") change the
  // page like the theme does, and "reset" puts it back. Anything merely about
  // them ("what is a barrel roll?") gets a hint instead of an action.
  const play = playRequest(text);
  if (play) {
    record('Recognized a page play', play);
    return {
      fallback: false,
      text: playReply(play, options.reducedMotion),
      tool: { name: 'play', effect: play },
    };
  }
  const playHint = playGuidance(text);
  if (playHint) {
    record('The page play was mentioned, not requested', 'answered with guidance');
    return { fallback: false, text: playHint };
  }

  // Questions about the bar itself ("are you a person?") get an honest
  // answer before any keyword matching.
  const talk = smallTalk(text);
  if (talk) {
    record('Answered about the bar itself');
    return { fallback: false, text: talk };
  }

  // "What is this page about?" and "what time is it?" are about where the
  // reader is, not about the site's content: answer from the page the bar
  // was rendered on and from the device clock.
  if (isHereQuestion(text) && options.page) {
    record('Read the current page', `${options.page.path} · ${options.page.title}`);
    return { fallback: false, text: hereAnswer(options.page) };
  }
  if (isTimeQuestion(text)) {
    const now = options.now ?? new Date();
    record('Read the device clock', now.toISOString());
    return { fallback: false, text: timeAnswer(now, { prompt: text }) };
  }

  // The page's own script: facts stated on the page ("how old is Pau Kim"
  // from the Personal record) are recited before generic content matching,
  // so the answer is the page's answer, not a keyword coincidence.
  if (options.script) {
    const entry = matchScript(text, options.script);
    if (entry) {
      record('Read the page script', `${entry.origin} · ${entry.id}`);
      const now = options.now ?? new Date();
      return { fallback: false, text: recite(entry, now) };
    }
  }

  // Arithmetic ("what is one plus one", "1+1") is parsed and computed here,
  // exactly, with the expression shown so the answer can be checked. The
  // whole prompt has to be arithmetic: a sentence with a number in it is
  // answered as before. A request for the steps ("step by step", "why?")
  // is stripped first and always gets the working, even for one operation.
  const wantsSteps = isStepsRequest(text);
  const calc = calcAnswer(wantsSteps ? stripStepsRequest(text) : text);
  if (calc) {
    record('Calculated the arithmetic', calc.expression);
    if (!wantsSteps) return { fallback: false, text: calc.text };
    record('Explained the steps', `${calc.steps.length + 1} lines`);
    return { fallback: false, text: explainText(calc) };
  }

  // "why?" or "show the steps" right after a calculation asks about that
  // calculation, not about the site: redo it in the open. A steps request
  // that still carries a topic ("explain goal-loop") is not about the math.
  const bare = stripStepsRequest(text);
  if (wantsSteps && (bare === '' || isFollowUp(bare))) {
    const previous = lastTurn(turns)?.prompt ?? '';
    const again = calcAnswer(previous);
    if (again) {
      record('Explained the steps', `of “${previous.slice(0, 48)}”`);
      return { fallback: false, text: explainText(again) };
    }
  }

  // "Say that again" / "what did you mean" is about the last exchange.
  if (isRepeat(text)) {
    const repeated = repeatAnswer(turns);
    if (repeated) {
      record('Repeated the last exchange');
      return { fallback: false, text: repeated };
    }
  }

  // "What was the second question?" picks one turn; a plain "what have I
  // asked" recaps them all.
  if (isRecall(text) || /\b(?:first|second|third|fourth|fifth|last)\b/.test(normalize(text))) {
    const picked = pickTurn(turns, text);
    if (picked) {
      record('Recalled a turn', `“${picked.prompt.slice(0, 48)}”`);
      return {
        fallback: false,
        text: `You asked: “${picked.prompt}”\n\nI answered: ${picked.reply || '(no answer yet)'}`,
      };
    }
    if (isRecall(text)) {
      record('Recalled the conversation', `${turns.length} turns`);
      return { fallback: false, text: recallAnswer(turns) };
    }
  }

  // "Give me that link" pulls a real link: named in the prompt, or from the
  // topic of the previous turn.
  if (isLinkRequest(text)) {
    const link = findLink(text, options.links ?? [], lastTurn(turns)?.prompt ?? '');
    if (link) {
      record('Found a link', `${link.label} · ${link.url}`);
      return {
        fallback: false,
        href: link.url,
        text: `Here it is: ${link.label}${link.note ? ` (${link.note})` : ''}.`,
      };
    }
    record('Looked for a link', 'none matched');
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
    if (!contextual.fallback) {
      record('Expanded the follow-up', `onto “${expanded.slice(0, 48)}”`);
      return { ...contextual, text: compose(contextual.text) };
    }
  }

  // A prompt that names a project gets that project's page link appended,
  // so "tell me about goal-loop" ends with where to read more.
  const result = answer(text, options);
  if (result.fallback) {
    record('Matched the site content', 'no match');
    return { fallback: true, text: fallbackReply({ topics, email: options.email }) };
  }
  record(
    'Matched the site content',
    `intent “${result.match?.id ?? 'unknown'}”, score ${result.match?.score ?? 0}${result.match?.phrase ? ', phrase hit' : ''}`,
  );

  // Greetings and thanks are complete answers on their own; only a topical
  // match can be too thin to trust.
  const conversational = result.match?.id === 'hello' || result.match?.id === 'thanks';
  const confident =
    conversational ||
    (result.match?.phrase ?? false) ||
    (result.match?.score ?? CONFIDENT_SCORE) >= CONFIDENT_SCORE;
  if (!confident) record('Hedged the reply', 'the match was thin');

  const topic = projectMatch(text, options.topics ?? []);
  if (topic) {
    const page = (options.links ?? []).find((link) => link.url === `/work/${topic.slug}/`);
    if (page) {
      record('Attached the project page', page.url);
      return { ...result, text: compose(result.text, confident), href: page.url };
    }
  }
  return { ...result, text: compose(result.text, confident) };
}
