import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  doneItems,
  faqPairs,
  frontmatter,
  generateKnowledge,
  questionKeywords,
  sectionSummary,
} from '../src/shared/prompt/knowledge.ts';
import { withNoteLinks } from '../src/shared/prompt/note-knowledge.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import { answer, projectMatch } from '../src/shared/prompt/responder.ts';
import { findLink } from '../src/shared/prompt/links.ts';

// The Prompt bar's knowledge is a dataset generated from content/, not
// hand-edited copy. These tests pin the pipeline: it follows the files,
// it is deterministic, and the committed dataset is not stale.

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const content = () => ({
  projects: readdirSync(join(root, 'content/projects'))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => ({
      slug: name.replace(/\.md$/, ''),
      source: read(join('content/projects', name)),
    })),
  about: read('content/about.md'),
  faq: read('content/faq.md'),
  privacy: read('content/privacy.md'),
  record: JSON.parse(read('content/record.json')).record,
});
const notes = () =>
  readdirSync(join(root, 'content/notes'))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => ({
      slug: name.replace(/\.md$/, ''),
      source: read(join('content/notes', name)),
    }));

test('frontmatter parses the simple key: value shape', () => {
  const meta = frontmatter('---\ntitle: Model Lab\nyear: 2026\nlink: https://example.com\n---\nbody');
  assert.equal(meta.title, 'Model Lab');
  assert.equal(meta.link, 'https://example.com');
});

test('a section is summarized by its first paragraph, not a list', () => {
  const source = '## Problem\n\n- a list item\n\nA real sentence. Another one.';
  assert.equal(sectionSummary(source, 'problem'), 'A real sentence.');
});

test('inline markdown does not join words', () => {
  const source = '## Problem\n\nBuilt **goal-loop**, which generates a workspace.';
  assert.match(sectionSummary(source, 'problem'), /goal-loop, which generates/);
});

test('FAQ headings become keyword phrases', () => {
  const keywords = questionKeywords('How do you choose models?');
  assert.equal(keywords[0], 'how do you choose models');
  assert.ok(keywords.length > 1);
});

test('FAQ pairs come from the headings and first sentence', () => {
  const pairs = faqPairs('## Are you open to work?\n\nYes. I am looking.\n\n## Next\n\nMore.');
  assert.equal(pairs.length, 2);
  assert.deepEqual(pairs[0], { question: 'Are you open to work?', answer: 'Yes.' });
});

test('done items come from the About bullet list', () => {
  const about = '## What I have actually done\n\n- Built goal-loop. It generates.\n- Built this site.\n\n## Next';
  assert.deepEqual(doneItems(about), ['Built goal-loop.', 'Built this site.']);
});

test('every project file becomes an intent and a link', () => {
  const input = content();
  const knowledge = generateKnowledge(input);
  for (const project of input.projects) {
    assert.ok(
      knowledge.intents.some((intent) => intent.origin === `project/${project.slug}`),
      `missing intent for ${project.slug}`,
    );
    assert.ok(
      knowledge.links.some((link) => link.url === `/work/${project.slug}/`),
      `missing page link for ${project.slug}`,
    );
  }
});

test('every published note gets a Prompt link', () => {
  const knowledge = withNoteLinks(generateKnowledge(content()), notes());
  for (const note of notes()) {
    const meta = frontmatter(note.source);
    if (meta.draft === 'true' || note.slug === 'all') continue;
    assert.ok(
      knowledge.links.some((link) => link.url === `/notes/${note.slug}/`),
      `missing Prompt link for ${note.slug}`,
    );
  }
});

test('draft and reserved notes stay out of Prompt links', () => {
  const knowledge = withNoteLinks(generateKnowledge(content()), [
    {
      slug: 'draft-note',
      source: '---\ntitle: Draft note\ndraft: true\n---\n\nNot published.',
    },
    {
      slug: 'all',
      source: '---\ntitle: All notes\n---\n\nReserved route.',
    },
  ]);
  assert.ok(!knowledge.links.some((link) => link.url.includes('draft-note')));
  assert.ok(!knowledge.links.some((link) => link.url === '/notes/all/'));
});

test('generation is deterministic: same content, same dataset', () => {
  assert.deepEqual(generateKnowledge(content()), generateKnowledge(content()));
});

test('a new project is known without touching the responder', () => {
  const input = content();
  input.projects.push({
    slug: 'test-kit',
    source:
      '---\ntitle: Test Kit\nyear: 2026\nstatus: live\nsummary: A harness that replays agent sessions from a record.\nlink: https://example.com/test-kit\n---\n\n## Problem\n\nSessions are hard to replay.\n\n## Built\n\nIt replays them.\n',
  });
  const knowledge = generateKnowledge(input);
  const intent = knowledge.intents.find((entry) => entry.origin === 'project/test-kit');
  assert.ok(intent);
  assert.match(intent.replies[0], /replays agent sessions/);
  assert.ok(knowledge.links.some((link) => link.url === 'https://example.com/test-kit'));

  const result = answer('tell me about test kit', { intents: knowledge.intents });
  assert.equal(result.fallback, false);
  assert.match(result.text, /replays/);
});

test('the committed dataset matches the current content', () => {
  assert.deepEqual(withNoteLinks(generateKnowledge(content()), notes()), generated);
});

test('topic matching attributes a prompt to a project', () => {
  const match = projectMatch('tell me about model lab', generated.topics);
  assert.equal(match?.slug, 'model-lab');
  assert.equal(projectMatch('what is the airspeed of a swallow', generated.topics), null);
});

test('an ordinary question is not a project question', () => {
  // A summary is prose: its generic words ("many", "same", "real", "into",
  // "turns") must not become project keywords or topic words, or "how many
  // apples" answers as Model Lab and links to it.
  const knowledge = generateKnowledge(content());
  for (const prompt of [
    'how many apples do i have',
    'same thing',
    'what is real',
    'into the woods',
    'turn left',
  ]) {
    const result = answer(prompt, knowledge);
    assert.doesNotMatch(result.match?.id ?? '', /^project-/, prompt);
    assert.equal(projectMatch(prompt, knowledge.topics), null, prompt);
  }
});

test('a project slug reads as its words', () => {
  // The URL slug is the project's own name: "model-lab" must reach the
  // Model Lab answer, not the model-choice one.
  const knowledge = generateKnowledge(content());
  for (const prompt of ['what is model-lab', 'tell me about model-lab']) {
    const result = answer(prompt, knowledge);
    assert.equal(result.match?.id, 'project-model-lab', prompt);
  }
  assert.equal(projectMatch('model-lab', generated.topics)?.slug, 'model-lab');
});

test('hyphenated topic phrases keep their whole project match', () => {
  for (const prompt of ['loop-breaking', 'loop breaking']) {
    assert.equal(projectMatch(prompt, generated.topics)?.slug, 'model-lab', prompt);
  }
  assert.equal(projectMatch('loop', generated.topics)?.slug, 'goal-loop');
});

test('a slug matches whole, so a project cannot own half its name', () => {
  // "model" is model-choice's word: the Model Lab slug must not earn a second
  // hit for it and outrank the answer that owns it. The whole slug still
  // reaches the project, and the hyphenated name written as prose still does.
  const knowledge = generateKnowledge(content());
  for (const prompt of [
    "isn't the strongest model best",
    'what is the best model',
    'do you need the biggest model',
  ]) {
    assert.equal(answer(prompt, knowledge).match?.id, 'model-choice', prompt);
  }
  assert.equal(answer('what is model-lab', knowledge).match?.id, 'project-model-lab');
  assert.equal(answer('goal loop', knowledge).match?.id, 'project-goal-loop');
});

test('every page the layout links can be handed back by name', () => {
  // The footer and nav link these pages; a link request for one must find the
  // catalog entry, not fall back to email. The layout's hrefs are the list.
  const layoutHrefs = [...read('src/shared/layout/Base.astro').matchAll(/href\('(\/[^']*)'\)/g)].map(
    (match) => match[1],
  );
  const linkedPages = new Set(layoutHrefs.filter((href) => href.endsWith('/')));
  for (const page of linkedPages) {
    assert.ok(
      generated.links.some((link) => link.url === page),
      `no link entry for ${page}`,
    );
  }
});

test('a link request for a page or profile is answered with its URL', () => {
  const cases: [string, string][] = [
    ['give me the privacy link', '/privacy/'],
    ['give me the agents link', '/agents/'],
    ['link to the homepage', '/'],
    ['give me the faq link', '/faq/'],
    ['link to the about page', '/about/'],
    ['give me the work page link', '/work/'],
    ['give me the corner radius tokens link', '/notes/corner-radius-tokens/'],
    ['give me the github link', 'https://github.com/paumkim'],
    ['email link', 'mailto:paukim.portfolio@gmail.com'],
  ];
  for (const [prompt, url] of cases) {
    assert.equal(findLink(prompt, generated.links)?.url, url, prompt);
  }
});

test('the privacy page answers from its own text', () => {
  // The footer links the privacy page on every page, so questions about what
  // the site tracks are answered from it, not deflected to email.
  const knowledge = generateKnowledge(content());
  for (const prompt of ['what is tracked', 'do you use cookies', 'do you track me']) {
    const result = answer(prompt, knowledge);
    assert.equal(result.fallback, false, prompt);
    assert.match(result.match?.id ?? '', /^privacy/, prompt);
    assert.match(result.text, /cookies|trackers|analytics/i, prompt);
  }
  const policy = answer('what is your privacy policy', knowledge);
  assert.equal(policy.match?.id, 'privacy');
});

test('the email promise answers what happens to my email', () => {
  // "email" is the mail link's name, so plain email questions still get the
  // address; asking what is done with it gets the privacy page's own promise.
  const knowledge = generateKnowledge(content());
  for (const prompt of ['what do you do with my email', 'do you keep my email', 'do you store my email']) {
    const handling = answer(prompt, knowledge);
    assert.equal(handling.match?.id, 'privacy-email', prompt);
    assert.match(handling.text, /only to reply/i, prompt);
  }
  const address = answer('what is your email', knowledge);
  assert.equal(address.match?.id, 'contact');
  assert.match(address.text, /paukim\.portfolio@gmail\.com/);
  // "address" alone is ordinary prose the privacy page also uses (an IP
  // address, your address), but "email address" names the one call to action.
  for (const prompt of ['what is your email address', 'email address']) {
    const mail = answer(prompt, knowledge);
    assert.equal(mail.match?.id, 'contact', prompt);
    assert.match(mail.text, /paukim\.portfolio@gmail\.com/, prompt);
  }
  assert.match(answer('ip address', knowledge).match?.id ?? '', /^privacy/);
});

test('privacy answers words the page uses that nothing else routes on', () => {
  // A word in the privacy page's prose but in no other keyword, link name, or
  // topic is owned by nobody: excluding it from the privacy keywords would
  // leave the question unanswerable ("analytics", "evidence", "mailing list")
  // without protecting another answer. Only routeable vocabulary is shared.
  const knowledge = generateKnowledge(content());
  for (const prompt of [
    'do you use analytics',
    'mailing list',
    'do you have a newsletter',
    'what evidence do you have',
    'do you keep my data',
    'do you share my data',
  ]) {
    const result = answer(prompt, knowledge);
    assert.equal(result.fallback, false, prompt);
    assert.match(result.match?.id ?? '', /^privacy/, prompt);
  }
  // The list words reach the sentence that answers them: the page says there
  // is no mailing list, and the reply has to say it, not just come from the
  // privacy page.
  for (const prompt of ['mailing list', 'do you have a newsletter']) {
    const list = answer(prompt, knowledge);
    assert.equal(list.match?.id, 'privacy-email', prompt);
    assert.match(list.text, /no mailing list/i, prompt);
  }
});

test('a published residence answers location questions, not privacy', () => {
  // The record is the source for where Pau lives; the privacy page's "the
  // theme value lives in the browser" must never answer it. "where are you
  // from" is one same-first-letter swap from the privacy page's "form", and a
  // word the site itself writes is not a typo; naming the country is the same
  // question as asking where.
  const knowledge = generateKnowledge(content());
  const prompts = [
    'where do you live', 'where are you based', 'where are you located',
    'where are you from', 'are you in the united states', 'are you in the us',
    'are you in the usa', 'what country do you live in',
    // The third person: the name alone now answers as identity, so a
    // where-question that names Pau must keep its location answer.
    'where is pau from', 'where does pau live', 'where is pau based', 'where is pau',
  ];
  for (const prompt of prompts) {
    const result = answer(prompt, knowledge);
    assert.equal(result.fallback, false, prompt);
    assert.equal(result.match?.id, 'record-location', prompt);
    assert.match(result.text, /United States of America/, prompt);
  }
});

test('generated record answers and location phrases use the published full name', () => {
  const input = content();
  input.record = { fullName: 'Pau Example', livesIn: 'USA' };
  const knowledge = generateKnowledge(input);

  for (const prompt of [
    'where do you live',
    'where is pau example',
    'where does pau example live',
    'where is pau example based',
    'where is pau example located',
    'where is pau example from',
  ]) {
    const result = answer(prompt, knowledge);
    assert.equal(result.match?.id, 'record-location', prompt);
    assert.equal(result.text, 'Pau Example lives in USA.', prompt);
  }
});

test('a site-status question is not answered as a residence', () => {
  // "live" alone is the residence intent's word; asking whether the site is
  // live pairs it with "site", and that phrase is the site's own.
  const knowledge = generateKnowledge(content());
  for (const prompt of ['is the site live', 'is your site live', 'is this a live site']) {
    const result = answer(prompt, knowledge);
    assert.equal(result.match?.id, 'this-site', prompt);
    assert.match(result.text, /Cloudflare Workers/, prompt);
  }
});

test('a real short word is not read as a typo of a keyword', () => {
  // "life" is one wrong letter from the residence keyword "live"; the answer
  // must not claim Pau lives somewhere because of it.
  const knowledge = generateKnowledge(content());
  for (const prompt of ['what is the meaning of life', 'what is life']) {
    const result = answer(prompt, knowledge);
    assert.notEqual(result.match?.id, 'record-location', prompt);
  }
});

test('an unpublished field is not answered as a privacy question', () => {
  // Birthplace and income are not in the record: the bar says nothing rather
  // than reciting the privacy page (ADR 0005).
  const knowledge = generateKnowledge(content());
  for (const prompt of ['where were you born', 'how much do you earn']) {
    const result = answer(prompt, knowledge);
    assert.doesNotMatch(result.match?.id ?? '', /^privacy/, prompt);
  }
});

test('ordinary prose words are not privacy keywords', () => {
  // The privacy page contributes every word of its sentences as a candidate
  // keyword, so a word any sentence can use ("one", "like", "any", "value")
  // would answer unrelated prompts from the privacy page ("one more", "do you
  // like it"). Only words that name something on the page stay; a heading or
  // a bold label keeps its own words regardless.
  const knowledge = generateKnowledge(content());
  for (const prompt of [
    'one more',
    'do you like it',
    'any value',
    'each one',
    'such as',
    'what else',
    'never mind',
    'is that true',
    'new here',
    'is pau a person',
    'did you receive it',
    'i sent you a message',
    'reply to me',
    'is it fixed',
    'what does the server do',
    'do you have a list',
    'what is a web server',
  ]) {
    const result = answer(prompt, knowledge);
    assert.doesNotMatch(result.match?.id ?? '', /^privacy/, prompt);
  }
});

test('a profile or code question is not a privacy question', () => {
  // "link" and "source" are ordinary English in the privacy page's prose
  // ("link schemes", "checked against the source"), and the matcher also
  // credits a prefix hit: "linkedin" reached "link" and "linked", and "open
  // source" reached "source", so both answered with a privacy paragraph.
  const knowledge = generateKnowledge(content());
  for (const prompt of ['do you have linkedin', 'is this open source', 'source code', 'links']) {
    const result = answer(prompt, knowledge);
    assert.doesNotMatch(result.match?.id ?? '', /^privacy/, prompt);
  }
});

test('a URL is not a privacy keyword', () => {
  // The privacy page links to the hosts' policies and to Google's spam
  // policies. A URL's own words ("https", "com", "developers") name nothing
  // on the page: "developers" made "are you a developer" answer with the
  // search-engines paragraph instead of Pau's work.
  const knowledge = generateKnowledge(content());
  const keywords = knowledge.intents
    .filter((intent) => intent.id.startsWith('privacy-'))
    .flatMap((intent) => intent.keywords);
  for (const fragment of ['http', 'https', 'www', 'com', 'developers', 'essentials', 'spam-policies']) {
    assert.ok(!keywords.includes(fragment), fragment);
  }
  assert.doesNotMatch(answer('are you a developer', knowledge).match?.id ?? '', /^privacy/);
});

test('the privacy intents do not steal prompts other pages own', () => {
  // Words the rest of the site uses stay out of the privacy keywords, so a
  // project question, a link, or a page fact still reaches its own answer.
  const knowledge = generateKnowledge(content());
  for (const prompt of [
    'what is goal-loop',
    'tell me about model lab',
    'how do you choose models',
    'are you open to work',
    'are you looking for clients',
    'how do i reach you',
    'use dark mode',
    'tilt the page',
    'what time is it',
  ]) {
    const result = answer(prompt, knowledge);
    assert.doesNotMatch(result.match?.id ?? '', /^privacy/, prompt);
  }
});
