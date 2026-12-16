import type { APIRoute } from 'astro';
import { getNotes, notesFeed } from '../../features/notes';

// Notes as RSS 2.0, built from the same collection the pages read, so the
// feed never drifts from what is published. Hand-rolled: no dependency.
export const GET: APIRoute = async ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const origin = (site ?? new URL('https://paumkim.github.io')).href.replace(/\/$/, '');
  const url = (path: string) => `${origin}${base}${path}`;

  const notes = await getNotes();
  const body = notesFeed(notes, { url, self: url('/notes/rss.xml') });

  return new Response(body, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
