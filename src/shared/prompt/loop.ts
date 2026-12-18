/**
 * The agent–environment loop for the Prompt bar, formalized as a Markov
 * Decision Process (MDP).
 *
 * The conversation is the environment. Each prompt is an observation; each
 * reply is an action; the next prompt carries the reward signal. Nothing is
 * stored outside the transcript: the whole loop is replayed from the turns,
 * so the policy develops as the conversation grows. A longer transcript means
 * more transitions, which means a policy shaped by more experience.
 *
 * This is the core the assistant decides with. The grounded resolvers
 * (responder, links, calc, page script, tools) are the action outcomes; this
 * module owns state, reward, policy, and the choice among actions.
 */

import { contentWords } from './shape.ts';
import { isFollowUp, isRecall, isRepeat, isLinkRequest, normalize } from './memory.ts';
import { fallbackTopic, type TopicResolver } from './topic.ts';
import type { Turn } from './session.ts';

/** The actions the assistant can take. One is chosen per prompt. */
export type ActionKind =
  | 'greet'
  | 'smalltalk'
  | 'recall'
  | 'repeat'
  | 'link'
  | 'tool'
  | 'here'
  | 'time'
  | 'script'
  | 'calc'
  | 'answer'
  | 'follow-up'
  | 'fallback';

/** What the agent observes about the situation now. */
export interface State {
  /** Turn index (t). */
  t: number;
  /** The prompt being answered. */
  prompt: string;
  /** The prompt's subject phrase, or the raw prompt when none. */
  topic: string;
  /** How many turns came before this one. */
  turnCount: number;
  /** Distinct topics seen in the transcript so far. */
  topicsSeen: string[];
  /** The action taken on the previous turn, if any. */
  lastAction?: ActionKind;
  /** The topic of the previous turn, if any. */
  lastTopic?: string;
  /** Whether the previous reply was a fallback. */
  lastFallback: boolean;
  /** Average reward observed so far (the return signal so far). */
  averageReward: number;
  /** How many reward signals have been observed. */
  rewardCount: number;
}

/** A scalar feedback signal from the environment (better/worse). */
export interface RewardSignal {
  /** -1, 0, or +1. */
  value: -1 | 0 | 1;
  /** Why this value was inferred. */
  reason: string;
}

/** One experienced transition: (s_t, a_t, r_{t+1}). */
export interface Transition {
  state: State;
  action: ActionKind;
  reward: RewardSignal;
}

/** The policy: learned action values plus the experience they came from. */
export interface Policy {
  /** Mean observed reward per action kind (from transcript experience). */
  values: Partial<Record<ActionKind, number>>;
  /** How many times each action kind was taken. */
  counts: Partial<Record<ActionKind, number>>;
  /** Total transitions observed. */
  experience: number;
  /** The transitions themselves, in order. */
  transitions: Transition[];
}

export interface PolicyChoice {
  action: ActionKind;
  /** Why this action was chosen. */
  reason: string;
  /** The policy value for the chosen action, if any experience exists. */
  value?: number;
}

/** Prior preference per action: the grounded cascade order, as a baseline. */
const PRIOR: Record<ActionKind, number> = {
  greet: 0.9,
  smalltalk: 0.9,
  recall: 0.8,
  repeat: 0.8,
  link: 0.8,
  tool: 0.8,
  here: 0.7,
  time: 0.7,
  script: 0.7,
  calc: 0.7,
  'follow-up': 0.6,
  answer: 0.6,
  fallback: 0.1,
};

/** A positive cue in the user's reply: the answer landed. */
const POSITIVE =
  /\b(?:thanks|thank you|thx|cheers|great|perfect|nice|awesome|cool|ok|okay|got it|makes sense|helpful|yes|yep|exactly)\b/;

/** A negative cue: the answer missed. */
const NEGATIVE =
  /\b(?:no|nope|wrong|not that|not what i|didn t|dont|do not|never ?mind|stop|useless|bad)\b/;

function wordsOf(text: string): string[] {
  return normalize(text).split(' ').filter(Boolean);
}

function topicWords(text: string): Set<string> {
  return new Set(contentWords(text));
}

function sharesTopic(a: string, b: string): boolean {
  const aa = topicWords(a);
  const bb = topicWords(b);
  if (aa.size === 0 || bb.size === 0) return false;
  let overlap = 0;
  for (const word of aa) {
    if (bb.has(word)) overlap += 1;
  }
  return overlap > 0;
}

/** Infer which action a past turn most likely took, from its traceable shape. */
export function inferAction(turn: Turn, index: number, turns: Turn[]): ActionKind {
  const prompt = turn.prompt;
  const reply = turn.reply;
  // A turn that recorded the action it took is the best evidence there is;
  // shape guessing is only for transcripts written before actions were
  // stored (and for imported ones).
  if (turn.action && turn.action in PRIOR) return turn.action as ActionKind;
  if (isRecall(prompt) && /\b(asked|things|first thing)\b/i.test(reply)) return 'recall';
  if (isRepeat(prompt) && /^You asked:/i.test(reply)) return 'repeat';
  if (/^Here it is:/i.test(reply) || /^I do not have a link/i.test(reply)) return 'link';
  if (/^Switched to |^It is already |^The page is already |^This page is in (?:light|dark) mode/i.test(reply)) return 'tool';
  if (/^Tilted the page|^Barrel rolled|^Straightened the page|^The page is already level|prefers reduced motion/i.test(reply)) return 'tool';
  if (/^It is \d{1,2}:\d{2}/i.test(reply)) return 'time';
  if (/^You are on /i.test(reply)) return 'here';
  if (/\n\n/.test(reply) && /=/.test(reply)) return 'calc';
  if (/^Hello\.|^I am not a person|^No feelings|^I answer from what this site says|^Pau Kim made this site/i.test(reply) && index === 0) return 'greet';
  if (/^I am not a person|^No feelings|^I answer from what this site says|^I have no mood/i.test(reply)) return 'smalltalk';
  // A follow-up: the prompt was bare and continued the previous topic.
  const prev = turns[index - 1];
  if (prev && isFollowUp(prompt) && sharesTopic(prev.prompt, prompt) === false) return 'follow-up';
  // A script recitation tends to be a direct fact sentence; hard to distinguish
  // from answer, but both are grounded content actions. Treat as answer.
  if (turn.fallback) return 'fallback';
  return 'answer';
}

/**
 * The reward for `previous` action, inferred from how the user reacted in
 * `current` prompt. This is the environment's feedback signal.
 */
export function inferReward(previous: Turn, currentPrompt: string): RewardSignal {
  const current = normalize(currentPrompt);
  if (!current) return { value: 0, reason: 'empty follow-up' };

  if (NEGATIVE.test(current)) {
    return { value: -1, reason: 'user signaled the answer missed' };
  }

  if (isRepeat(currentPrompt)) {
    return { value: -1, reason: 'user asked to repeat (answer did not land)' };
  }

  if (POSITIVE.test(current)) {
    return { value: 1, reason: 'user signaled satisfaction' };
  }

  // Asking for a link or a page right after an answer follows that answer up:
  // the reader wants to go deeper, not that the topic was abandoned.
  if (isLinkRequest(currentPrompt) && !previous.fallback) {
    return { value: 1, reason: 'user followed up for a link (engaged)' };
  }

  // A follow-up on the same topic means the answer was useful enough to continue.
  if (isFollowUp(currentPrompt)) {
    return { value: 1, reason: 'user continued on the same topic (engaged)' };
  }

  if (sharesTopic(previous.prompt, currentPrompt)) {
    if (previous.fallback) {
      return { value: -1, reason: 'user rephrased after a fallback (answer missed)' };
    }
    // A different question that reuses a word is a new ask, not a verdict on
    // the last answer. Only an explicit follow-up ("tell me more") or
    // satisfaction ("thanks") proves the answer landed.
    return { value: 0, reason: 'user stayed on topic but asked something new' };
  }

  // New topic after a good answer is neutral-positive: the answer was enough.
  if (!previous.fallback) {
    return { value: 0, reason: 'user moved to a new topic' };
  }

  // New topic after fallback: the miss was abandoned.
  return { value: -1, reason: 'user abandoned topic after a fallback' };
}

/** Observe the current situation from the prompt and the transcript. */
export function observe(
  prompt: string,
  turns: Turn[],
  policy: Policy,
  resolveTopic: TopicResolver = fallbackTopic,
  continues?: string | null,
): State {
  const last = turns[turns.length - 1];
  // One normalization per distinct prompt: a transcript that repeats a
  // question must not pay for it again, and a long paste is analyzed once.
  const topics = new Map<string, string>();
  const topicCached = (text: string): string => {
    const hit = topics.get(text);
    if (hit !== undefined) return hit;
    const topic = resolveTopic(text);
    topics.set(text, topic);
    return topic;
  };
  const topicsSeen: string[] = [];
  const seen = new Set<string>();
  const addTopic = (text: string): void => {
    const topic = topicCached(text);
    if (topic && !seen.has(topic)) {
      seen.add(topic);
      topicsSeen.push(topic);
    }
  };
  for (const turn of turns) addTopic(turn.prompt);
  // A bare follow-up continues the subject it borrows: its topic is that
  // subject, not a fresh keyword match on the filler words it is made of.
  const currentTopic = continues ? topicCached(continues) : topicCached(prompt);
  if (currentTopic && !seen.has(currentTopic)) topicsSeen.push(currentTopic);

  const totalReward = policy.transitions.reduce((sum, t) => sum + t.reward.value, 0);
  const rewardCount = policy.transitions.length;

  return {
    t: turns.length,
    prompt,
    topic: currentTopic,
    turnCount: turns.length,
    topicsSeen,
    lastAction: last ? inferAction(last, turns.length - 1, turns) : undefined,
    lastTopic: last ? topicCached(last.prompt) : undefined,
    lastFallback: last?.fallback ?? false,
    averageReward: rewardCount > 0 ? totalReward / rewardCount : 0,
    rewardCount,
  };
}

/**
 * Build the policy from transcript experience. Replays the turns as an
 * MDP: for each adjacent pair, infer the action and the reward, then
 * accumulate value estimates. The longer the transcript, the richer the
 * policy.
 */
export function evaluatePolicy(
  turns: Turn[],
  resolveTopic: TopicResolver = fallbackTopic,
): Policy {
  const transitions: Transition[] = [];
  const totals: Partial<Record<ActionKind, { sum: number; count: number }>> = {};

  // Each turn is analyzed once: its topic and action do not depend on the
  // prefix. Replaying the prefix per turn (and re-normalizing every prompt in
  // it) made a long transcript quadratic; this is one pass.
  const topics = turns.map((turn) => resolveTopic(turn.prompt));
  const actions = turns.map((turn, index) => inferAction(turn, index, turns));
  const topicsSeen: string[] = [];
  const seen = new Set<string>();
  let rewardSum = 0;

  for (let i = 0; i < turns.length; i += 1) {
    const turn = turns[i];
    const next = turns[i + 1];
    const topic = topics[i];
    // Reward is observed from the next prompt (the environment's response).
    // For the last turn there is no next prompt yet; it will be scored when
    // the next prompt arrives (see observe + current reward below).
    if (!next) continue;

    const reward = inferReward(turn, next.prompt);
    // State at time i: the transcript up to i, which is exactly the turns
    // walked so far plus this turn's topic.
    const stateTopics =
      topic && !seen.has(topic) ? [...topicsSeen, topic] : topicsSeen.slice();
    const state: State = {
      t: i,
      prompt: turn.prompt,
      topic,
      turnCount: i,
      topicsSeen: stateTopics,
      lastAction: i > 0 ? actions[i - 1] : undefined,
      lastTopic: i > 0 ? topics[i - 1] : undefined,
      lastFallback: i > 0 ? turns[i - 1].fallback : false,
      averageReward: i > 0 ? rewardSum / i : 0,
      rewardCount: i,
    };
    transitions.push({ state, action: actions[i], reward });

    if (topic && !seen.has(topic)) {
      seen.add(topic);
      topicsSeen.push(topic);
    }
    const entry = totals[actions[i]] ?? { sum: 0, count: 0 };
    entry.sum += reward.value;
    entry.count += 1;
    totals[actions[i]] = entry;
    rewardSum += reward.value;
  }

  return policyFromTotals(totals, transitions);
}

function policyFromTotals(
  totals: Partial<Record<ActionKind, { sum: number; count: number }>>,
  transitions: Transition[],
): Policy {
  const values: Partial<Record<ActionKind, number>> = {};
  const counts: Partial<Record<ActionKind, number>> = {};
  for (const [action, entry] of Object.entries(totals) as [ActionKind, { sum: number; count: number }][]) {
    counts[action] = entry.count;
    values[action] = entry.sum / entry.count;
  }
  return { values, counts, experience: transitions.length, transitions };
}

/**
 * Score a candidate action given the policy and current state.
 * Combines the prior (grounded cascade baseline) with learned value from
 * experience. When there is no experience, the prior decides. As experience
 * grows, the learned value carries more weight.
 */
export function scoreAction(action: ActionKind, _state: State, policy: Policy): number {
  return blendedValue(action, policy).score;
}

/** The prior, learned value, evidence, and blended policy value for one action. */
function blendedValue(
  action: ActionKind,
  policy: Policy,
): { prior: number; learned: number; count: number; weight: number; score: number } {
  const prior = PRIOR[action] ?? 0;
  const learned = policy.values[action] ?? 0;
  const count = policy.counts[action] ?? 0;
  if (count === 0) return { prior, learned, count, weight: 0, score: prior };
  // Confidence in the learned value grows with evidence, capped.
  const weight = Math.min(0.8, count / (count + 2));
  return {
    prior,
    learned,
    count,
    weight,
    score: prior * (1 - weight) + learned * weight,
  };
}

/**
 * Choose among viable actions using the policy. The viable set is decided by
 * the grounded resolvers (what can actually answer this prompt); the policy
 * ranks them by experience. This keeps answers grounded while letting the
 * policy improve selection as the transcript grows.
 */
export function chooseAction(
  viable: ActionKind[],
  state: State,
  policy: Policy,
): PolicyChoice {
  if (viable.length === 0) {
    return { action: 'fallback', reason: 'no viable action' };
  }
  let best = viable[0];
  let bestScore = -Infinity;
  for (const action of viable) {
    const score = blendedValue(action, policy).score;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  const detail = blendedValue(best, policy);
  const runs = detail.count === 1 ? 'run' : 'runs';
  const reason =
    detail.count > 0
      ? `value ${bestScore.toFixed(2)} (${detail.count} observed ${runs}, learned ${detail.learned.toFixed(2)}, prior ${detail.prior.toFixed(2)}, weight ${detail.weight.toFixed(2)})`
      : `prior value ${bestScore.toFixed(2)} (0 observed ${runs})`;
  return { action: best, reason, value: bestScore };
}

/** A compact one-line summary of state, for the trace. */
export function stateLine(state: State): string {
  const parts = [`step t=${state.t}`, `turns=${state.turnCount}`];
  if (state.topic) parts.push(`topic="${state.topic}"`);
  if (state.lastAction) parts.push(`previous action=${state.lastAction}`);
  if (state.rewardCount > 0) parts.push(`avgReward=${state.averageReward.toFixed(2)}`);
  parts.push(`unique topics=${state.topicsSeen.length}`);
  return parts.join(', ');
}

/** A compact summary of the policy, for the trace. */
export function policyLine(policy: Policy): string {
  if (policy.experience === 0) return 'no experience yet; using default priors';
  const entries = (Object.entries(policy.values) as [ActionKind, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([action]) => {
      const detail = blendedValue(action, policy);
      return `${action}:${detail.score.toFixed(2)} (prior ${detail.prior.toFixed(2)}, learned ${detail.learned.toFixed(2)}, weight ${detail.weight.toFixed(2)})`;
    });
  // The candidate actions the next pick can compare: an unobserved action is
  // still scored by its prior, so showing it makes the eventual choice legible.
  const unobserved = (['answer', 'fallback'] as ActionKind[])
    .filter((action) => (policy.counts[action] ?? 0) === 0)
    .map((action) => `${action}:${(PRIOR[action] ?? 0).toFixed(2)}`);
  const unseen = unobserved.length > 0 ? `; unobserved priors {${unobserved.join(', ')}}` : '';
  const transitions = policy.experience === 1 ? 'transition' : 'transitions';
  return `${policy.experience} ${transitions}, values {${entries.join(', ')}}${unseen}`;
}

/** The reward observed for the last turn given the current prompt, if any. */
export function rewardForLastTurn(turns: Turn[], prompt: string): RewardSignal | null {
  const last = turns[turns.length - 1];
  if (!last) return null;
  return inferReward(last, prompt);
}
