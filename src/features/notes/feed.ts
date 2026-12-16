/** The note fields a feed item needs: identity, date, title, summary. */
export interface FeedNote {
  id: string;
  data: { title: string; date: string; summary?: string };
}

/** XML text with the five characters that can break a document escaped. */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * The Notes RSS 2.0 document: one item per published note, in the order
 * given, with absolute links from `url`. Pure, so the route stays thin and
 * the XML is pinned by a test.
 */
export function notesFeed(
  notes: FeedNote[],
  options: { url: (path: string) => string; self: string },
): string {
  const { url, self } = options;
  const items = notes
    .map((note) => {
      const link = url(`/notes/${note.id}/`);
      const summary = note.data.summary ?? note.data.title;
      return [
        '    <item>',
        `      <title>${escapeXml(note.data.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${new Date(`${note.data.date}T00:00:00Z`).toUTCString()}</pubDate>`,
        `      <description>${escapeXml(summary)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Pau Kim — Notes</title>',
    `    <link>${escapeXml(url('/notes/'))}</link>`,
    '    <description>Short learnings, ideas and plans by Pau Kim, tagged TIL, Idea or Plan.</description>',
    '    <language>en</language>',
    `    <atom:link href="${escapeXml(self)}" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
