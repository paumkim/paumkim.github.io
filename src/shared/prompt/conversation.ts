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
 * Every decision is recorded as a Trace step (see trace.ts), so the bar
 * can show what actually ran in an expandable block instead of cluttering the
 * transcript. A step is recorded only when a check decided something: the
 * trace is the real path, not a script of what a model might do.
 */

import { answer, intents, projectMatch, rankIntents, type Answer, type Knowledge } from './responder.ts';
import {
  expandFollowUp,
  followUpSubject,
  isFollowUp,
  isLinkRequest,
  isOrdinalRecall,
  isRecall,
  isRepeat,
  lastTurn,
  normalize,
  pickTurn,
  recallAnswer,
  recentTopicPrompt,
  repeatAnswer,
} from './memory.ts';
import { findLink, GITHUB, type PromptLink } from './links.ts';
import { composeReply, fallbackReply, joinParts, smallTalk } from './compose.ts';
import { assembleReply } from './procedural.ts';
import { contentWords, questionParts } from './shape.ts';
import { topicResolver } from './topic.ts';
import { findOnPage, hereAnswer, isHereQuestion, isTimeQuestion, mentionsPage, timeAnswer, type PageContext } from './here.ts';
import { calcAnswer, explainText, isStepsRequest, stripStepsRequest } from './calc.ts';
import { exactScriptLine, matchScript, recite, type PageScript } from './page-script.ts';
import {
  resolveTheme,
  themeGuidance,
  themeRequest,
  type PromptTool,
  type Theme,
} from './theme.ts';
import { playGuidance, playReply, playRequest, type PlayTool } from './play.ts';
import { CLEAR_REPLY, clearRequest, type ClearTool } from './clear.ts';
import { acknowledgement, acknowledgementReply } from './acknowledge.ts';
import { personaLines } from './persona.ts';
import { counted } from './realize.ts';
import type { TraceRecorder, TraceStep } from './trace.ts';
import type { Turn } from './session.ts';
import {
  chooseAction,
  evaluatePolicy,
  observe,
  policyLine,
  rewardForLastTurn,
  stateLine,
  type ActionKind,
} from './loop.ts';

export interface ConversationAnswer extends Answer {
  /** A link the reply points at, when the reader asked for one. */
  href?: string;
  /** A change the page should make, when the prompt asked for one. */
  tool?: PromptTool | PlayTool | ClearTool;
  /** The decisions taken, in order, for the Trace block. */
  steps: TraceStep[];
  /** The MDP action chosen for this turn. */
  action?: ActionKind;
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
type Decision = Answer & {
  href?: string;
  tool?: PromptTool | PlayTool | ClearTool;
  action?: ActionKind;
  /**
   * Other grounded answers the same prompt admits (a recited fact, the site
   * content, the page summary). The policy ranks these; the first is the
   * cascade's default when there is no experience to prefer another.
   */
  alternatives?: Decision[];
  /**
   * The project page this reply attaches, when it names a project. Recorded
   * only after the policy has picked the action, so the Trace never claims an
   * attachment the reply did not carry.
   */
  attach?: string;
  /**
   * How sure the attempt is: 1 for a grounded fact, the page, a link, a tool;
   * the intent's own score for a content answer; 0 for a fallback. A reply
   * under the floor is retried with another grounded approach before it is
   * shown (see retryDecision).
   */
  confidence?: number;
};
/** Below this, the reply is retried with a different grounded approach. */
export const CONFIDENCE_FLOOR = 0.7;
/** The MDP action a decision stands for. */
function decisionAction(decision: Decision): ActionKind {
  return decision.action ?? (decision.fallback ? 'fallback' : 'answer');
}
/** The confidence a decision carries: a fallback is zero, a grounded action is sure. */
function confidenceOf(decision: Decision): number {
  return decision.fallback ? 0 : decision.confidence ?? 1;
}

const EMAIL = 'paukim.portfolio@gmail.com';

/** A score this low is a keyword coincidence, not a real match. */
export const CONFIDENT_SCORE = 3;

/** Answer one prompt in the context of the turns before it, with its trace. */
export function converse(
  prompt: string,
  turns: Turn[] = [],
  options: ConverseOptions = {},
): ConversationAnswer {
  const steps: TraceStep[] = [];
  const record: TraceRecorder = (title, detail) =>
    steps.push(detail ? { title, detail } : { title });
  const text = prompt.trim();
  const earlier =
    turns.length === 0
      ? 'first turn in session'
      : `${turns.length} earlier ${turns.length === 1 ? 'turn' : 'turns'}`;
  record('Read the prompt', `${text.length} characters (${earlier})`);

  // --- MDP agent-environment loop ---
  // State s_t: observe the situation now. The topic is the canonical intent
  // the site matched, not a raw prompt fragment, so rephrasing one subject
  // does not count as a new topic on every ask.
  const resolveTopic = topicResolver(options);
  const policy = evaluatePolicy(turns, resolveTopic);
  // A bare follow-up or a link request with no named link continues the last
  // subject: inherit its topic instead of matching filler words afresh.
  const continues =
    isFollowUp(text) || (isLinkRequest(text) && !findLink(text, options.links ?? []))
      ? followUpSubject(turns)?.prompt ?? null
      : null;
  const state = observe(text, turns, policy, resolveTopic, continues);
  record('Observed state s_t', stateLine(state));

  // Reward r_t: feedback from the environment (the user's latest turn)
  // for the action taken on the previous turn.
  const reward = rewardForLastTurn(turns, text);
  if (reward) {
    const lastAction = state.lastAction ?? 'answer';
    record(
      'Observed delayed reward r_t',
      `${reward.value > 0 ? '+' : ''}${reward.value} (${reward.reason}) for the previous action ${lastAction}`,
    );
    // Fold the latest reward into the policy so this decision learns from it now.
    const prev = policy.values[lastAction];
    const n = policy.counts[lastAction] ?? 0;
    policy.values[lastAction] = prev === undefined ? reward.value : (prev * n + reward.value) / (n + 1);
    policy.counts[lastAction] = n + 1;
    policy.experience += 1;
  }
  // Policy π(a|s): learned from transcript experience, grows with turns.
  record('Policy π(a|s)', policyLine(policy));

  // Pick the action by policy over the viable grounded actions.
  // The viable set is resolved by the decision script (grounded resolvers).
  // Adapt confidence bar from experience: negative reward history => be more cautious.
  const answerValue = policy.values['answer'];
  const answerCount = policy.counts['answer'] ?? 0;
  const confidenceBar =
    answerCount >= 2 && answerValue !== undefined && answerValue < -0.25
      ? CONFIDENT_SCORE + 1
      : CONFIDENT_SCORE;

  // Direct attempt: the decision script records what it checked into its own
  // step list, so a retry can keep only the attempt that won.
  const directSteps: TraceStep[] = [];
  const direct = decide(text, turns, options, (title, detail) =>
    directSteps.push(detail ? { title, detail } : { title }), confidenceBar);
  // Double-check before the reply goes out: a fallback or a thin match is
  // retried with another grounded approach, once per approach, and the better
  // attempt wins. A sure reply skips the retry entirely.
  let result = direct;
  const directConfidence = confidenceOf(direct);
  // The decision steps (what was checked and what matched) happen before the
  // reply is scored: retrieval cannot be evaluated before it runs.
  steps.push(...directSteps);
  if (directConfidence < CONFIDENCE_FLOOR) {
    const retry = retryDecision(text, turns, options, confidenceBar);
    if (retry && retry.confidence > directConfidence) {
      record('Scored the reply', `${directConfidence.toFixed(2)} (below the ${CONFIDENCE_FLOOR} floor) → retry`);
      record('Tried another approach', `${retry.strategy} — scored ${retry.confidence.toFixed(2)}`);
      steps.push(...retry.steps);
      result = retry.decision;
    } else {
      record('Scored the reply', `${directConfidence.toFixed(2)} (below the floor; no better grounded approach)`);
    }
  }
  // The decision script says what *can* answer this prompt, and in which
  // order it would answer by default. The policy then ranks that grounded
  // set: a longer transcript means more transitions, which means a learned
  // preference that can move the pick to another answer the same prompt
  // admits. The reply always comes from the decision the policy picked, so
  // the trace names the answer that was actually shown.
  const candidates: Decision[] = [result, ...(result.alternatives ?? [])].filter(
    (candidate) => candidate.text,
  );
  const viable: ActionKind[] = [];
  for (const candidate of candidates) {
    const kind = decisionAction(candidate);
    if (!viable.includes(kind)) viable.push(kind);
  }
  const choice = chooseAction(viable, state, policy);
  const picked =
    candidates.find((candidate) => decisionAction(candidate) === choice.action) ?? result;
  const action = decisionAction(picked);
  record('Chose action a_t (policy)', `${action} — ${choice.reason}`);
  if (viable.length > 1) {
    record('Ranked the grounded options', viable.join(' → '));
  }

  // The attachment is part of acting on the chosen reply, so it is recorded
  // after the policy picked the action and only when the picked reply has it.
  if (picked.attach && picked.href === picked.attach) {
    record('Attached the project page', picked.attach);
  }

  // Next state s_{t+1}: the situation after the action. The reward for this
  // transition is not known yet: the next prompt scores it (r_{t+1}), so the
  // trace never logs the previous turn's reward as this action's return.
  const nextTopics = state.topicsSeen.length;
  record(
    'Transition s_t, a_t -> s_{t+1}',
    `t=${state.t} action=${action} reward=pending topics=${nextTopics} experience=${policy.experience}`,
  );

  const { alternatives: _ranked, attach: _attached, ...chosen } = picked;
  return { ...chosen, steps, text: picked.text, action };
}

/** One retry: a different grounded approach, its reply, and how sure it is. */
interface RetryResult {
  decision: Decision;
  steps: TraceStep[];
  confidence: number;
  strategy: string;
}
/**
 * A second look at a reply the direct attempt was not sure about. Two
 * approaches the cascade only reaches late (or not at all) are tried, each
 * grounded in what the site actually has: what is on the current page, and the
 * runner-up intent. The caller keeps the attempt only when it scores higher,
 * so the retry can only replace a weak reply with a better-grounded one, never
 * gamble. Bounded: at most one retry per approach, and only when the direct
 * attempt fell below the floor.
 */
function retryDecision(
  text: string,
  turns: Turn[],
  options: ConverseOptions,
  confidenceBar: number,
): RetryResult | null {
  // 1. What is on this page: the page index, keyword for keyword.
  if (options.page) {
    const found = findOnPage(text, options.page);
    if (found.length > 0) {
      const best = found[0];
      const detail = best.text && best.text !== best.label ? ` — ${best.text}` : '';
      const steps: TraceStep[] = [
        {
          title: 'Searched this page',
          detail: `${counted(found.length, 'match')}: ${found.map((item) => item.label).join(', ')}`,
        },
      ];
      const decision: Decision = best.href
        ? { fallback: false, action: 'link', href: best.href, confidence: 0.9, text: `On this page: ${best.label}${detail}.` }
        : { fallback: false, action: 'here', confidence: 0.9, text: `On this page: ${best.label}${detail}.` };
      return { decision, steps, confidence: 0.9, strategy: 'searched this page' };
    }
  }
  // 2. The runner-up intent: the second-best content answer, when it is a real
  // match itself rather than another keyword coincidence.
  const runnerUp = rankIntents(text, options)[1];
  if (runnerUp && runnerUp.score >= 2 && (runnerUp.phrase || runnerUp.score >= confidenceBar)) {
    const reply = runnerUp.intent.replies[0];
    if (reply) {
      const composed = composeReply(text, reply, {
        previousPrompt: followUpSubject(turns)?.prompt,
        confident: true,
        topics: (options.topics ?? []).map((topic) => topic.title),
        email: options.email,
      });
      return {
        decision: { fallback: false, action: 'answer', confidence: 0.8, text: composed },
        steps: [
          {
            title: 'Matched the runner-up',
            detail: `intent “${runnerUp.intent.id}” (score: ${runnerUp.score})`,
          },
        ],
        confidence: 0.8,
        strategy: `runner-up intent “${runnerUp.intent.id}”`,
      };
    }
  }
  return null;
}
/** The decision script itself: checks in a fixed order, first decisive one wins. */
function decide(
  text: string,
  turns: Turn[],
  options: ConverseOptions,
  record: TraceRecorder,
  confidenceBar: number = CONFIDENT_SCORE,
): Decision {
  if (!text) {
    record('Read the prompt', 'it was empty');
    return { fallback: false, text: 'Ask me anything about my work.', action: 'greet' };
  }

  const topics = (options.topics ?? []).map((topic) => topic.title);
  // The subject a continuation names: the last real subject, not a request
  // ("give me the link") that was itself only about one.
  const previousPrompt = followUpSubject(turns)?.prompt;
  const compose = (reply: string, confident = true) =>
    composeReply(text, reply, { previousPrompt, confident, topics, email: options.email });
  // How much to trust a content answer: a phrase hit or a score at the bar is
  // sure, a thin match is not, and a hedged one is lower still.
  const answerConfidence = (match: Answer['match'], confident: boolean): number => {
    if (!confident) return 0.5;
    if (!match) return 0.7;
    if (match.phrase) return 1;
    return match.score >= confidenceBar ? 1 : 0.6;
  };

  // A prompt that asks more than one thing ("who are you and how do I reach
  // you") is answered part by part when the parts say different things:
  // every part goes through the same grounded sources (the page, the clock,
  // the page script, the calculator, the site content), and a part that
  // matches nothing is left out instead of padding the reply with a
  // fallback. Each answer is kept whole, so nothing is invented to join them.
  const parts = questionParts(text);
  // The one part answer kept when the rest of the prompt matches nothing: the
  // whole-prompt path below may still find something better (a link, a recall),
  // but a fallback must not drop an answer a part already gave.
  let single: {
    id: string;
    text: string;
    tool?: PromptTool | PlayTool;
    href?: string;
  } | null = null;
  // Answer the one part that matched, with its tool and link. Used whenever the
  // whole-prompt reading is thinner than that part answer (a fallback, a
  // keyword coincidence, or a mere mention of the theme or a play).
  const answerSingle = (part: NonNullable<typeof single>): Decision => {
    record('Answered the one part that matched', part.id);
    return {
      fallback: false,
      action: part.tool ? 'tool' : part.href ? 'link' : 'answer',
      text: compose(part.text),
      ...(part.tool ? { tool: part.tool } : {}),
      ...(part.href ? { href: part.href } : {}),
    };
  };
  if (parts.length > 1) {
    const now = options.now ?? new Date();
    // A part that asks for a tool ("use dark mode and who are you") is
    // answered by that tool, not by a keyword coincidence; one tool per reply
    // can be applied, so a later request is told how instead.
    let tool: PromptTool | PlayTool | undefined;
    // The same is true of a link: the bar shows one, so the first link part
    // sets it and a later one is named in full instead.
    let href: string | undefined;
    const answered = parts
      .map((part) => {
        // The mode the reply is heading for: once a part switches the theme,
        // a later part's guidance reads that mode, not the one being left.
        const current = tool?.name === 'theme' ? tool.theme : options.theme;
        const theme = themeRequest(part);
        if (theme) {
          const next = resolveTheme(theme, options.theme);
          if (!tool) {
            tool = { name: 'theme', theme: next };
            record('Recognized a theme request', `${options.theme ?? 'unknown'} → ${next}`);
            return {
              id: 'theme',
              text: options.theme === next ? `It is already ${next} mode.` : `Switched to ${next} mode.`,
            };
          }
          return {
            id: 'theme-guidance',
            text: themeGuidance(part, current) ?? 'Use the toggle in the header to switch it.',
          };
        }
        const aboutTheme = themeGuidance(part, current);
        if (aboutTheme) return { id: 'theme-guidance', text: aboutTheme };
        const play = playRequest(part);
        if (play) {
          if (!tool) {
            if (!options.reducedMotion || play === 'reset') {
              tool = { name: 'play', effect: play };
            }
            record('Recognized a page play', play);
            return { id: 'play', text: playReply(play, options.reducedMotion) };
          }
          return {
            id: 'play-guidance',
            text: playGuidance(part) ?? 'Say it on its own to play it.',
          };
        }
        const aboutPlay = playGuidance(part);
        if (aboutPlay) return { id: 'play-guidance', text: aboutPlay };
        // Clearing mid-answer would delete the answer itself: only a whole
        // prompt that is a clear request clears.
        if (clearRequest(part)) return null;
        if (isHereQuestion(part) && options.page) {
          return { id: 'page', text: hereAnswer(options.page) };
        }
        if (isTimeQuestion(part)) {
          return { id: 'time', text: timeAnswer(now, { prompt: part }) };
        }
        if (options.script) {
          const entry = matchScript(part, options.script);
          if (entry) return { id: `script-${entry.id}`, text: recite(entry, now) };
        }
        const steps = isStepsRequest(part);
        const math = calcAnswer(steps ? stripStepsRequest(part) : part);
        if (math) return { id: 'calculator', text: steps ? explainText(math) : math.text };
        // A link request is a part like any other: "2+2 and give me that link"
        // answers both, and a link that is not there keeps the honest reply
        // instead of a keyword coincidence from the site content.
        if (isLinkRequest(part)) {
          const { link, bare } = resolveLink(
            part,
            turns,
            options.links ?? [],
            options.topics ?? [],
            options.page,
          );
          if (link) {
            const first = !href;
            if (first) href = link.url;
            record('Found a link', `${link.label} · ${link.url}`);
            return {
              id: `link:${link.url}`,
              text: first
                ? `Here it is: ${link.label}${link.note ? ` (${link.note})` : ''}.`
                : `${link.label} is at ${link.url}.`,
            };
          }
          // A named request is still a question (SPEC: a named link request
          // that finds no link may fall through to a clear content answer).
          const named = bare ? null : answer(part, options);
          const contentAnswer =
            named !== null &&
            !named.fallback &&
            ((named.match?.phrase ?? false) ||
              (named.match?.score ?? 0) >= CONFIDENT_SCORE);
          if (contentAnswer) return { id: named.match?.id ?? '', text: named.text };
          return {
            id: 'link-missing',
            text: `I do not have a link for that. Email me at ${options.email ?? EMAIL} and I will send it.`,
          };
        }
        const partAnswer = answer(part, options);
        return partAnswer.fallback
          ? null
          : { id: partAnswer.match?.id ?? '', text: partAnswer.text };
      })
      .filter((entry): entry is { id: string; text: string } => entry !== null);
    // Two parts can share a source and still say different things ("2+2 and
    // 3+3"): only an answer that repeats both the source and the words is
    // redundant.
    const distinct = answered.filter(
      (entry, index) =>
        answered.findIndex(
          (other) => other.id === entry.id && other.text === entry.text,
        ) === index,
    );
    if (distinct.length === 1) {
      single = {
        ...distinct[0],
        ...(tool ? { tool } : {}),
        ...(href ? { href } : {}),
      };
    }
    if (distinct.length > 1) {
      // The page authored this exact question ("Who are you, and what do you
      // do?" on the FAQ): its own line is the answer, not the sum of the
      // thinner per-part matches the split produced.
      if (options.script) {
        const exact = exactScriptLine(text, options.script);
        if (exact) {
          record('Read the page script', `${exact.origin} · ${exact.id}`);
          return { fallback: false, action: 'script', text: compose(recite(exact, now)) };
        }
      }
      record(
        'Answered each part',
        `${distinct.length} of ${parts.length}: ${distinct.map((entry) => entry.id).join(', ')}`,
      );
      // Each part is a complete answer; a calculator line has no closing
      // period, so finish every part before joining them into one reply. Two
      // parts can land on the same page and say the same thing, so the join
      // is a synthesis: a repeated sentence is said once, and what is left
      // reads as one answer instead of a list of fragments.
      const finished = distinct.map((entry) =>
        /[.?!]$/.test(entry.text.trim()) ? entry.text.trim() : `${entry.text.trim()}.`,
      );
      return {
        fallback: false,
        action: tool ? 'tool' : href ? 'link' : 'answer',
        text: compose(joinParts(finished)),
        ...(tool ? { tool } : {}),
        ...(href ? { href } : {}),
      };
    }
  }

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
      action: 'tool',
      text:
        options.theme === next
          ? `It is already ${next} mode.`
          : `Switched to ${next} mode.`,
      tool: { name: 'theme', theme: next },
    };
  }
  const guidance = themeGuidance(text, options.theme);
  if (guidance) {
    // A mention does not replace a part that already asked for the theme:
    // "dark mode and clear" switches, it does not explain the toggle.
    if (single) return answerSingle(single);
    record('The theme was mentioned, not requested', 'answered with guidance');
    return { fallback: false, action: 'answer', text: guidance };
  }

  // Page play: the small nostalgic pranks ("tilt", "barrel roll") change the
  // page like the theme does, and "reset" puts it back. Anything merely about
  // them ("what is a barrel roll?") gets a hint instead of an action.
  const play = playRequest(text);
  if (play) {
    record('Recognized a page play', play);
    const tool =
      !options.reducedMotion || play === 'reset'
        ? ({ name: 'play', effect: play } as const)
        : undefined;
    return {
      fallback: false,
      action: tool ? 'tool' : 'answer',
      text: playReply(play, options.reducedMotion),
      ...(tool ? { tool } : {}),
    };
  }
  const playHint = playGuidance(text);
  if (playHint) {
    if (single) return answerSingle(single);
    record('The page play was mentioned, not requested', 'answered with guidance');
    return { fallback: false, action: 'answer', text: playHint };
  }

  // Clearing the transcript is a real tool request: it empties the
  // conversation instead of answering about a word in it.
  if (clearRequest(text)) {
    record('Recognized a clear request', 'the transcript will be emptied');
    return { fallback: false, action: 'tool', text: CLEAR_REPLY, tool: { name: 'clear' } };
  }

  // A bare yes/no reply has no subject of its own: it is not a keyword ("no"
  // is not a privacy question) and not an unknown prompt either. It gets one
  // short honest line instead.
  const ack = acknowledgement(text);
  if (ack) {
    record('Read a yes/no reply', ack);
    return { fallback: false, action: 'smalltalk', text: acknowledgementReply(ack) };
  }

  // Questions about the bar itself ("are you a person?") get an honest
  // answer before any keyword matching.
  const talk = smallTalk(text);
  if (talk) {
    record('Answered about the bar itself');
    return { fallback: false, action: 'smalltalk', text: talk };
  }

  // "What is this page about?" and "what time is it?" are about where the
  // reader is, not about the site's content: answer from the page the bar
  // was rendered on and from the device clock.
  if (isHereQuestion(text) && options.page) {
    record('Read the current page', `${options.page.path} · ${options.page.title}`);
    const summary: Decision = {
      fallback: false,
      action: 'here',
      text: hereAnswer(options.page),
    };
    // A page question can also name something the page links to ("which page
    // is the agent view on?"): that link is a grounded alternative. The
    // policy ranks it against the summary; the summary stays the default.
    const alternatives: Decision[] = [];
    for (const item of findOnPage(text, options.page)) {
      if (!item.href) continue;
      const detail = item.text && item.text !== item.label ? ` — ${item.text}` : '';
      alternatives.push({
        fallback: false,
        action: 'link',
        href: item.href,
        text: `On this page: ${item.label}${detail}.`,
      });
      break;
    }
    return alternatives.length > 0 ? { ...summary, alternatives } : summary;
  }
  if (isTimeQuestion(text)) {
    const now = options.now ?? new Date();
    record('Read the device clock', now.toISOString());
    return { fallback: false, action: 'time', text: timeAnswer(now, { prompt: text }) };
  }

  // The page's own script: facts stated on the page ("how old is Pau Kim"
  // from the Personal record) are recited before generic content matching,
  // so the answer is the page's answer, not a keyword coincidence.
  if (options.script) {
    const entry = matchScript(text, options.script);
    if (entry) {
      record('Read the page script', `${entry.origin} · ${entry.id}`);
      const now = options.now ?? new Date();
      const recited: Decision = { fallback: false, action: 'script', text: recite(entry, now) };
      // The same question can also be answered from the site content or the
      // page summary. Both are grounded, so the policy ranks them; the
      // recited fact stays first (the cascade's default) and a learned
      // preference can only move the pick to another answer this prompt
      // admits.
      const alternatives: Decision[] = [];
      const content = answer(text, options);
      if (
        !content.fallback &&
        ((content.match?.phrase ?? false) || (content.match?.score ?? 0) >= confidenceBar)
      ) {
        alternatives.push({ fallback: false, action: 'answer', text: compose(content.text) });
      }
      if (options.page && isHereQuestion(text)) {
        alternatives.push({ fallback: false, action: 'here', text: hereAnswer(options.page) });
      }
      return alternatives.length > 0 ? { ...recited, alternatives } : recited;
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
    if (!wantsSteps) return { fallback: false, action: 'calc', text: calc.text };
    record('Explained the steps', `${calc.steps.length + 1} lines`);
    return { fallback: false, action: 'calc', text: explainText(calc) };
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
      return { fallback: false, action: 'calc', text: explainText(again) };
    }
  }

  // "Say that again" / "what did you mean" is about the last exchange.
  if (isRepeat(text)) {
    const repeated = repeatAnswer(turns);
    if (repeated) {
      record('Repeated the last exchange');
      return { fallback: false, action: 'repeat', text: repeated };
    }
    // Nothing to repeat yet: do not answer a word in the request as content.
    // A recall phrasing ("what did you say") still gets the recall answer.
    if (!isRecall(text)) {
      record('Looked for the last exchange', 'there is nothing to repeat yet');
      return {
        fallback: false,
        action: 'repeat',
        text: 'There is nothing to repeat yet: ask me something first.',
      };
    }
  }

  // "What was the second question?" picks one turn; a plain "what have I
  // asked" recaps them all.
  if (isRecall(text) || isOrdinalRecall(text)) {
    const picked = pickTurn(turns, text);
    if (picked) {
      record('Recalled a turn', `“${picked.prompt.slice(0, 48)}”`);
      return {
        fallback: false,
        action: 'recall',
        text: `You asked: “${picked.prompt}”\n\nI answered: ${picked.reply || '(no answer yet)'}`,
      };
    }
    if (isOrdinalRecall(text) && !isRecall(text)) {
      record('Recalled a turn', 'no earlier question matched');
      return {
        fallback: false,
        action: 'recall',
        text:
          turns.length === 0
            ? 'You have not asked me anything yet, so there is no earlier question to pick.'
            : `I only have ${counted(turns.length, 'earlier question')} to pick from.`,
      };
    }
    if (isRecall(text)) {
      record('Recalled the conversation', `${turns.length} turns`);
      return { fallback: false, action: 'recall', text: recallAnswer(turns) };
    }
  }

  // "Give me that link" pulls a real link: named in the prompt, or from the
  // topic of the previous turn. When the previous turn was not about a
  // topic ("what time is it?"), the most recent topic still wins over
  // forgetting it.
  if (isLinkRequest(text)) {
    const { link, bare } = resolveLink(
      text,
      turns,
      options.links ?? [],
      options.topics ?? [],
      options.page,
    );
    if (link) {
      record('Found a link', `${link.label} · ${link.url}`);
      return {
        fallback: false,
        action: 'link',
        href: link.url,
        text: `Here it is: ${link.label}${link.note ? ` (${link.note})` : ''}.`,
      };
    }
    record('Looked for a link', 'none matched');
    // A named request is still a question: when the site content answers it
    // clearly ("where is my data stored"), fall through to that answer. A
    // bare request, or a weak match, keeps the honest missing-link reply.
    const named = bare ? null : answer(text, options);
    const answered =
      named !== null &&
      !named.fallback &&
      ((named.match?.phrase ?? false) || (named.match?.score ?? 0) >= confidenceBar);
    if (!answered) {
      if (!(options.page && mentionsPage(text))) {
        return {
          fallback: true,
          action: 'fallback',
          text: `I do not have a link for that. Email me at ${options.email ?? EMAIL} and I will send it.`,
        };
      }
      record('Looked for a link', 'none matched; trying page search');
    }
  }

  // A page-scoped question ("is there a YouTube link on this page?"): search
  // the page index so the assistant knows what is on the current page.
  if (options.page && mentionsPage(text) && !isHereQuestion(text)) {
    const found = findOnPage(text, options.page);
    if (found.length > 0) {
      const best = found[0];
      const detail = best.text && best.text !== best.label ? ` — ${best.text}` : '';
      record('Searched this page', `${found.length} match(es): ${found.map((item) => item.label).join(', ')}`);
      if (best.href) {
        return {
          fallback: false,
          action: 'link',
          href: best.href,
          text: `On this page: ${best.label}${detail}.`,
        };
      }
      return { fallback: false, action: 'here', text: `On this page: ${best.label}${detail}.` };
    }
    const links = (options.page.items ?? []).filter((item) => item.href);
    if (links.length > 0) {
      record('Listed this page', `${links.length} links`);
      const list = links.slice(0, 8).map((item) => item.label).join(', ');
      return { fallback: false, action: 'here', text: `On this page (${options.page.title}): ${list}.` };
    }
  }

  // "Why?" / "Tell me more" borrows the previous question, but a prompt that
  // is itself a complete site question ("what do you do?") must be answered
  // on its own: its words are all question filler, so it can look like a bare
  // follow-up until the site content is checked.
  const direct = isFollowUp(text) ? answer(text, options) : null;
  const wholeQuestion =
    direct !== null &&
    !direct.fallback &&
    ((direct.match?.phrase ?? false) || (direct.match?.score ?? 0) >= confidenceBar);
  const expanded = wholeQuestion ? null : expandFollowUp(text, turns);
  if (expanded) {
    const contextual = answer(expanded, options);
    if (!contextual.fallback) {
      record('Expanded the follow-up', `onto “${expanded.slice(0, 48)}”`);
      // "Tell me more" should add a fact, not repeat the fact just shown.
      let fact = contextual.text;
      const previous = lastTurn(turns);
      const id = contextual.match?.id;
      if (previous && id) {
        const said = ` ${normalize(previous.reply)} `;
        if (said.includes(` ${normalize(fact)} `)) {
          const intent = [...intents, ...(options.intents ?? [])].find(
            (entry) => entry.id === id,
          );
          const alternate = intent?.replies.find(
            (reply) => !said.includes(` ${normalize(reply)} `),
          );
          if (alternate) {
            fact = alternate;
          } else {
            return {
              ...contextual,
              action: 'follow-up',
              text: `That is all the site says about that. Ask about another topic, or email ${options.email ?? EMAIL} if you want more.`,
            };
          }
        }
      }
      return { ...contextual, action: 'follow-up', text: compose(fact) };
    }
  }

  // A prompt that names a project gets that project's page link appended,
  // so "tell me about goal-loop" ends with where to read more.
  const matched = answer(text, options);
  // The contact answer covers every channel; when the reader named one, lead
  // with that channel instead of the full paragraph.
  const channel = matched.match?.id === 'contact' ? channelReply(text, options) : null;
  const result = channel ? { ...matched, text: channel } : matched;
  if (result.fallback) {
    record('Matched the site content', 'no match');
    // A part already answered something the whole prompt could not: keep it
    // rather than falling through to the generic fallback.
    if (single) return answerSingle(single);
    // Page index keyword shortcut: find a named thing on the current page.
    if (options.page) {
      const found = findOnPage(text, options.page);
      if (found.length > 0) {
        const best = found[0];
        const detail = best.text && best.text !== best.label ? ` — ${best.text}` : '';
        record('Found on this page', best.label);
        if (best.href) {
          return { fallback: false, action: 'link', href: best.href, text: `On this page: ${best.label}${detail}.` };
        }
        return { fallback: false, action: 'here', text: `On this page: ${best.label}${detail}.` };
      }
    }
    // Nothing grounded matched: a prompt about the bar itself still gets an
    // honest conversational line instead of a list of topics.
    const persona = personaLines(text);
    if (persona) {
      record('Answered about the bar itself', 'no site subject matched');
      return { fallback: false, action: 'smalltalk', text: persona };
    }
    const last = lastTurn(turns);
    const repeated = Boolean(
      last && last.fallback && normalize(last.prompt) === normalize(text),
    );
    // As the transcript grows, steer the fallback toward topics not yet covered.
    const seenWords = new Set(turns.flatMap((turn) => contentWords(turn.prompt)));
    const fresh = topics.filter((topic) => !contentWords(topic).some((word) => seenWords.has(word)));
    const orderedTopics = fresh.length > 0 ? [...fresh, ...topics.filter((topic) => !fresh.includes(topic))] : topics;
    return {
      fallback: true,
      action: 'fallback',
      confidence: 0,
      text: fallbackReply({ prompt: text, topics: orderedTopics, email: options.email, repeated }),
    };
  }
  record(
    'Matched the site content',
    `intent “${result.match?.id ?? 'unknown'}” (score: ${result.match?.score ?? 0}${result.match?.phrase ? ', exact phrase match' : ''})`,
  );

  // A thin match is a keyword coincidence, not an answer: when one part
  // already answered something concrete, its answer (and its tool) stands.
  // "2+2 and clear" keeps the math instead of turning into a privacy answer
  // on the word "clear".
  if (single && !result.match?.phrase && (result.match?.score ?? 0) < confidenceBar) {
    return answerSingle(single);
  }

  // The same prompt twice should not read back word for word: when the
  // intent has another reply to give, give it.
  const previousTurn = lastTurn(turns);
  if (previousTurn && normalize(previousTurn.prompt) === normalize(text)) {
    // The stored reply is composed (frame, support), so re-derive the fact
    // it started from: the matcher is deterministic on the same prompt.
    const previousFact = answer(previousTurn.prompt, options).text;
    const alternate = alternateReply(
      result.match?.id ?? '',
      previousFact,
      previousTurn.reply,
      options,
    );
    if (alternate) {
      record('Repeated the same prompt', 'answered a different way');
      const repeatedTopic = projectMatch(text, options.topics ?? []);
      const repeatedPage = repeatedTopic
        ? (options.links ?? []).find((link) => link.url === `/work/${repeatedTopic.slug}/`)
        : undefined;
      return {
        ...result,
        action: result.match?.id === 'hello' || result.match?.id === 'thanks' || result.match?.id === 'goodbye' ? 'greet' : 'answer',
        confidence: 1,
        text: `More on that: ${alternate}`,
        ...(repeatedPage ? { href: repeatedPage.url, attach: repeatedPage.url } : {}),
      };
    }
  }

  // Greetings and thanks are complete answers on their own; only a topical
  // match can be too thin to trust. A thin score is still answered directly
  // when nothing else competes: one clear keyword is a specific question.
  const conversational =
    result.match?.id === 'hello' || result.match?.id === 'thanks' || result.match?.id === 'goodbye';
  const runnerUp = rankIntents(text, options)[1];
  const score = result.match?.score ?? 0;
  const confident =
    conversational ||
    (result.match?.phrase ?? false) ||
    score >= confidenceBar ||
    (score >= 2 && (runnerUp?.score ?? 0) < score && confidenceBar <= CONFIDENT_SCORE);
  if (!confident) record('Hedged the reply', 'the match was thin');

  // A confident answer is assembled in layers (a frame from the transcript,
  // the fact, one supporting sentence) and checked against its palette. A
  // thin match keeps the plain fact and the hedge: decoration would overclaim.
  const assembled = confident
    ? assembleReply({
        prompt: text,
        reply: result.text,
        // A narrowed contact answer is the whole fact: supporting it with the
        // rest of the paragraph would put another channel back in.
        replies: channel
          ? [result.text]
          : [...intents, ...(options.intents ?? [])].find((entry) => entry.id === result.match?.id)
              ?.replies ?? [result.text],
        turns,
        topics,
        email: options.email,
      })
    : null;
  if (assembled && assembled.moves.length > 1) {
    record('Assembled the reply', assembled.moves.join(' → '));
  }
  // A picked decoration the palette refused is a decision too: the reply went
  // out as the plain fact, and the Trace says so instead of implying a frame.
  if (assembled?.rejected) {
    record('Kept the plain fact', 'the picked wording left the palette');
  }
  const body = assembled?.text ?? result.text;

  const finalConfidence = conversational ? 1 : answerConfidence(result.match, confident);
  const topic = projectMatch(text, options.topics ?? []);
  if (topic) {
    const page = (options.links ?? []).find((link) => link.url === `/work/${topic.slug}/`);
    if (page) {
      return { ...result, action: result.match?.id === 'hello' || result.match?.id === 'thanks' || result.match?.id === 'goodbye' ? 'greet' : 'answer', confidence: finalConfidence, text: compose(body, confident), href: page.url, attach: page.url };
    }
  }
  return { ...result, action: result.match?.id === 'hello' || result.match?.id === 'thanks' || result.match?.id === 'goodbye' ? 'greet' : 'answer', confidence: finalConfidence, text: compose(body, confident) };
}

/**
 * The link a request asks for, and whether it named nothing of its own.
 *
 * A bare request ("give me that link") borrows the earlier topic: the last
 * turn's, then the most recent one when the transcript has more. A prompt
 * with its own subject ("where is my data stored") keeps its own words, so
 * an unrelated previous turn cannot hijack the name. `bare` is returned too:
 * a named request that finds no link may still be a question the site
 * content answers, while a bare one keeps the honest missing-link reply.
 */
function pageLinks(page?: PageContext): PromptLink[] {
  return (page?.items ?? [])
    .filter((item) => item.href)
    .map((item) => ({
      names: [item.label.toLowerCase(), ...(item.keywords ?? []).map((k) => k.toLowerCase())],
      label: item.label,
      url: item.href as string,
      note: item.text || undefined,
    }));
}

function resolveLink(
  text: string,
  turns: Turn[],
  links: PromptLink[],
  topics: { slug: string; title: string; words: string[] }[],
  page?: PageContext,
): { link: PromptLink | null; bare: boolean } {
  const pageExtra = pageLinks(page);
  const all = pageExtra.length > 0 ? [...links, ...pageExtra] : links;
  const lastPrompt = lastTurn(turns)?.prompt ?? '';
  const bare = contentWords(text).every((word) =>
    ['link', 'links', 'url', 'href', 'read', 'learn', 'info', 'information', 'details'].includes(word),
  );
  let link = bare ? findLink(text, all, lastPrompt) : findLink(text, all);
  if (!link && bare) {
    // A bare "that link" may follow an answer whose prompt named the project
    // by its topic words ("how do you choose models?"), not by the page's
    // own name. The project topic maps back to its page.
    link = topicLink(lastPrompt, all, topics);
    if (!link && turns.length > 1) {
      const earlier = recentTopicPrompt(turns.slice(0, -1), topics);
      if (earlier) link = topicLink(earlier, all, topics);
    }
  }
  return { link, bare };
}
/** The project page a prompt's topic names, when it names one. */
function topicLink(
  prompt: string,
  links: PromptLink[],
  topics: { slug: string; title: string; words: string[] }[],
): PromptLink | null {
  const topic = projectMatch(prompt, topics);
  return topic ? links.find((link) => link.url === `/work/${topic.slug}/`) ?? null : null;
}

/**
 * The contact answer narrowed to the channel the reader named: "email
 * please" gets the address, "what is your github" the code profile, instead
 * of the full three-channel paragraph. Null when no channel (or both) is
 * named, so the complete answer stays.
 */
function channelReply(prompt: string, options: ConverseOptions): string | null {
  const text = normalize(prompt);
  const wantsEmail = /\b(?:e-?mail)\b/.test(text);
  const wantsGithub = /\bgithub\b/.test(text);
  if (wantsEmail === wantsGithub) return null;
  if (wantsEmail) {
    return `Email: ${options.email ?? EMAIL}. I read everything and reply personally.`;
  }
  const github = options.links?.find((link) => normalize(link.label) === 'github')?.url;
  return `GitHub: ${github ?? GITHUB}.`;
}

/**
 * Another reply from the same intent, when the prompt was just asked: the
 * reply set is the only source, so the variation stays as grounded as the
 * first answer. `previous` is the fact the earlier answer started from and
 * `said` the whole earlier answer: a variation already said as support is
 * not new.
 */
function alternateReply(
  id: string,
  previous: string,
  said: string,
  knowledge: Knowledge,
): string | null {
  const intent = [...intents, ...(knowledge.intents ?? [])].find((entry) => entry.id === id);
  if (!intent || intent.replies.length < 2) return null;
  const index = intent.replies.indexOf(previous);
  if (index === -1) return null;
  const spoken = normalize(said);
  for (let step = 1; step < intent.replies.length; step += 1) {
    const candidate = intent.replies[(index + step) % intent.replies.length];
    if (!` ${spoken} `.includes(` ${normalize(candidate)} `)) return candidate;
  }
  return null;
}
