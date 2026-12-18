import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';
import { findLink } from '../src/shared/prompt/links.ts';
import { generated } from '../src/shared/prompt/generated-knowledge.ts';
import { nextTurn, toTurns } from '../src/shared/prompt/session.ts';
import type { PromptEntry, Turn } from '../src/shared/prompt/session.ts';

// Back-to-back conversation: each answer sees the turns before it, so a
// follow-up, a recall, or a link request resolves against the transcript.

// The dataset is generated from content/, so these tests exercise exactly
// what the built page ships.
const links = generated.links;

function transcript(...pairs: [string, string][]): Turn[] {
  return pairs.map(([prompt, reply], index) => ({ index, prompt, reply, fallback: false }));
}

test('the catalog lists a project repo, its page, and the personal links', () => {
  const labels = links.map((link) => link.label);
  assert.ok(labels.includes('goal-loop source'));
  assert.ok(labels.includes('goal-loop'));
  assert.ok(labels.includes('GitHub'));
  assert.ok(labels.includes('Email'));
});

test('a project without a repo still gets its page', () => {
  const modelLab = links.filter((link) => link.names.includes('model lab'));
  assert.equal(modelLab.length, 1);
  assert.equal(modelLab[0].url, '/work/model-lab/');
});

test('links are found by name, most specific first', () => {
  assert.equal(findLink('link to the goal-loop repo', links)?.url, 'https://github.com/paumkim/goal-loop');
  assert.equal(findLink('where is your github', links)?.url, 'https://github.com/paumkim');
  assert.equal(findLink('email please', links)?.url, 'mailto:paukim.portfolio@gmail.com');
});

test('a project slug names its link like the words in it', () => {
  // The slug is how the project is named in its URL: "model-lab" must find
  // the Model Lab page link, not fall through to a content answer.
  assert.equal(findLink('give me the model-lab link', links)?.url, '/work/model-lab/');
  assert.equal(findLink('give me the goal-loop link', links)?.url, '/work/goal-loop/');
  const result = converse('give me the model-lab link', [], { links });
  assert.equal(result.href, '/work/model-lab/');
});

test('a bare link request borrows the previous turn topic', () => {
  assert.equal(findLink('give me that link', links, 'Tell me about Model Lab')?.url, '/work/model-lab/');
  assert.equal(findLink('give me that link', links, 'nothing relevant'), null);
});

test('a first prompt is answered as before', () => {
  const result = converse('Who are you?', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim/);
});

test('a follow-up is answered in the context of the previous turn', () => {
  const history = transcript(['How do you choose models?', 'Script first, then cheap.']);
  const result = converse('tell me more', history, { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /cheap|script first/i);
});

test('recall answers from the transcript', () => {
  const history = transcript(
    ['Who are you?', 'Pau Kim.'],
    ['What is goal-loop?', 'A workspace generator.'],
  );
  const recap = converse('What have I asked you before?', history, { links });
  assert.match(recap.text, /2 things/);
  assert.match(recap.text, /Who are you\?/);

  const second = converse('what was my second question?', history, { links });
  assert.match(second.text, /What is goal-loop\?/);

  // The recap's own suggestion ("question 2") picks the same turn back up.
  const numbered = converse('question 2', history, { links });
  assert.equal(numbered.fallback, false);
  assert.match(numbered.text, /What is goal-loop\?/);
});

test('repeat replays the last exchange', () => {
  const history = transcript(['Who are you?', 'Pau Kim.']);
  const result = converse('say that again', history, { links });
  assert.match(result.text, /Who are you\?/);
  assert.match(result.text, /Pau Kim\./);
});

test('a repeat with nothing to repeat says so instead of answering a word', () => {
  for (const prompt of [
    'say that again',
    'repeat that',
    'come again',
    'one more time',
    'what did you mean',
  ]) {
    const result = converse(prompt, [], generated);
    assert.equal(result.fallback, false);
    assert.match(result.text, /nothing to repeat yet/i);
  }
  // A recall phrasing is still a recall: nothing earlier, said honestly.
  const recall = converse('what did you say', [], generated);
  assert.match(recall.text, /first thing you have asked me/i);
});

test('an ordinal recall with no such turn says how many there are', () => {
  const none = converse('what was my second question', [], generated);
  assert.equal(none.fallback, false);
  assert.match(none.text, /not asked me anything yet/i);

  const history = transcript(['Who are you?', 'Pau Kim.']);
  const beyond = converse('question 3', history, generated);
  assert.equal(beyond.fallback, false);
  assert.match(beyond.text, /1 earlier question/);
});

test('a link request returns the link it names', () => {
  const page = converse('give me the goal-loop link', [], { links });
  assert.equal(page.href, '/work/goal-loop/');
  assert.match(page.text, /goal-loop \(the project page here\)/);

  const repo = converse('where is the goal-loop repo?', [], { links });
  assert.equal(repo.href, 'https://github.com/paumkim/goal-loop');
  assert.match(repo.text, /goal-loop source/);
});

test('showing or giving a named page returns its link', () => {
  // The same page catalog "open the FAQ" reaches, by the idioms a reader
  // actually types: the named page, not the verb, decides the answer.
  for (const [prompt, href] of [
    ['show me the FAQ', '/faq/'],
    ['give me the privacy page', '/privacy/'],
    ['show me your GitHub', 'https://github.com/paumkim'],
    ['open your notes', '/notes/'],
  ] as const) {
    const linked = converse(prompt, [], { links });
    assert.equal(linked.href, href, prompt);
    assert.match(linked.text, /Here it is/, prompt);
  }

  // Without a page name the opener is just a verb: the content answer stays.
  const example = converse('show me an example', [], generated);
  assert.equal(example.href, undefined);
  assert.match(example.text, /goal-loop/);
});

test('a link request that names something keeps its own words', () => {
  // A named request must not borrow an earlier turn's topic: after a
  // goal-loop turn, "where is my data stored" is still not a goal-loop link.
  const history = transcript(['Tell me about goal-loop', 'A workspace generator.']);
  const named = converse('where is my data stored', history, generated);
  assert.equal(named.href, undefined);
  assert.doesNotMatch(named.text, /goal-loop/);

  // A bare request still borrows it.
  const bare = converse('give me that link', history, { links, topics: generated.topics });
  assert.equal(bare.href, '/work/goal-loop/');
});

test('turns group a prompt with its answer and number the next one', () => {
  const entries: PromptEntry[] = [
    { role: 'prompt', text: 'one', turn: 0 },
    { role: 'reply', text: 'answer one', turn: 0 },
    { role: 'prompt', text: 'two', turn: 1 },
    { role: 'fallback', text: 'no match', turn: 1 },
    { role: 'mail', text: 'Email this prompt →', href: 'mailto:x@example.com', turn: 1 },
  ];

  const turns = toTurns(entries);
  assert.equal(turns.length, 2);
  assert.deepEqual(turns[1], {
    index: 1,
    prompt: 'two',
    reply: 'no match',
    fallback: true,
  });
  assert.equal(nextTurn(entries), 2);
});

test('old transcripts without turn numbers still group', () => {
  const entries: PromptEntry[] = [
    { role: 'prompt', text: 'one' },
    { role: 'reply', text: 'answer one' },
    { role: 'prompt', text: 'two' },
  ];
  const turns = toTurns(entries);
  assert.deepEqual(turns.map((turn) => turn.prompt), ['one', 'two']);
  assert.equal(turns[1].reply, '');
});

test('old transcripts without turn numbers keep their place when the next prompt is added', () => {
  const first: PromptEntry[] = [
    { role: 'prompt', text: 'one' },
    { role: 'reply', text: 'answer one' },
  ];
  const secondTurn = nextTurn(first);
  assert.equal(secondTurn, 1);

  const entries: PromptEntry[] = [
    ...first,
    { role: 'prompt', text: 'two', turn: secondTurn },
    { role: 'reply', text: 'answer two', turn: secondTurn },
  ];
  assert.deepEqual(toTurns(entries).map((turn) => turn.prompt), ['one', 'two']);
  assert.equal(nextTurn(entries), 2);
});

test('a multi-part question is answered part by part', () => {
  const result = converse('who are you and how do I reach you', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /Pau Kim/);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
  assert.ok(result.steps.some((step) => step.title === 'Answered each part'));
});

test('a multi-part question is not padded with a part that matched nothing', () => {
  const result = converse('what is X and why', [], { links });
  assert.equal(result.fallback, true);
  assert.ok(!result.steps.some((step) => step.title === 'Answered each part'));
});

test('two calculations in one prompt are both answered', () => {
  const result = converse('what is 2+2 and 3+3', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /3 \+ 3 = 6/);
});

test('the one part that matched still answers when the rest matches nothing', () => {
  const result = converse('2+2 and xyzzy', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.ok(
    result.steps.some((step) => step.title === 'Answered the one part that matched'),
  );
});

test('a single matched part keeps its tool when the rest matches nothing', () => {
  const result = converse('reset and xyzzy', [], { links });
  assert.equal(result.fallback, false);
  assert.deepEqual(result.tool, { name: 'play', effect: 'reset' });
  assert.match(result.text, /Straightened the page/);
});

test('word-form arithmetic in a multi-part prompt keeps each sum whole', () => {
  const result = converse('what is 2 plus 2 and 3 plus 3', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /3 \+ 3 = 6/);
});

test('a word-form sum next to another question is not broken into fragments', () => {
  const result = converse('what is 2 plus 2 and what time is it', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /It is /);
});

test('scale-word conjunctions stay inside compound calculations', () => {
  const result = converse('one thousand and one plus 1 and 2 plus 2', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /1001 \+ 1 = 1,002/);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.doesNotMatch(result.text, /1 \+ 1 = 2/);
});

test('a steps request inside a multi-part prompt keeps its working', () => {
  const result = converse('what is 2+2 step by step and what is 3+3', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2/);
  assert.match(result.text, /= 4/);
  assert.match(result.text, /3 \+ 3 = 6/);
});

test('a theme request inside a multi-part prompt is applied, not searched', () => {
  const result = converse('use dark mode and who are you', [], { links });
  assert.deepEqual(result.tool, { name: 'theme', theme: 'dark' });
  assert.match(result.text, /Switched to dark mode/);
  assert.match(result.text, /Pau Kim/);
  assert.doesNotMatch(result.text, /Many models tested/);
});

test('a theme request that changes nothing says so, and still answers the rest', () => {
  const result = converse('use dark mode and who are you', [], { links, theme: 'dark' });
  assert.deepEqual(result.tool, { name: 'theme', theme: 'dark' });
  assert.match(result.text, /already dark mode/);
  assert.match(result.text, /Pau Kim/);
});

test('a page play inside a multi-part prompt still plays', () => {
  const result = converse('tilt and who are you', [], { links });
  assert.deepEqual(result.tool, { name: 'play', effect: 'tilt' });
  assert.match(result.text, /Tilted the page/);
  assert.match(result.text, /Pau Kim/);
});

test('one tool per reply: a second request is told how instead of claimed', () => {
  const result = converse('use dark mode and use light mode', [], { links });
  assert.deepEqual(result.tool, { name: 'theme', theme: 'dark' });
  assert.match(result.text, /Switched to dark mode/);
  assert.match(result.text, /toggle in the header/);
  assert.doesNotMatch(result.text, /Switched to light mode/);
});

test('a theme part after a switch reads the new mode, not the one being left', () => {
  const result = converse('use dark mode and what is the theme', [], { links });
  assert.deepEqual(result.tool, { name: 'theme', theme: 'dark' });
  assert.match(result.text, /Switched to dark mode/);
  assert.match(result.text, /This page is in dark mode right now/);
  assert.doesNotMatch(result.text, /This page is in light mode right now/);
});

test('a theme mention before the request still reads the mode on at ask time', () => {
  const result = converse('what is the theme and use dark mode', [], { links, theme: 'light' });
  assert.deepEqual(result.tool, { name: 'theme', theme: 'dark' });
  assert.match(result.text, /This page is in light mode right now/);
  assert.match(result.text, /Switched to dark mode/);
});

test('a theme mention in a multi-part prompt gets guidance, not a keyword coincidence', () => {
  const result = converse('what is dark mode and who are you', [], { links });
  assert.equal(result.tool, undefined);
  assert.match(result.text, /toggle in the header/);
  assert.match(result.text, /Pau Kim/);
  assert.doesNotMatch(result.text, /Many models tested/);
});

test('a clear part never clears in the middle of a multi-part answer', () => {
  const result = converse('clear and who are you', [], { links });
  assert.equal(result.tool, undefined);
  assert.match(result.text, /Pau Kim/);
  assert.doesNotMatch(result.text, /cookies/);
});

test('one answered part keeps its answer over a thin whole-prompt match', () => {
  const result = converse('2+2 and clear', [], generated);
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.doesNotMatch(result.text, /cookies/);
  assert.equal(result.tool, undefined);
});

test('one answered part keeps its tool over a mere mention of the theme or a play', () => {
  const theme = converse('dark mode and clear', [], generated);
  assert.deepEqual(theme.tool, { name: 'theme', theme: 'dark' });
  assert.match(theme.text, /Switched to dark mode/);
  const play = converse('tilt and clear', [], generated);
  assert.deepEqual(play.tool, { name: 'play', effect: 'tilt' });
});

test('a link request inside a multi-part prompt hands back the link', () => {
  const result = converse('2+2 and give me the goal-loop link', [], { links });
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /Here it is: goal-loop/);
  assert.equal(result.href, '/work/goal-loop/');
});

test('a link part is not answered by a keyword coincidence from the site content', () => {
  const options = { links, topics: generated.topics, intents: generated.intents };
  const result = converse('2+2 and give me that link', [], options);
  assert.equal(result.fallback, false);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /I do not have a link for that/);
  assert.equal(result.href, undefined);
  assert.doesNotMatch(result.text, /robots\.txt/);
});

test('a bare link part borrows the previous turn topic', () => {
  const history = transcript(['Tell me about Model Lab', 'Model Lab is my project.']);
  const result = converse('2+2 and give me that link', history, { links });
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /Model Lab/);
  assert.equal(result.href, '/work/model-lab/');
});

test('a named link part that finds no link still gets a clear content answer', () => {
  const options = { links, topics: generated.topics, intents: generated.intents };
  const result = converse('2+2 and where is my data stored', [], options);
  assert.match(result.text, /2 \+ 2 = 4/);
  assert.match(result.text, /no cookies/);
});

test('the same prompt again is answered another way when it can be', () => {
  const first = converse('who are you', [], { links });
  const history: Turn[] = [
    { index: 0, prompt: 'who are you', reply: first.text, fallback: false },
  ];
  const again = converse('who are you', history, { links });
  assert.match(again.text, /^More on that: /);
  assert.notEqual(again.text, first.text);
});

test('a repeated prompt still varies when the first answer was decorated', () => {
  const options = { links, topics: generated.topics, intents: generated.intents };
  const first = converse('this site', [], options);
  const again = converse(
    'this site',
    [{ index: 0, prompt: 'this site', reply: first.text, fallback: false }],
    options,
  );
  assert.match(again.text, /^More on that: /);
  assert.ok(!first.text.includes(again.text.replace(/^More on that: /, '')));
});

test('a repeated prompt with nothing new does not promise more', () => {
  const options = { links, topics: generated.topics, intents: generated.intents };
  const first = converse('model lab', [], options);
  const again = converse(
    'model lab',
    [{ index: 0, prompt: 'model lab', reply: first.text, fallback: false }],
    options,
  );
  assert.doesNotMatch(again.text, /^(?:More on that|On the same subject): /);
});

test('that link still resolves to the last real topic after an unrelated turn', () => {
  const history = transcript(
    ['Tell me about goal-loop', 'A workspace generator.'],
    ['what time is it', 'It is noon.'],
  );
  const result = converse('give me that link', history, { links, topics: generated.topics });
  assert.equal(result.href, '/work/goal-loop/');
});

test('that link still resolves to a hyphenated project slug after an unrelated turn', () => {
  const history = transcript(
    ['Tell me about model-lab', 'Many models tested.'],
    ['what time is it', 'It is noon.'],
  );
  const result = converse('give me that link', history, { links, topics: generated.topics });
  assert.equal(result.fallback, false);
  assert.equal(result.href, '/work/model-lab/');
});

test('a reply after a fallback is framed from the transcript', () => {
  const history: Turn[] = [{ index: 0, prompt: 'zzz', reply: 'No match.', fallback: true }];
  const result = converse('who are you', history, { links });
  assert.match(result.text, /^(?:That one I can answer|This one I can): (?:I am )?Pau Kim/);
  assert.ok(result.steps.some((step) => step.title === 'Assembled the reply'));
  assert.equal(converse('who are you', history, { links }).text, result.text);
  assert.notEqual(converse('who are you', [], { links }).text, result.text);
});

test('clear empties the conversation instead of answering about it', () => {
  const result = converse('clear', [], generated);
  assert.deepEqual(result.tool, { name: 'clear' });
  assert.doesNotMatch(result.text, /cookies/);
});

test('clear cookies is still a privacy question', () => {
  const result = converse('clear cookies', [], generated);
  assert.notDeepEqual(result.tool, { name: 'clear' });
  // The fallback echoes the prompt, so /cookies/ alone would pass on it.
  assert.equal(result.fallback, false);
  assert.match(result.match?.id ?? '', /^privacy/);
  assert.match(result.text, /no cookies/i);
});

test('a one-letter typo still reaches the answer', () => {
  const result = converse('give me emain', [], generated);
  assert.equal(result.fallback, false);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('a theme word with on or off is guidance, not a fallback', () => {
  const result = converse('light off', [], generated);
  assert.equal(result.fallback, false);
  assert.match(result.text, /switch it with the toggle/);
});

test('a repeated unknown prompt says the answer has not changed', () => {
  const first = converse('zzz qqq', [], generated);
  assert.equal(first.fallback, true);
  const history: Turn[] = [
    { index: 0, prompt: 'zzz qqq', reply: first.text, fallback: true },
  ];
  const again = converse('zzz qqq', history, generated);
  assert.match(again.text, /^Still nothing/);
  assert.notEqual(again.text, first.text);
});

test('a link request with nothing to point at falls back to email', () => {
  const result = converse('give me that link', [], { links });
  assert.equal(result.fallback, true);
  assert.match(result.text, /paukim\.portfolio@gmail\.com/);
});

test('a named link request is not hijacked by an earlier topic', () => {
  // Two turns of goal-loop history: the named privacy question must still
  // keep its own words instead of borrowing the earlier project topic.
  const history = transcript(
    ['Tell me about goal-loop', 'A workspace generator.'],
    ['Where is its repo?', 'https://github.com/paumkim/goal-loop'],
  );
  const named = converse('where is my data stored', history, generated);
  assert.equal(named.href, undefined);
  assert.match(named.text, /cookies|inbox|theme/i);
  assert.doesNotMatch(named.text, /goal-loop/);
});

test('a named link request with no link falls through to the answer', () => {
  // "where is my data stored" is a question, not a missing link: the privacy
  // answer is better than "I do not have a link for that".
  const result = converse('where is my data stored', [], generated);
  assert.equal(result.fallback, false);
  assert.equal(result.href, undefined);
  assert.match(result.text, /cookies|inbox|theme/i);

  // A name the site has nothing on still gets the honest missing-link reply.
  const unknown = converse('where is the flux capacitor', [], generated);
  assert.equal(unknown.fallback, true);
  assert.match(unknown.text, /do not have a link/);
});

test('a hosting question falls through to the hosting answer', () => {
  // "hosted" is the privacy page's own word for what happens to the site:
  // the named request is a question, not a missing link.
  const result = converse('where is the site hosted', [], generated);
  assert.equal(result.fallback, false);
  assert.match(result.text, /hosted on Cloudflare Workers/);
  assert.match(result.text, /GitHub Pages as the fallback/);
});

test('a deploy question is a hosting question, not a missing link', () => {
  // "where is" opens link handling, but "deployed" asks where the site runs:
  // the this-site answer names both hosts and must not be lost to the
  // missing-link reply.
  const result = converse('where is the site deployed', [], generated);
  assert.equal(result.fallback, false);
  assert.doesNotMatch(result.text, /do not have a link/);
  assert.match(result.text, /Cloudflare Workers/);
  assert.match(result.text, /GitHub Pages as the fallback/);
});
