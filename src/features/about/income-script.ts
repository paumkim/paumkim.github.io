import type { ScriptLine } from '../../shared/prompt/page-script.ts';
import {
  DEFAULT_HOURS_PER_WEEK,
  formatMoney,
  type IncomeEntry,
} from './record.ts';

/** Each published Income ledger entry, with the details the About page lists. */
export function incomeEntryLines(entries: readonly IncomeEntry[]): ScriptLine[] {
  return entries.map((entry, index) => {
    const amount = formatMoney(entry.amount, entry.currency);
    const hours =
      entry.cadence === 'hour'
        ? ` at ${entry.hoursPerWeek ?? DEFAULT_HOURS_PER_WEEK} h/week`
        : '';
    const detail =
      entry.kind === 'salary' ? `${amount} / ${entry.cadence}${hours}` : amount;

    return {
      id: `income-${entry.kind}-${index}`,
      origin: 'record',
      keywords: [
        entry.source,
        `${entry.source} ${entry.kind}`,
        `${entry.kind} at ${entry.source}`,
        `${entry.kind} from ${entry.source}`,
        `pay at ${entry.source}`,
        `pay from ${entry.source}`,
        `earn at ${entry.source}`,
        `earn from ${entry.source}`,
      ],
      text: `From the income ledger: ${entry.source} · ${detail}.`,
    };
  });
}
