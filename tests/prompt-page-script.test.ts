import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ageLine,
  exactScriptLine,
  faqLines,
  matchScript,
  line,
  recite,
  type PageScript,
} from '../src/shared/prompt/page-script.ts';
import { recordLines } from '../src/features/about/script.ts';
import { converse } from '../src/shared/prompt/conversation.ts';
import { ageOn } from '../src/shared/dates.ts';

// The assistant recites a script compiled from what each page publishes:
// the Personal record on About, the FAQ markdown on the FAQ page. These
// tests pin that the age is computed from the birth date at ask time, that
// an unpublished fact is never recited, and that the bar actually uses it.

const root = new URL('..', import.meta.url).pathname;
const now = new Date('2026-12-14T12:00:00Z');

test('the age is the birth date counted to the clock, not a typed number', () => {
  const entry = ageLine('1995-12-20');
  assert.equal(recite(entry, now), 'Pau Kim was born on December 20, 1995 and is 30 years old.');
  // The birthday boundary: one day before, one day after.
  assert.match(recite(entry, new Date('2026-12-19T12:00:00Z')), /30 years old/);
  assert.match(recite(entry, new Date('2026-12-20T12:00:00Z')), /31 years old/);
  assert.equal(ageOn('1995-12-20', now), 30);
});

test('the record script recites only what the record publishes', () => {
  const published = recordLines({ fullName: 'Pau Kim', livesIn: 'United States of America' });
  assert.deepEqual(published.map((entry) => entry.id), ['age', 'lives-in', 'name']);
  // No birth date published: the age is said to be unknown, never guessed.
  const unknown = matchScript('how old is pau kim', { path: '/about/', lines: published });
  assert.match(unknown?.text ?? '', /does not publish a birth date/);
  assert.doesNotMatch(unknown?.text ?? '', /years old/);
  assert.match(matchScript('where does pau live', { path: '/about/', lines: published })?.text ?? '', /United States/);
  // "live" alone no longer claims a site-status question for the residence.
  assert.equal(matchScript('is the site live', { path: '/about/', lines: published }), null);

  const full = recordLines({
    fullName: 'Pau Kim',
    bornOn: '1995-12-20',
    bornIn: 'Myanmar',
    livesIn: 'United States of America',
    family: ['Father', 'Mother'],
    siblings: 6,
  });
  const ids = full.map((entry) => entry.id);
  for (const id of ['age', 'born-in', 'lives-in', 'name', 'family']) assert.ok(ids.includes(id), id);
  const family = matchScript('does pau have siblings', { path: '/about/', lines: full });
  assert.match(family?.text ?? '', /6 siblings/);
});

test('a residence question must name Pau instead of capturing a project', () => {
  const script = {
    path: '/about/',
    lines: recordLines({ fullName: 'Pau Kim', livesIn: 'United States of America' }),
  };
  assert.equal(matchScript('where does goal-loop live?', script), null);
  assert.match(matchScript('where does pau live', script)?.text ?? '', /United States/);
  assert.match(matchScript('where does pau kim live', script)?.text ?? '', /United States/);

  const answer = converse('where does goal-loop live?', [], { script });
  assert.equal(answer.action, 'answer');
  assert.match(answer.text, /Goal-loop generates/);
});

test('record answers use the published full name in every line', () => {
  const lines = recordLines({
    fullName: 'Pau Example',
    bornOn: '1995-12-20',
    bornIn: 'Myanmar',
    livesIn: 'USA',
  });
  const script = { path: '/about/', lines };
  const born = matchScript('where was he born', script);
  const lives = matchScript('where do you live', script);
  const age = matchScript('how old is pau example', script);

  assert.equal(born?.text, 'Pau Example was born in Myanmar.');
  assert.equal(lives?.text, 'Pau Example lives in USA.');
  assert.ok(age);
  assert.equal(recite(age, now), 'Pau Example was born on December 20, 1995 and is 30 years old.');
  const answer = converse('how old is pau example', [], { script, now });
  assert.equal(answer.text, 'Pau Example was born on December 20, 1995 and is 30 years old.');
});

test('an empty income ledger is not recited', () => {
  const lines = recordLines({ fullName: 'Pau Kim', livesIn: 'USA', income: [] });
  assert.ok(!lines.some((entry) => entry.id === 'income'));
  const paid = recordLines({
    fullName: 'Pau Kim',
    livesIn: 'USA',
    income: [
      { kind: 'salary', source: 'Acme', amount: 120000, currency: 'USD', cadence: 'year' },
    ],
  });
  const income = matchScript('what is the salary', { path: '/about/', lines: paid });
  assert.match(income?.text ?? '', /\$120,000 a year/);
});

test('income ledger entries keep their published source and details', () => {
  const script = {
    path: '/about/',
    lines: recordLines({
      fullName: 'Pau Kim',
      livesIn: 'USA',
      income: [
        {
          kind: 'salary' as const,
          source: 'Acme Corp',
          amount: 25,
          currency: 'USD',
          cadence: 'hour' as const,
          hoursPerWeek: 20,
        },
        {
          kind: 'project' as const,
          source: 'Model Lab',
          amount: 5000,
          currency: 'USD',
          cadence: 'month' as const,
        },
      ],
    }),
  };

  const salary = matchScript('what does pau earn at acme corp', script);
  assert.match(salary?.text ?? '', /Acme Corp/);
  assert.match(salary?.text ?? '', /\$25 \/ hour at 20 h\/week/);

  const project = matchScript('what did model lab pay', script);
  assert.match(project?.text ?? '', /Model Lab/);
  assert.match(project?.text ?? '', /\$5,000/);

  const answer = converse('what does pau earn at acme corp', [], { script });
  assert.equal(answer.action, 'script');
  assert.match(answer.text, /Acme Corp/);
  assert.match(answer.text, /\$25 \/ hour at 20 h\/week/);
});

test('a fact is matched by whole words, and a coincidence is ignored', () => {
  const script: PageScript = {
    path: '/about/',
    lines: [line('lives-in', 'record', ['where does he live', 'live'], 'Pau Kim lives in the USA.')],
  };
  assert.equal(matchScript('where does he live', script)?.id, 'lives-in');
  assert.equal(matchScript('do you like liver', script), null);
  assert.equal(matchScript('what is goal-loop', script), null);
});

test('two-letter prefixes cannot combine into a page-script match', () => {
  const script: PageScript = {
    path: '/faq/',
    lines: [line('fact', 'faq', ['nothing', 'nothingness'], 'A published fact.')],
  };
  assert.equal(matchScript('no', script), null);
  assert.equal(matchScript('nothing', script)?.id, 'fact');
});

test('the FAQ page script is its own markdown', () => {
  const lines = faqLines(readFileSync(join(root, 'content/faq.md'), 'utf8'));
  assert.ok(lines.length >= 5);
  assert.equal(lines[0].origin, 'faq');
  const open = matchScript('are you open to work', { path: '/faq/', lines });
  assert.ok(open);
  assert.match(open.text, /junior automation role/);
});

test('converse recites the page script before generic matching', () => {
  const script: PageScript = {
    path: '/about/',
    lines: [ageLine('1995-12-20'), line('name', 'record', ['full name'], 'The full name is Pau Kim.')],
  };
  const answer = converse('how old is pau kim', [], { script, now });
  assert.equal(answer.text, 'Pau Kim was born on December 20, 1995 and is 30 years old.');
  assert.ok(answer.steps.some((step) => step.title === 'Read the page script'));

  // No script, no recitation: the bar never invents a fact.
  const bare = converse('how old is pau kim', [], { now });
  assert.doesNotMatch(bare.text, /years old/);
});

test('a birth-date question uses the page script instead of the device clock', () => {
  const script: PageScript = {
    path: '/about/',
    lines: [ageLine('1995-12-20')],
  };
  const answer = converse('what is the date of birth?', [], { script, now });
  assert.equal(answer.action, 'script');
  assert.equal(answer.text, 'Pau Kim was born on December 20, 1995 and is 30 years old.');
  assert.ok(answer.steps.some((step) => step.title === 'Read the page script'));

  // The local date still uses the clock when it is the actual question.
  const today = converse('what is the date?', [], { script, now });
  assert.equal(today.action, 'time');
  assert.match(today.text, /device's clock/);

  // A compound question keeps both grounded answers instead of collapsing to
  // the clock because the birth-date phrase was mistaken for a local date.
  const both = converse('what is the date of birth and what time is it?', [], { script, now });
  assert.match(both.text, /Pau Kim was born on December 20, 1995/);
  assert.match(both.text, /device's clock/);
});

test('an authored question is recited whole, even when it splits into parts', () => {
  const markdown = readFileSync(join(root, 'content/faq.md'), 'utf8');
  const script: PageScript = { path: '/faq/', lines: faqLines(markdown) };
  // "Who are you, and what do you do?" has two clauses: the split answers each
  // from a thinner keyword match, never from the FAQ's own line.
  const answer = converse('Who are you, and what do you do?', [], { script, now });
  assert.ok(answer.steps.some((step) => step.title === 'Read the page script'));
  assert.match(answer.text, /I'm Pau Kim, early-career/);

  // Only the exact authored phrase: a longer prompt still splits into parts.
  const multi = converse('are you open to work and what is 2+2', [], { script, now });
  assert.ok(multi.steps.some((step) => step.title === 'Answered each part'));
});

test('exactScriptLine matches only the whole authored phrase', () => {
  const script: PageScript = {
    path: '/faq/',
    lines: [line('open', 'faq', ['Are you open to work?'], 'Yes.')],
  };
  assert.equal(exactScriptLine('are you open to work', script)?.id, 'open');
  assert.equal(exactScriptLine('are you open to work and travel', script), null);
  assert.equal(exactScriptLine('open', script), null);
});
