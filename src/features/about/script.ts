/**
 * The About page's script for the Prompt bar: every fact the Personal record
 * publishes, compiled from content/record.json at build time.
 *
 * This is what makes "how old is Pau Kim" answerable without typing anything
 * into a reply: the record is the source, and a fact is recited exactly when
 * it is published. A field that is left out of the record (see ADR 0005)
 * produces no line, so the assistant never recites what the page does not say.
 */

import type { ScriptLine } from '../../shared/prompt/page-script.ts';
import { recordAgeLine } from '../../shared/prompt/record-script.ts';
import { incomeEntryLines } from './income-script.ts';
import {
  formatMoney,
  summarizeIncome,
  type IncomeEntry,
} from './record.ts';

/** The Personal record as the About page reads it. */
export interface PersonalRecord {
  fullName: string;
  bornOn?: string;
  bornIn?: string;
  livesIn: string;
  family?: string[];
  siblings?: number | null;
  marriage?: string | null;
  children?: string | null;
  income?: IncomeEntry[];
}

/** A listed field as text, or null when the record leaves it out. */
function listed(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  return String(value);
}

/**
 * Every fact the record states, as script lines. Only what is listed becomes
 * a fact: an absent field is not answered, never guessed.
 */
export function recordLines(record: PersonalRecord): ScriptLine[] {
  const lines: ScriptLine[] = [];

  // The age is always answerable: counted from the birth date when the
  // record publishes one, and said to be unpublished when it does not.
  // Never a guessed number.
  lines.push(
    record.bornOn
      ? recordAgeLine(record.bornOn, record.fullName)
      : {
          id: 'age',
          origin: 'record',
          keywords: ['how old', 'age', 'birthday', 'born', 'birth', 'date of birth'],
          text: 'The Personal record does not publish a birth date, so I cannot say an age. Only what the page lists is public.',
        },
  );

  if (record.bornIn) {
    lines.push({
      id: 'born-in',
      origin: 'record',
      keywords: ['where was he born', 'where is he from', 'born in', 'birthplace', 'hometown'],
      text: `${record.fullName} was born in ${record.bornIn}.`,
    });
  }

  const name = record.fullName.trim();
  const names = [...new Set([name, name.split(/\s+/)[0]])].filter(Boolean);
  lines.push({
    id: 'lives-in',
    origin: 'record',
    // "live" alone is too weak: "is the site live" is a status question, not
    // a residence one. A bare "where does" would also capture project questions
    // such as "where does goal-loop live?", so keep the named location asks explicit.
    keywords: [
      'where does he live',
      'where do you live',
      ...names.map((name) => `where does ${name} live`),
      'live in',
      'lives in',
      'located',
      'country',
    ],
    text: `${record.fullName} lives in ${record.livesIn}.`,
  });

  if (record.fullName) {
    lines.push({
      id: 'name',
      origin: 'record',
      keywords: ['full name', 'what is his name', 'what is your name', 'named'],
      text: `The full name is ${record.fullName}.`,
    });
  }

  const family: string[] = [];
  if (record.family && record.family.length > 0) family.push(`parents ${record.family.join(' and ')}`);
  const siblings = listed(record.siblings);
  if (siblings) family.push(`${siblings} siblings`);
  const marriage = listed(record.marriage);
  if (marriage) family.push(`marriage: ${marriage}`);
  const children = listed(record.children);
  if (children) family.push(`children: ${children}`);
  if (family.length > 0) {
    lines.push({
      id: 'family',
      origin: 'record',
      keywords: ['family', 'siblings', 'brothers', 'sisters', 'parents', 'married', 'children', 'kids'],
      text: `From the Personal record: ${family.join('; ')}.`,
    });
  }

  const entries = record.income ?? [];
  const income = summarizeIncome(entries);
  if (!income.empty) {
    const parts = [
      ...income.recurring.map(
        (total) =>
          `≈ ${formatMoney(total.annual, total.currency)} a year · ≈ ${formatMoney(total.monthly, total.currency)} a month`,
      ),
      ...income.projects.map(
        (total) => `${formatMoney(total.total, total.currency)} from projects`,
      ),
    ];
    lines.push({
      id: 'income',
      origin: 'record',
      keywords: ['income', 'salary', 'earn', 'make money', 'how much does he make', 'paid'],
      text: `From the income ledger: ${parts.join('; ')}.`,
    });
    lines.push(...incomeEntryLines(entries));
  }

  return lines;
}
