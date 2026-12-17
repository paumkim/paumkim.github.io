import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import type { TraceStep } from '../src/shared/prompt/trace.ts';

/** The page the reader is on, with one fact the site content does not carry. */
const page = {
  path: '/about/',
  title: 'About',
  description: 'About Pau Kim: personal record and early-career automation work.',
  items: [
    { label: 'full name', text: 'The full name is Pau Kim.', keywords: ['full name', 'name'] },
    { label: 'YouTube', text: 'YouTube channel (@paukim_ssh)', href: 'https://www.youtube.com/@paukim_ssh', keywords: ['youtube', 'video'] },
  ],
};
const options = { page, links: [], topics: [], email: 'paukim.portfolio@gmail.com' };

function titles(steps: TraceStep[]): string[] {
  return steps.map((step) => step.title);
}

test('a low-scoring reply is retried with another grounded approach', () => {
  // The site content has no answer for this phrasing, so the direct attempt
  // is a thin match; the page index knows the fact.
  const result = converse('the full name', [], options);
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim/);
  assert.equal(result.action, 'here');
  assert.ok(titles(result.steps).includes('Scored the reply'));
  assert.ok(titles(result.steps).includes('Tried another approach'));
  assert.ok(titles(result.steps).includes('Searched this page'));
});

test('a sure reply is not retried', () => {
  const result = converse('who are you?', [], options);
  assert.equal(result.fallback, false);
  assert.equal(titles(result.steps).includes('Scored the reply'), false);
  assert.equal(titles(result.steps).includes('Tried another approach'), false);
});

test('a fallback with no better grounded approach stays honest', () => {
  const result = converse('asdfgh', [], options);
  assert.equal(result.fallback, true);
  assert.ok(titles(result.steps).includes('Scored the reply'));
  assert.equal(titles(result.steps).includes('Tried another approach'), false);
  assert.match(result.text, /Email me/);
});

test('the retry is bounded: one replacement at most, never a loop', () => {
  const result = converse('the full name', [], options);
  const retries = titles(result.steps).filter((title) => title === 'Tried another approach');
  assert.equal(retries.length, 1);
  const scored = result.steps.find((step) => step.title === 'Scored the reply');
  assert.match(scored?.detail ?? '', /below the 0\.7 floor/);
});