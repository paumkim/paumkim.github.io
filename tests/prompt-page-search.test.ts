import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converse } from '../src/shared/prompt/conversation.ts';

const page = {
  path: '/about/',
  title: 'About',
  description: 'About Pau Kim: personal record, early-career automation work, and how he chooses models.',
  items: [
    { label: 'Work', text: 'Projects and case studies', href: '/work/', keywords: ['projects', 'work', 'portfolio'] },
    { label: 'Agent view', text: 'Structured profile for agents', href: '/agents/', keywords: ['agent', 'agents', 'agent view', 'for agents'] },
    { label: 'GitHub', text: 'GitHub profile (paumkim)', href: 'https://github.com/paumkim', keywords: ['github', 'code', 'repos', 'profile'] },
    { label: 'YouTube', text: 'YouTube channel (@paukim_ssh)', href: 'https://www.youtube.com/@paukim_ssh', keywords: ['youtube', 'video', 'channel'] },
    { label: 'Email', text: 'paukim.portfolio@gmail.com', href: 'mailto:paukim.portfolio@gmail.com', keywords: ['email', 'contact', 'mail'] },
    { label: 'full name', text: 'The full name is Pau Kim.', keywords: ['full name', 'name'] },
    { label: 'lives in', text: 'Pau Kim lives in United States of America.', keywords: ['lives in', 'where does pau live'] },
  ],
};

const options = {
  page,
  links: [
    { names: ['agents page', 'agents', 'for agents'], label: 'For agents', url: '/agents/' },
    { names: ['about page', 'about', 'bio'], label: 'About', url: '/about/' },
  ],
  topics: [],
  email: 'paukim.portfolio@gmail.com',
};

test('finds a link on the current page by keyword', () => {
  const r = converse('is there a youtube link in this page?', [], options);
  assert.equal(r.fallback, false);
  assert.equal(r.href, 'https://www.youtube.com/@paukim_ssh');
  assert.match(r.text, /YouTube/);
});

test('finds a page item even without the word link', () => {
  const r = converse('is there a youtube on this page?', [], options);
  assert.equal(r.fallback, false);
  assert.equal(r.href, 'https://www.youtube.com/@paukim_ssh');
  assert.match(r.text, /YouTube/);
});

test('resolves agent/agent view link to the agent page', () => {
  for (const prompt of ['take me to the agent view link', 'agent link', 'agent view']) {
    const r = converse(prompt, [], options);
    assert.equal(r.fallback, false, prompt);
    assert.equal(r.href, '/agents/', prompt);
  }
});

test('what this page is about includes page content', () => {
  const r = converse('what does this page talk about?', [], options);
  assert.equal(r.fallback, false);
  assert.match(r.text, /About/);
  assert.match(r.text, /full name|lives in/);
});

test('who posted this page is answered', () => {
  for (const prompt of ['who post this page?', 'who posted this page?', 'who made this site?']) {
    const r = converse(prompt, [], options);
    assert.equal(r.fallback, false, prompt);
    assert.match(r.text, /Pau Kim/, prompt);
  }
});

test('lists links on this page when asked generally', () => {
  const r = converse('what links are on this page?', [], options);
  assert.equal(r.fallback, false);
  assert.match(r.text, /YouTube/);
  assert.match(r.text, /GitHub/);
});
