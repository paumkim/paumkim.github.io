/**
 * Income ledger CLI for the About page's Personal record.
 *
 * The About page reads content/record.json at build time and derives every
 * figure; this script is the write path, so the JSON is not edited by hand.
 *
 * Usage:
 *   npm run income -- list
 *   npm run income -- add --source "Acme Corp" --amount 25 --cadence hour --hours 20
 *   npm run income -- add --source "Acme Corp" --amount 4000 --cadence month
 *   npm run income -- add --project --source "goal-loop pilot" --amount 800
 *   npm run income -- remove "Acme Corp"
 *   npm run income -- clear
 *
 * A salary entry is recurring pay from one workplace; project entries are
 * one-off totals and are never annualized. RECORD_FILE overrides the target
 * file (the tests use it through runIncome's options).
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DEFAULT_HOURS_PER_WEEK,
  formatMoney,
  summarizeIncome,
  type IncomeCadence,
  type IncomeEntry,
} from '../src/features/about/record.ts';

const DEFAULT_FILE = fileURLToPath(new URL('../content/record.json', import.meta.url));
const CADENCES: IncomeCadence[] = ['hour', 'day', 'week', 'month', 'year'];

/** An entry as stored in JSON: defaults may still be omitted. */
export interface StoredEntry {
  kind?: 'salary' | 'project';
  source: string;
  amount: number;
  currency?: string;
  cadence?: IncomeCadence;
  hoursPerWeek?: number;
}

export interface RecordFile {
  record: {
    income?: StoredEntry[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface IncomeOptions {
  command: string;
  source?: string;
  amount?: number;
  currency: string;
  cadence: string;
  hours?: number;
  project: boolean;
  positional: string[];
}

const isCadence = (value: string): value is IncomeCadence =>
  (CADENCES as string[]).includes(value);

export function parseIncomeArgs(argv: string[]): IncomeOptions {
  const [command = 'list', ...rest] = argv;
  const options: IncomeOptions = {
    command,
    currency: 'USD',
    cadence: 'month',
    project: false,
    positional: [],
  };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--project') {
      options.project = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      options.positional.push(arg);
      continue;
    }
    const key = arg.slice(2);
    const value = rest[i + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new Error(`missing value for ${arg}`);
    }
    i += 1;
    switch (key) {
      case 'source':
        options.source = value;
        break;
      case 'amount':
        options.amount = Number(value);
        break;
      case 'currency':
        options.currency = value.toUpperCase();
        break;
      case 'cadence':
        options.cadence = value;
        break;
      case 'hours':
        options.hours = Number(value);
        break;
      default:
        throw new Error(`unknown option --${key}`);
    }
  }
  return options;
}

export function buildEntry(options: IncomeOptions): StoredEntry {
  if (!options.source) throw new Error('--source is required');
  // The content schema (content.config.ts) is what the build enforces: a
  // three-letter currency and at most 168 hours a week. Reject here, at the
  // write path, instead of writing an entry the next build cannot load.
  if (!/^[A-Z]{3}$/.test(options.currency)) {
    throw new Error('--currency must be a three-letter code like USD');
  }
  if (
    options.amount === undefined ||
    !Number.isFinite(options.amount) ||
    options.amount < 0
  ) {
    throw new Error('--amount must be a non-negative number');
  }
  const base = {
    source: options.source,
    amount: options.amount,
    currency: options.currency,
  };
  if (options.project) return { kind: 'project', ...base };
  if (!isCadence(options.cadence)) {
    throw new Error(`--cadence must be one of ${CADENCES.join(', ')}`);
  }
  const entry: StoredEntry = { kind: 'salary', ...base, cadence: options.cadence };
  if (options.cadence === 'hour') {
    if (options.hours === undefined || !Number.isFinite(options.hours) || options.hours <= 0) {
      throw new Error('--hours is required for an hourly salary');
    }
    if (options.hours > 168) {
      throw new Error('--hours must be at most 168 (hours in a week)');
    }
    entry.hoursPerWeek = options.hours;
  }
  return entry;
}

const normalize = (entry: StoredEntry): IncomeEntry => ({
  kind: entry.kind ?? 'salary',
  source: entry.source,
  amount: entry.amount,
  currency: entry.currency ?? 'USD',
  cadence: entry.cadence ?? 'month',
  hoursPerWeek: entry.hoursPerWeek,
});

const describe = (entry: IncomeEntry): string => {
  const pay = formatMoney(entry.amount, entry.currency);
  if (entry.kind === 'project') return `${entry.source} · ${pay}`;
  const hours =
    entry.cadence === 'hour'
      ? ` at ${entry.hoursPerWeek ?? DEFAULT_HOURS_PER_WEEK} h/week`
      : '';
  return `${entry.source} · ${pay} / ${entry.cadence}${hours}`;
};

export function addEntry(
  record: RecordFile['record'],
  entry: StoredEntry,
): RecordFile['record'] {
  return { ...record, income: [...(record.income ?? []), entry] };
}

export function removeEntry(
  record: RecordFile['record'],
  source: string,
): RecordFile['record'] {
  const income = record.income ?? [];
  const kept = income.filter((entry) => entry.source !== source);
  if (kept.length === income.length) {
    throw new Error(`no income entry named "${source}"`);
  }
  return { ...record, income: kept };
}

export function clearIncome(record: RecordFile['record']): RecordFile['record'] {
  return { ...record, income: [] };
}

/** The same summary the About page shows, as plain lines. */
export function summarize(record: RecordFile['record']): string {
  const entries = (record.income ?? []).map(normalize);
  const summary = summarizeIncome(entries);
  if (summary.empty) return 'Income · none at the moment';
  const lines: string[] = [];
  for (const total of summary.recurring) {
    lines.push(
      `Salary · ≈ ${formatMoney(total.annual, total.currency)} a year · ≈ ${formatMoney(total.monthly, total.currency)} a month`,
    );
  }
  for (const entry of entries.filter((item) => item.kind === 'salary')) {
    lines.push(`  ${describe(entry)}`);
  }
  for (const total of summary.projects) {
    lines.push(`Projects · ${formatMoney(total.total, total.currency)} total`);
  }
  for (const entry of entries.filter((item) => item.kind === 'project')) {
    lines.push(`  ${describe(entry)}`);
  }
  return lines.join('\n');
}

/** Run one command against the ledger; returns the report to print. */
export function runIncome(
  argv: string[],
  { file = DEFAULT_FILE }: { file?: string } = {},
): string {
  const options = parseIncomeArgs(argv);
  const data = JSON.parse(readFileSync(file, 'utf8')) as RecordFile;
  if (!data.record) throw new Error(`${file} has no "record" entry`);

  let record = data.record;
  let action = '';
  switch (options.command) {
    case 'add': {
      const entry = buildEntry(options);
      record = addEntry(record, entry);
      action = `added ${describe(normalize(entry))}`;
      break;
    }
    case 'remove': {
      const source = options.positional[0];
      if (!source) {
        throw new Error('remove needs a source: npm run income -- remove "Acme Corp"');
      }
      record = removeEntry(record, source);
      action = `removed ${source}`;
      break;
    }
    case 'clear':
      record = clearIncome(record);
      action = 'cleared the income ledger';
      break;
    case 'list':
      break;
    default:
      throw new Error(
        `unknown command "${options.command}" (use add, list, remove, or clear)`,
      );
  }

  if (options.command !== 'list') {
    data.record = record;
    writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  }

  const report = summarize(record);
  return options.command === 'list'
    ? report
    : `${action}\n${report}\n\nupdated ${file}`;
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  try {
    console.log(
      runIncome(process.argv.slice(2), {
        file: process.env.RECORD_FILE ?? DEFAULT_FILE,
      }),
    );
  } catch (error) {
    console.error(`income: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
