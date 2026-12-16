import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answer, rankIntents } from '../src/shared/prompt/responder.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';

test('answers a question about identity', () => {
  const result = answer('Who are you?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim/);
});

test('answers a question about Pau by name', () => {
  // The site's own copy names "who is Pau" as a question this bar answers,
  // so the name must reach the identity intent, not the email fallback.
  for (const prompt of ['Who is Pau?', 'Tell me about Pau', 'Pau Kim']) {
    const result = answer(prompt);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'who', prompt);
    assert.match(result.text, /Pau Kim/, prompt);
  }
});

test('naming Pau does not steal a question another intent owns', () => {
  for (const [prompt, id] of [
    ['How do I contact Pau?', 'contact'],
    ["What are Pau's skills?", 'skills'],
    ['Is Pau available for hire?', 'hire'],
  ] as const) {
    assert.equal(answer(prompt).match?.id, id, prompt);
  }
});

test('answers a question about goal-loop', () => {
  const result = answer('What is goal-loop?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /workspace/i);
});

test('answers a question about availability', () => {
  // "open for work" and "what are you looking for" are the reader's own
  // phrasings of the same question: they must reach the availability answer,
  // not a keyword coincidence on "work".
  for (const prompt of [
    'Are you open to work?',
    'Are you open for work?',
    'What are you looking for?',
    'Looking for work',
  ]) {
    const result = answer(prompt);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'hire', prompt);
    assert.match(result.text, /open to a junior automation role/i, prompt);
  }
});

test('a question about writing code reaches the skills answer', () => {
  for (const prompt of ['Can you code?', 'Do you code?', 'Do you write code?']) {
    const result = answer(prompt);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'skills', prompt);
    assert.match(result.text, /TypeScript|Astro|agent/i, prompt);
  }
});

test('role words reach the work answer', () => {
  // "engineer" already names the role; "developer" and "programmer" are the
  // same question in the reader's words, not a question about anyone else.
  for (const prompt of ['Are you a developer?', 'are you a programmer']) {
    const result = answer(prompt);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'what', prompt);
  }
});

test('answers a question about contact', () => {
  const result = answer('How do I reach you?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('falls back to email for unknown prompts', () => {
  const result = answer('What is the airspeed of an unladen swallow?');
  assert.equal(result.fallback, true);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('answers a question about early-access model testing', () => {
  const result = answer('Can I give you early access to a model to test?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /early-access model testing|high-volume model testing/i);
});

test('answers a question about how models are chosen', () => {
  const result = answer('How do you choose models?');
  assert.equal(result.fallback, false);
  assert.match(result.text, /cheap|script first/i);
});

test('answers a question about the lucid loop', () => {
  const result = answer('Tell me about the lucid loop');
  assert.equal(result.fallback, false);
  assert.match(result.text, /lucid loop/i);
});

test('ignores stop words that appear in many intents', () => {
  const result = answer('what about you');
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim|automation engineer/i);
});

test('a demonstrative is not a subject word', () => {
  // "this" points at nothing on its own. It used to prefix-match the
  // this-site slug, so "is this open source" answered with the project
  // summary instead of the honest fallback.
  for (const prompt of ['is this open source', 'what is this', 'is this safe']) {
    const result = answer(prompt, generated);
    assert.equal(result.fallback, true, prompt);
    assert.notEqual(result.match?.id, 'project-this-site', prompt);
  }
  // A phrase that names the site still reaches it: "this site" is a whole
  // keyword, not a loose prefix.
  assert.equal(answer('this site', generated).match?.id, 'project-this-site');
});

test('a one-letter typo still finds the intent', () => {
  const result = answer('give me emain');
  assert.equal(result.fallback, false);
  assert.equal(result.match?.id, 'contact');
});

test('a longer exact keyword wins a tied score', () => {
  // "site" belongs to the this-site answer, "cookies" to the privacy page:
  // both score 2, and the more specific word is the one that was asked about.
  const matches = rankIntents('does the site use cookies', generated);
  const [best, runnerUp] = matches;
  assert.equal(best.score, runnerUp.score);
  assert.equal(best.intent.id.startsWith('privacy'), true);
  assert.equal(runnerUp.intent.id, 'this-site');
});

test('an equal tie still keeps the intent order', () => {
  // Both intents match the same word, so there is no more specific one:
  // the earlier registered intent stays first.
  const matches = rankIntents('lab', generated);
  assert.equal(matches[0].intent.id, 'projects');
});

test('the cookies question is answered from the privacy page', () => {
  const result = answer('does the site use cookies', generated);
  assert.equal(result.fallback, false);
  assert.equal(result.match?.id.startsWith('privacy'), true);
  assert.match(result.text, /no cookies/i);
});

test('a question frame yields to the prompt’s subject', () => {
  // "what do you do" is all stop words: it opens the question but names
  // nothing, so the content word decides ("models" is model choice).
  assert.equal(rankIntents('what do you do with models', generated)[0].intent.id, 'model-choice');
  // Alone it is still the work question, answered and not hedged away.
  const alone = answer('what do you do');
  assert.equal(alone.fallback, false);
  assert.equal(alone.match?.id, 'what');
  assert.equal(alone.match?.phrase, true);
});

test('availability questions keep the hire answer', () => {
  // "job" and "role" are availability words, not only work words, and
  // "clients" is a hiring word the privacy page also uses in passing.
  for (const prompt of [
    'what job are you looking for',
    'are you job hunting',
    'do you want a job',
    'what roles are you after',
    'what position are you looking for',
    'are you looking for clients',
    'can I hire you for a project',
  ]) {
    const result = answer(prompt, generated);
    assert.equal(result.match?.id, 'hire', prompt);
  }
});

test('the work answer keeps "your job" and "your role"', () => {
  // Those words moved to the availability answer, so the work question is
  // carried by its own phrases instead.
  for (const prompt of ['what is your job', 'what is your role']) {
    assert.equal(answer(prompt).match?.id, 'what', prompt);
  }
});

test('greets every greeting the reply composition recognizes', () => {
  // compose.ts already treats these as greetings; the matcher must too, or a
  // polite opener falls through to the email fallback.
  for (const prompt of [
    'good morning',
    'good afternoon',
    'good evening',
    'greetings',
  ]) {
    const result = answer(prompt);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'hello', prompt);
  }
});

test('a greeting with a real question keeps the question', () => {
  assert.equal(answer('good morning, are you open to work?').match?.id, 'hire');
});

test('answers a farewell instead of reporting an unknown subject', () => {
  for (const prompt of ['bye', 'goodbye', 'good night', 'see you later', 'take care']) {
    const result = answer(prompt);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'goodbye', prompt);
  }
});
