/**
 * Page context and local time for the Prompt bar: what the reader is looking
 * at right now, and what the device's clock says.
 *
 * The page is passed in by the layout that renders the bar, so "what is this
 * page about?" resolves exactly on every page instead of being guessed from
 * keywords. The time is formatted from the browser's own clock: nothing is
 * sent anywhere, and no location is requested. Pure functions over a Date,
 * so the tests pin the output.
 */

import { normalize, slugWords } from './memory.ts';

export interface PageItem {
  /** Short name shown to the reader (heading, link label, fact name). */
  label: string;
  /** Searchable text for this item. */
  text: string;
  /** A link, when this item points somewhere. */
  href?: string;
  /** Extra names/keywords that should find this item. */
  keywords?: string[];
}

export interface PageContext {
  /** Site path, like "/about/". */
  path: string;
  /** Short page title, like "About". */
  title: string;
  /** The page's own description. */
  description: string;
  /** What is on this page: headings, links, facts, sections. */
  items?: PageItem[];
}

export interface TimeContext {
  /** The prompt, so a question about another city is answered honestly. */
  prompt?: string;
  /** IANA time zone; defaults to this device's own. */
  timeZone?: string;
}

const HERE =
  /\b(?:what|which) page (?:am i|is this|are we) on\b|\b(?:what|which) page is (?:this|it)\b|\bwhere am i\b|\bwhat can i (?:find|do|read) here\b|\b(?:describe|summarize|summary of) (?:this|the|current) page\b|^what(?: s| is) (?:on )?(?:this|here)$|\b(?:what is|what s|what does|what s on|what is on|tell me about|about) (?:this|the|current) page\b|\b(?:this|the|current) page (?:is )?(?:about|for)\b|\bwhat(?: s| is) (?:this|the|current) page (?:about|for)?\b/;

// A birth date belongs to the Personal record's Page script, not the
// reader's Local time. Keep "date of birth" out of the clock matcher so the
// page script can answer it when the record publishes that fact.
const TIME =
  /\b(?:what time is it|what(?: s| is)? (?:the )?(?:local )?time(?! complexity)|current time|time now|what(?: s| is)? (?:today s?|the) date(?!\s+of\s+birth\b)|what date is it|what day is (?:it|today)|today s date)\b/;

/** The tail of "what time is it in Tokyo": a place the clock cannot know. */
const PLACE = /\b(?:in|at) ([a-z][a-z .-]{1,30})$/;

// Articles can belong to a place name ("The Hague"), but not to these
// non-place time phrases ("in the morning").
const NON_PLACE = /^(?:a|an|this|that)\b|^the (?:morning|afternoon|evening|night)\b/;

/** True when the prompt asks about the page the reader is on. */
export function isHereQuestion(prompt: string): boolean {
  return HERE.test(normalize(prompt));
}

/** True when the prompt asks for the time or the date. */
export function isTimeQuestion(prompt: string): boolean {
  return TIME.test(normalize(prompt));
}

/** True when the prompt refers to the current page/site (a page-scoped question). */
export function mentionsPage(prompt: string): boolean {
  return /\b(?:this|the|current) page\b|\b(?:on|in) this (?:page|site|website)\b|\b(?:on|in) the (?:page|site|website)\b/.test(
    normalize(prompt),
  );
}

const PAGE_STOP = new Set([
  'a','an','the','is','are','was','were','do','does','did','in','on','of','to','for','and','or',
  'this','that','it','its','me','my','you','your','i','we','us','can','could','would','should',
  'have','has','had','be','been','what','which','who','where','when','how','why','there','any',
  'some','about','page','here','find','show','tell','give','link','url','go','take','see','open',
  'get','want','need','look','looking','search','please',
]);

/** Find page items that match words in the prompt (deterministic keyword search). */
export function findOnPage(prompt: string, page: PageContext, limit = 3): PageItem[] {
  const items = page.items ?? [];
  if (items.length === 0) return [];
  const needles = normalize(prompt)
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !PAGE_STOP.has(w));
  if (needles.length === 0) return [];
  const scored = items.map((item) => {
    const hay = normalize(`${item.label} ${item.text} ${(item.keywords ?? []).join(' ')} ${item.href ?? ''}`);
    let score = 0;
    for (const needle of needles) {
      if (hay.includes(needle)) score += needle.length >= 4 ? 2 : 1;
    }
    const label = normalize(item.label);
    if (label && needles.some((n) => label === n || label.includes(n) || n.includes(label))) score += 2;
    // Content on this page outranks a site-wide link that merely appears in
    // the layout: "is there a YouTube link here" should prefer the page's own
    // mention over the footer link when both match. The bonus only applies to
    // an item that already matched, so it cannot make every fact a hit.
    if (score > 0 && !item.href) score += 1;
    return { item, score };
  });
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

function pageLabel(page: PageContext): string {
  return page.path === '/' || page.path === '' ? 'the home page' : `the “${page.title}” page`;
}

function pageSummary(page: PageContext): string {
  const items = (page.items ?? []).filter((item) => !item.href);
  const labels = [...new Set(items.map((item) => item.label).filter((label) => label && label !== page.title))].slice(0, 6);
  if (labels.length === 0) return '';
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')}, and ${labels.at(-1)}`;
  return ` On this page: ${list}.`;
}

/** What the reader is looking at, from the page the bar was rendered on. */
export function hereAnswer(page: PageContext): string {
  const path = page.path === '' ? '/' : page.path;
  return `You are on ${pageLabel(page)} (${path}). ${page.description}${pageSummary(page)} Ask me about anything on it.`;
}

/**
 * The local time, stated as the device's clock: formatted, never fetched.
 * When the prompt names a city the clock cannot resolve, it says so instead
 * of passing this device's zone off as that city's.
 */
export function timeAnswer(now: Date, context: TimeContext = {}): string {
  const zone = context.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const stamp = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: zone,
    timeZoneName: 'short',
  }).format(now);

  const place = normalize(context.prompt ?? '').match(PLACE)?.[1];
  const named =
    place && !NON_PLACE.test(place)
      ? place.replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
      : undefined;
  const zonePlace = slugWords(zone.split('/').at(-1) ?? '');
  const known = !named || slugWords(named) === zonePlace;
  const prefix = known ? '' : `I only know this device's clock, not ${named}'s, so: `;

  return `${prefix}It is ${stamp}, from this device's clock. Nothing is sent anywhere to check it.`;
}
