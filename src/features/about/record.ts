/**
 * Pure derivations for the About page's Personal record.
 *
 * The age is computed from the birth date, and the income figures are summed
 * from ledger entries instead of being typed by hand. The date arithmetic is
 * shared with the Prompt bar (../dates), so the page and its assistant agree.
 * This module imports no Astro code so node --test can load it directly.
 */

// Re-exported so every existing caller keeps importing from the feature.
export { ageOn, formatBirthday } from '../../shared/dates.ts';

export type IncomeKind = 'salary' | 'project';
export type IncomeCadence = 'hour' | 'day' | 'week' | 'month' | 'year';

export interface IncomeEntry {
  kind: IncomeKind;
  /** Workplace for a salary, project name for project income. */
  source: string;
  amount: number;
  currency: string;
  cadence: IncomeCadence;
  /** Paid hours per week; only used by an hourly salary. */
  hoursPerWeek?: number;
}

export interface IncomeTotal {
  currency: string;
  annual: number;
  monthly: number;
}

export interface ProjectTotal {
  currency: string;
  total: number;
}

export interface IncomeSummary {
  /** True when the ledger has no entries: no income at the moment. */
  empty: boolean;
  /** Recurring salary totals, yearly and monthly, per currency. */
  recurring: IncomeTotal[];
  /** One-off project income, summed per currency (never annualized). */
  projects: ProjectTotal[];
}

export const DEFAULT_HOURS_PER_WEEK = 40;
const WORKDAYS_PER_YEAR = 260; // 52 weeks × 5 days
const WEEKS_PER_YEAR = 52;
const MONTHS_PER_YEAR = 12;

/** A recurring salary, normalized to one year. */
function annualSalary(entry: IncomeEntry): number {
  switch (entry.cadence) {
    case 'hour':
      return (
        entry.amount *
        (entry.hoursPerWeek ?? DEFAULT_HOURS_PER_WEEK) *
        WEEKS_PER_YEAR
      );
    case 'day':
      return entry.amount * WORKDAYS_PER_YEAR;
    case 'week':
      return entry.amount * WEEKS_PER_YEAR;
    case 'month':
      return entry.amount * MONTHS_PER_YEAR;
    case 'year':
      return entry.amount;
  }
}

const byCurrency = <T extends { currency: string }>(a: T, b: T): number =>
  a.currency.localeCompare(b.currency);

/**
 * Split the ledger into recurring salary totals and one-off project totals.
 * Salary cadences are annualized (hourly pay uses hoursPerWeek, defaulting to
 * a full week) and then divided into a monthly figure; project income is only
 * summed. Currencies are grouped, never converted.
 */
export function summarizeIncome(entries: readonly IncomeEntry[]): IncomeSummary {
  const recurring = new Map<string, number>();
  const projects = new Map<string, number>();
  for (const entry of entries) {
    const currency = entry.currency.toUpperCase();
    if (entry.kind === 'project') {
      projects.set(currency, (projects.get(currency) ?? 0) + entry.amount);
    } else {
      recurring.set(currency, (recurring.get(currency) ?? 0) + annualSalary(entry));
    }
  }
  return {
    empty: entries.length === 0,
    recurring: [...recurring.entries()]
      .map(([currency, annual]) => ({
        currency,
        annual,
        monthly: annual / MONTHS_PER_YEAR,
      }))
      .sort(byCurrency),
    projects: [...projects.entries()]
      .map(([currency, total]) => ({ currency, total }))
      .sort(byCurrency),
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
