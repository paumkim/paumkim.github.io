import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hereAnswer, isHereQuestion, isTimeQuestion, timeAnswer } from '../src/shared/prompt/here.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import type { PageContext } from '../src/shared/prompt/here.ts';

// "What is this page about?" must resolve exactly on every page, and the time
// must come from the device clock only: nothing fetched, nothing sent.

const about: PageContext = {
  path: '/about/',
  title: 'About',
  description: 'About Pau Kim, early-career automation engineer.',
};

test('page questions are recognized, content questions are not', () => {
  assert.equal(isHereQuestion('What is this page about?'), true);
  assert.equal(isHereQuestion('what page am I on'), true);
  assert.equal(isHereQuestion('what page is this'), true);
  assert.equal(isHereQuestion('what page is it'), true);
  assert.equal(isHereQuestion('where am I'), true);
  assert.equal(isHereQuestion('What is goal-loop?'), false);
  assert.equal(isHereQuestion('How do you choose models?'), false);
});

test('time questions are recognized, complexity questions are not', () => {
  assert.equal(isTimeQuestion('what time is it'), true);
  assert.equal(isTimeQuestion("what's today's date"), true);
  assert.equal(isTimeQuestion('what is the time complexity'), false);
  assert.equal(isTimeQuestion('what is the date of birth?'), false);
  assert.equal(isTimeQuestion("what's the date of birth?"), false);
  assert.equal(isTimeQuestion('what is the date?'), true);
  assert.equal(isTimeQuestion('What is goal-loop?'), false);
});

test('the page answer names the page, its path, and its description', () => {
  const text = hereAnswer(about);
  assert.match(text, /“About” page/);
  assert.match(text, /\/about\//);
  assert.match(text, /About Pau Kim, early-career automation engineer\./);
  assert.match(hereAnswer({ path: '/', title: 'Pau Kim', description: 'Home.' }), /home page/);
});

test('the time answer uses the given clock and zone, deterministically', () => {
  const text = timeAnswer(new Date('2026-12-14T09:05:00Z'), { timeZone: 'Europe/Berlin' });
  assert.match(text, /Monday, December 14, 2026 at 10:05 AM/);
  assert.match(text, /device's clock/);
  assert.match(text, /Nothing is sent anywhere/);
});

test('a named city the clock cannot know is not passed off as local', () => {
  const text = timeAnswer(new Date('2026-12-14T09:05:00Z'), {
    timeZone: 'Europe/Berlin',
    prompt: 'what time is it in Tokyo',
  });
  assert.match(text, /not Tokyo's/);
  const local = timeAnswer(new Date('2026-12-14T09:05:00Z'), {
    timeZone: 'Europe/Berlin',
    prompt: 'what time is it in Berlin',
  });
  assert.doesNotMatch(local, /only know/);
});

test('a partial city name does not borrow a containing zone', () => {
  const now = new Date('2026-12-14T09:05:00Z');
  const partial = timeAnswer(now, {
    timeZone: 'America/New_York',
    prompt: 'what time is it in York',
  });
  assert.match(partial, /not York's/);

  const local = timeAnswer(now, {
    timeZone: 'America/New_York',
    prompt: 'what time is it in New York',
  });
  assert.doesNotMatch(local, /only know/);
});

test('an article-led place is not mistaken for a local time phrase', () => {
  const now = new Date('2026-12-14T09:05:00Z');
  const hague = timeAnswer(now, {
    timeZone: 'Europe/Berlin',
    prompt: 'what time is it in The Hague',
  });
  assert.match(hague, /not The Hague's/);

  const morning = timeAnswer(now, {
    timeZone: 'Europe/Berlin',
    prompt: 'what time is it in the morning',
  });
  assert.doesNotMatch(morning, /only know/);
});

test('conversation answers page and time questions before content matching', () => {
  const now = new Date('2026-12-14T09:05:00Z');
  const page = converse('What is this page about?', [], { page: about, now });
  assert.equal(page.fallback, false);
  assert.match(page.text, /“About” page/);

  // The same question in other words resolves to the page, not to site copy.
  const named = converse('what page is this', [], { page: about, now });
  assert.equal(named.fallback, false);
  assert.match(named.text, /“About” page/);

  const time = converse('what time is it', [], { page: about, now });
  assert.equal(time.fallback, false);
  assert.match(time.text, /device's clock/);

  // Without a page, the question falls through instead of inventing one.
  const bare = converse('What is this page about?', []);
  assert.equal(bare.fallback, true);
});
