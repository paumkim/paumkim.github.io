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

import { normalize } from './memory.ts';

export interface PageContext {
  /** Site path, like "/about/". */
  path: string;
  /** Short page title, like "About". */
  title: string;
  /** The page's own description. */
  description: string;
}

export interface TimeContext {
  /** The prompt, so a question about another city is answered honestly. */
  prompt?: string;
  /** IANA time zone; defaults to this device's own. */
  timeZone?: string;
}

const HERE =
  /\bthis page\b|\bthe current page\b|\b(?:what|which) page (?:am i|is this|are we) on\b|\b(?:what|which) page is (?:this|it)\b|\bwhere am i\b|\bwhat can i (?:find|do|read) here\b|\bdescribe (?:this|the) page\b|^what(?: s| is) (?:on )?(?:this|here)$/;

const TIME =
  /\b(?:what time is it|what(?: s| is)? (?:the )?(?:local )?time(?! complexity)|current time|time now|what(?: s| is)? (?:today s?|the) date|what date is it|what day is (?:it|today)|today s date)\b/;

/** The tail of "what time is it in Tokyo": a place the clock cannot know. */
const PLACE = /\b(?:in|at) ([a-z][a-z .-]{1,30})$/;

/** True when the prompt asks about the page the reader is on. */
export function isHereQuestion(prompt: string): boolean {
  return HERE.test(normalize(prompt));
}

/** True when the prompt asks for the time or the date. */
export function isTimeQuestion(prompt: string): boolean {
  return TIME.test(normalize(prompt));
}

function pageLabel(page: PageContext): string {
  return page.path === '/' || page.path === '' ? 'the home page' : `the “${page.title}” page`;
}

/** What the reader is looking at, from the page the bar was rendered on. */
export function hereAnswer(page: PageContext): string {
  const path = page.path === '' ? '/' : page.path;
  return `You are on ${pageLabel(page)} (${path}). ${page.description} Ask me about anything on it, or name a project for its link.`;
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
    place && !/^(?:a|an|the|this|that)\b/.test(place)
      ? place.charAt(0).toUpperCase() + place.slice(1)
      : undefined;
  const known =
    !named || zone.toLowerCase().replace(/[_/]/g, ' ').includes(named.toLowerCase().split(' ')[0]);
  const prefix = known ? '' : `I only know this device's clock, not ${named}'s, so: `;

  return `${prefix}It is ${stamp}, from this device's clock. Nothing is sent anywhere to check it.`;
}
