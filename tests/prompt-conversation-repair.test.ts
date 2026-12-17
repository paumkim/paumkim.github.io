import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import type { Turn } from '../src/shared/prompt/session.ts';

/**
 * Grounded conversation eval (hybrid): real user prompts (chat-style phrasings)
 * paired with verified expected behavior grounded in site facts. This guards the
 * routing/repair fixes so natural conversation does not regress.
 */

function turn(index: number, prompt: string, reply: string, fallback = false): Turn {
  return { index, prompt, reply, fallback };
}

function run(msgs: string[]) {
  const turns: Turn[] = [];
  const results = [];
  for (const msg of msgs) {
    const r = converse(msg, turns);
    results.push(r);
    turns.push(turn(turns.length, msg, r.text, r.fallback));
  }
  return results;
}

test('real conversation transcript stays grounded and natural', () => {
  const msgs = [
    'hi',
    'what is your name?',
    'what can you do?',
    'can you use tool?',
    'i am not sure if you are real or not',
    'what do you mean?',
    'ah okay thank you.',
    'how long can you talk?',
    'what do you mean?',
    'are you sure?',
    'what is your name?',
    'are you a real person?',
    'how do you know that you are not a real person?',
  ];
  const r = run(msgs);

  // hi
  assert.equal(r[0].fallback, false);
  assert.match(r[0].text, /hello/i);

  // what is your name?
  assert.equal(r[1].fallback, false);
  assert.match(r[1].text, /Pau Kim/);

  // what can you do?
  assert.equal(r[2].fallback, false);
  assert.match(r[2].text, /answer from what this site says/i);

  // can you use tool? -> capabilities, NOT skills bio
  assert.equal(r[3].fallback, false);
  assert.match(r[3].text, /answer from what this site says|no model, no server/i);
  assert.doesNotMatch(r[3].text, /Early-career, with sustained hands-on agent work/);

  // i am not sure if you are real or not -> honest self answer
  assert.equal(r[4].fallback, false);
  assert.match(r[4].text, /not a person/i);
  assert.match(r[4].text, /small script/i);

  // what do you mean? -> clarifies/repeats last answer (not content match)
  assert.equal(r[5].fallback, false);
  assert.equal(r[5].action, 'repeat');
  assert.match(r[5].text, /not a person|small script/i);
  assert.doesNotMatch(r[5].text, /Model Lab|Many models tested/i);

  // ah okay thank you.
  assert.equal(r[6].fallback, false);
  assert.match(r[6].text, /welcome/i);

  // how long can you talk? -> no time limit, NOT contact email dump
  assert.equal(r[7].fallback, false);
  assert.match(r[7].text, /long as you like|no time limit/i);
  assert.doesNotMatch(r[7].text, /Email is best: paukim\.portfolio@gmail\.com/);

  // what do you mean? -> repeats the time-limit answer, NOT contact
  assert.equal(r[8].fallback, false);
  assert.equal(r[8].action, 'repeat');
  assert.match(r[8].text, /long as you like|no time limit/i);
  assert.doesNotMatch(r[8].text, /Email is best/i);

  // are you sure? -> honest, grounded (no made-up certainty)
  assert.equal(r[9].fallback, false);
  assert.match(r[9].text, /only be sure|written on this site|confirm/i);

  // what is your name? -> still works
  assert.equal(r[10].fallback, false);
  assert.match(r[10].text, /Pau Kim/);

  // are you a real person? -> self answer
  assert.equal(r[11].fallback, false);
  assert.match(r[11].text, /not a person/i);

  // how do you know that you are not a real person? -> self answer, NOT skills
  assert.equal(r[12].fallback, false);
  assert.match(r[12].text, /not a person|small script/i);
  assert.doesNotMatch(r[12].text, /Early-career, with sustained hands-on agent work/);
});

test('clarification phrases repeat the last answer (real prompt phrasings)', () => {
  const history = [turn(0, 'what is goal-loop?', 'Goal-loop generates a ready workspace for an agent in milliseconds.')];
  for (const prompt of [
    'what do you mean?',
    'what does that mean?',
    'i dont understand',
    'huh?',
    'what do you mean by that?',
    'i don\'t get it',
  ]) {
    const r = converse(prompt, history);
    assert.equal(r.fallback, false, prompt);
    assert.equal(r.action, 'repeat', prompt);
    assert.match(r.text, /Goal-loop|asked:/i, prompt);
  }
});

test('a real question with a subject is not swallowed as clarification', () => {
  const history = [turn(0, 'what is goal-loop?', 'Goal-loop generates a ready workspace for an agent in milliseconds.')];
  const r = converse('what do you mean by goal-loop?', history);
  assert.equal(r.fallback, false);
  assert.notEqual(r.action, 'repeat');
  assert.match(r.text, /goal-loop/i);
});

test('self-identity real-user phrasings route to the honest self answer', () => {
  for (const prompt of [
    'i am not sure if you are real or not',
    'are you real?',
    'are you a bot?',
    'you are not a real person',
    'how do you know that you are not a real person?',
    'am i talking to a real person?',
    'are you actually human?',
  ]) {
    const r = converse(prompt, []);
    assert.equal(r.fallback, false, prompt);
    assert.match(r.text, /not a person|small script/i, prompt);
  }
});

test('capability and availability phrasings stay grounded', () => {
  for (const prompt of ['can you use tool?', 'can you use tools?', 'do you have tools?']) {
    const r = converse(prompt, []);
    assert.equal(r.fallback, false, prompt);
    assert.match(r.text, /answer from what this site says|no model, no server/i, prompt);
    assert.doesNotMatch(r.text, /Early-career, with sustained hands-on agent work/, prompt);
  }

  const talk = converse('how long can you talk?', []);
  assert.equal(talk.fallback, false);
  assert.match(talk.text, /long as you like|no time limit/i);
  assert.doesNotMatch(talk.text, /Email is best/i);
});

test('keyword collisions do not misroute unrelated questions', () => {
  // "talk" should not force contact for conversation-length questions
  const longTalk = converse('how long can you talk?', []);
  assert.notEqual(longTalk.match?.id, 'contact');

  // "know" should not force skills for self-knowledge questions
  const selfKnow = converse('how do you know that you are not a real person?', []);
  assert.notEqual(selfKnow.match?.id, 'skills');

  // real contact phrasing still works
  const contact = converse('how can I contact you?', []);
  assert.equal(contact.fallback, false);
  assert.match(contact.text, /paukim\.portfolio@gmail\.com/);

  // real skills phrasing still works
  const skills = converse('what is your tech stack?', []);
  assert.equal(skills.fallback, false);
  assert.match(skills.text, /TypeScript|Astro|goal-loop/);
});
