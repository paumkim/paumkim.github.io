/**
 * The script the assistant recites for a page: every fact the page states,
 * compiled at build time and answered in the browser.
 *
 * This is the automation system behind "how old is Pau Kim": nothing is
 * typed into a reply by hand. Each page compiles its own script from what it
 * publishes (the About page from content/record.json, the FAQ page from its
 * markdown), and the bar recites it. Add a fact to the content, and the
 * assistant knows it on the next build.
 *
 * The script is plain data: text for fixed facts, and a birth date for the
 * age, which is computed in the browser when the question is asked so it
 * stays right between deploys. Pure functions, testable in node.
 */

import { ageOn, formatBirthday } from '../dates.ts';
import { sections } from './knowledge.ts';
import { normalize } from './memory.ts';

/** One recited fact, as the page compiles it and the bar receives it. */
export interface ScriptLine {
  /** Stable id, e.g. "age". */
  id: string;
  /** Where it came from, e.g. "record". */
  origin: string;
  /** Phrases that name this fact in a prompt. */
  keywords: string[];
  /**
   * The text to recite. A birth date (YYYY-MM-DD) is special: the line is an
   * age, and its text is built from the date and the clock at ask time.
   */
  text: string;
  /** True when this line is the age: text is then the birth date. */
  age?: boolean;
  /** Published display name for a record-derived age line. */
  fullName?: string;
}

export interface PageScript {
  /** The page this script was compiled for, like "/about/". */
  path: string;
  /** Every fact the page states. */
  lines: ScriptLine[];
}

/** One fact from a record field: a keyword set and the text to recite. */
export function line(
  id: string,
  origin: string,
  keywords: string[],
  text: string,
): ScriptLine {
  return { id, origin, keywords, text };
}

/** The age line: the birth date in, the age out, at ask time. */
export function ageLine(bornOn: string): ScriptLine {
  return {
    id: 'age',
    origin: 'record',
    keywords: ['how old', 'age', 'birthday', 'born', 'birth', 'date of birth'],
    text: bornOn,
    age: true,
  };
}

/** The text of a line at `now`: an age line counts from its birth date. */
export function recite(entry: ScriptLine, now: Date): string {
  if (!entry.age) return entry.text;
  const fullName = entry.fullName ?? 'Pau Kim';
  return `${fullName} was born on ${formatBirthday(entry.text)} and is ${ageOn(entry.text, now)} years old.`;
}

/** Markdown to one plain sentence run: links keep their text, formatting goes. */
function plain(markdown: string): string {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * One fact per FAQ question, with the whole answer as the reply: the FAQ
 * page already carries its answers, so the bar recites them instead of
 * re-deriving them. The page's markdown is the script.
 */
export function faqLines(markdown: string): ScriptLine[] {
  return [...sections(markdown)].map(([question, answer], index) =>
    line(`faq-${index}`, 'faq', [question], plain(answer)),
  );
}

/** A score this low is a keyword coincidence, not a fact being asked for. */
const CONFIDENT = 2;

/**
 * The fact a prompt asks for, or null. Whole-word keyword hits score higher
 * than prefix hits, and the highest score wins, so "how old" beats "born"
 * when both match.
 */
export function matchScript(prompt: string, script: PageScript): ScriptLine | null {
  const text = normalize(prompt);
  const tokens = new Set(text.split(' ').filter(Boolean));
  let best: { line: ScriptLine; score: number } | null = null;
  for (const entry of script.lines) {
    let score = 0;
    for (const keyword of entry.keywords) {
      const phrase = normalize(keyword);
      if (!phrase) continue;
      if (phrase.includes(' ')) {
        if (` ${text} `.includes(` ${phrase} `)) score += phrase.split(' ').length + 1;
        continue;
      }
      if (tokens.has(phrase)) score += 2;
      else if (
        [...tokens].some(
          (token) =>
            Math.min(token.length, phrase.length) >= 3 &&
            (token.startsWith(phrase) || phrase.startsWith(token)),
        )
      ) {
        score += 1;
      }
    }
    if (score >= CONFIDENT && (!best || score > best.score)) best = { line: entry, score };
  }
  return best?.line ?? null;
}

/**
 * The fact a prompt asks for by the exact phrase the page authored, or null.
 *
 * A page writes its script from questions it already answers ("Who are you,
 * and what do you do?" on the FAQ). When the reader asks exactly that, the
 * page's line is the answer even if the prompt would otherwise split into
 * parts: each part is a thinner keyword match, not the page's own answer.
 */
export function exactScriptLine(prompt: string, script: PageScript): ScriptLine | null {
  const text = normalize(prompt);
  if (!text) return null;
  for (const entry of script.lines) {
    if (entry.keywords.some((keyword) => normalize(keyword) === text)) return entry;
  }
  return null;
}

