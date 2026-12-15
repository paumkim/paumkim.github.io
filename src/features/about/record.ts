/**
 * Pure derivations for the About page's Personal record.
 *
 * The age is computed from the birth date, and the income totals are summed
 * from ledger entries instead of being typed by hand. This module imports no
 * Astro code so node --test can load it directly.
 */

export type IncomeCadence = 'day' | 'week' | 'month' | 'year';

export interface IncomeEntry {
  source: string;
  amount: number;
  currency: string;
  cadence: IncomeCadence;
}

export interface IncomeTotal {
  currency: string;
  annual: number;
  monthly: number;
}

export interface IncomeSummary {
  /** True when the ledger has no entries: no income at the moment. */
  empty: boolean;
  totals: IncomeTotal[];
}

const DAYS_PER_YEAR = 365;
const WEEKS_PER_YEAR = 52;
const MONTHS_PER_YEAR = 12;

const CADENCE_FACTOR: Record<IncomeCadence, number> = {
  day: DAYS_PER_YEAR,
  week: WEEKS_PER_YEAR,
  month: MONTHS_PER_YEAR,
  year: 1,
};

const splitDate = (date: string): [number, number, number] => {
  const [year, month, day] = date.split('-').map(Number);
  return [year, month, day];
};

/** Whole years from the birth date to `on`, by calendar date. */
export function ageOn(bornOn: string, on: Date): number {
  const [year, month, day] = splitDate(bornOn);
  const age = on.getFullYear() - year;
  const beforeBirthday =
    on.getMonth() + 1 < month ||
    (on.getMonth() + 1 === month && on.getDate() < day);
  return beforeBirthday ? age - 1 : age;
}

/** "June 15, 1990" for a YYYY-MM-DD string, with no timezone shift. */
export function formatBirthday(bornOn: string): string {
  const [year, month, day] = splitDate(bornOn);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** Sum the ledger into yearly and monthly totals, grouped by currency. */
export function summarizeIncome(entries: readonly IncomeEntry[]): IncomeSummary {
  const annual = new Map<string, number>();
  for (const entry of entries) {
    const currency = entry.currency.toUpperCase();
    const yearly = entry.amount * CADENCE_FACTOR[entry.cadence];
    annual.set(currency, (annual.get(currency) ?? 0) + yearly);
  }
  return {
    empty: entries.length === 0,
    totals: [...annual.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, yearly]) => ({
        currency,
        annual: yearly,
        monthly: yearly / MONTHS_PER_YEAR,
      })),
  };
}

/** Whole-unit money for the record; no cents until a ledger needs them. */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
