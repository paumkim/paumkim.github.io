import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { evaluatePolicy, inferReward, observe, chooseAction } from '../src/shared/prompt/loop.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

function turns(...pairs: [string, string, boolean?][]): Turn[] {
  return pairs.map(([prompt, reply, fallback], index) => ({
    index,
    prompt,
    reply,
    fallback: Boolean(fallback),
  }));
}

test('observes state from the transcript (s_t)', () => {
  const policy = evaluatePolicy([]);
  const state = observe('tell me more', turns(['Who are you?', 'Pau Kim.']), policy);
  assert.equal(state.t, 1);
  assert.equal(state.turnCount, 1);
  assert.equal(state.lastAction, 'answer');
  assert.equal(state.lastFallback, false);
  assert.ok(state.topicsSeen.length >= 1);
});

test('infers reward from the next user turn (r_{t+1})', () => {
  const prev = { index: 0, prompt: 'Who are you?', reply: 'Pau Kim.', fallback: false };
  assert.equal(inferReward(prev, 'thanks').value, 1);
  assert.equal(inferReward(prev, 'say that again').value, -1);
  assert.equal(inferReward(prev, 'tell me more').value, 1);
  assert.equal(inferReward(prev, 'what is goal-loop?').value, 0);
});

test('negative reward when user rephrases after a fallback', () => {
  const prev = { index: 0, prompt: 'asdfgh', reply: 'I only know...', fallback: true };
  const reward = inferReward(prev, 'who are you really');
  assert.equal(reward.value, -1);
});

test('policy accumulates experience as the transcript grows', () => {
  const short = turns(['Who are you?', 'Pau Kim.']);
  const long = turns(
    ['Who are you?', 'Pau Kim.'],
    ['thanks', 'You are welcome.'],
    ['What is goal-loop?', 'goal-loop is...'],
    ['tell me more', 'More on that...'],
  );

  const pShort = evaluatePolicy(short);
  const pLong = evaluatePolicy(long);

  assert.equal(pShort.experience, 0); // no next turn after the only turn
  assert.ok(pLong.experience >= 3);
  assert.ok(Object.keys(pLong.values).length >= 1);
  // A longer transcript yields at least as much experience.
  assert.ok(pLong.experience > pShort.experience);
});

test('policy chooses a viable action and reports its reason', () => {
  const policy = evaluatePolicy(
    turns(
      ['Who are you?', 'Pau Kim.'],
      ['thanks', 'You are welcome.'],
    ),
  );
  const state = observe('what is goal-loop', turns(['Who are you?', 'Pau Kim.'], ['thanks', 'You are welcome.']), policy);
  const choice = chooseAction(['answer', 'fallback'], state, policy);
  assert.equal(choice.action, 'answer');
  assert.match(choice.reason, /policy value|prior/);
});

test('converse trace exposes the full MDP loop (s, a, r, s\')', () => {
  const result = converse('Who are you?', []);
  const titles = result.steps.map((step) => step.title);
  assert.ok(titles.includes('Observed state s_t'));
  assert.ok(titles.includes('Policy π(a|s)'));
  assert.ok(titles.includes('Chose action a_t (policy)'));
  assert.ok(titles.includes('Transition s_t, a_t -> s_{t+1}'));

  const state = result.steps.find((step) => step.title === 'Observed state s_t');
  assert.match(state?.detail ?? '', /t=0/);
  assert.match(state?.detail ?? '', /turns=0/);

  const transition = result.steps.find((step) => step.title === 'Transition s_t, a_t -> s_{t+1}');
  assert.match(transition?.detail ?? '', /action=/);
});

test('reward appears when there is a previous turn (environment feedback)', () => {
  const history = turns(['Who are you?', 'Pau Kim.']);
  const result = converse('thanks', history);
  const reward = result.steps.find((step) => step.title === 'Observed delayed reward r_t');
  assert.ok(reward, 'reward step should be present');
  assert.match(reward?.detail ?? '', /\+1/);
});

test('longer conversation produces more policy experience', () => {
  const t1 = turns(['Who are you?', 'Pau Kim.']);
  const r1 = converse('What is goal-loop?', t1);

  const t4 = turns(
    ['Who are you?', 'Pau Kim.'],
    ['What is goal-loop?', 'A workspace generator.'],
    ['thanks', 'You are welcome.'],
    ['how do I reach you?', 'Email is best.'],
  );
  const r4 = converse('tell me more', t4);

  const policy1 = r1.steps.find((step) => step.title === 'Policy π(a|s)')?.detail ?? '';
  const policy4 = r4.steps.find((step) => step.title === 'Policy π(a|s)')?.detail ?? '';

  // Even one prior turn yields experience once the next prompt gives reward.
  const exp1 = Number(policy1.match(/(\d+) transitions?/)?.[1] ?? 0);
  const exp4 = Number(policy4.match(/(\d+) transitions?/)?.[1] ?? 0);
  assert.ok(exp1 >= 1, `expected >=1 transition, got: ${policy1}`);
  assert.ok(exp4 >= 3, `expected >=3 transitions, got: ${policy4}`);
  assert.ok(exp4 > exp1, `longer transcript should yield more experience: ${exp1} vs ${exp4}`);
});
