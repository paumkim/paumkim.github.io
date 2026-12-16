import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escapeXml, notesFeed } from '../src/features/notes/feed.ts';

// The feed is generated XML, so the tests pin the document shape, the
// escaping, and the two places that make it reachable: the route and the
// <link rel="alternate"> in the layout.

const note = (id: string, date: string, title: string, summary?: string) => ({
  id,
  data: { date, title, summary },
});

test('escapeXml escapes the five XML special characters', () => {
  assert.equal(
    escapeXml(`a & b < c > d " e ' f`),
    'a &amp; b &lt; c &gt; d &quot; e &apos; f',
  );
});

test('the feed is RSS 2.0 with one dated item per note', () => {
  const xml = notesFeed(
    [
      note('newer', '2026-12-16', 'Newer & better', 'A summary'),
      note('older', '2026-12-15', 'Older'),
    ],
    {
      url: (path) => `https://example.com${path}`,
      self: 'https://example.com/notes/rss.xml',
    },
  );

  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0"/);
  assert.match(
    xml,
    /<atom:link href="https:\/\/example\.com\/notes\/rss\.xml" rel="self" type="application\/rss\+xml" \/>/,
  );
  assert.match(xml, /<link>https:\/\/example\.com\/notes\/<\/link>/);
  assert.match(xml, /<link>https:\/\/example\.com\/notes\/newer\/<\/link>/);
  assert.match(xml, /<title>Newer &amp; better<\/title>/);
  assert.match(xml, /<description>A summary<\/description>/);
  // No summary: the title is the description, never an empty tag.
  assert.match(xml, /<description>Older<\/description>/);
  assert.match(xml, /<pubDate>Wed, 16 Dec 2026 00:00:00 GMT<\/pubDate>/);
  assert.equal((xml.match(/<item>/g) ?? []).length, 2);
});

test('the route builds the feed from the notes collection', () => {
  const route = readFileSync('src/pages/notes/rss.xml.ts', 'utf8');
  assert.match(route, /getNotes\(\)/);
  assert.match(route, /notesFeed\(/);
  assert.match(route, /application\/rss\+xml/);
});

test('the layout links the feed and opens with a skip link', () => {
  const base = readFileSync('src/shared/layout/Base.astro', 'utf8');
  assert.match(base, /rel="alternate"/);
  assert.match(base, /href=\{href\('\/notes\/rss\.xml'\)\}/);
  assert.match(base, /class="skip-link" href="#main"/);
  assert.match(base, /<main id="main" tabindex="-1">/);
});
