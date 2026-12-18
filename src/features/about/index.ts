export { default as AboutRecord } from './AboutRecord.astro';
export {
  ageOn,
  formatBirthday,
  formatMoney,
  summarizeIncome,
  DEFAULT_HOURS_PER_WEEK,
} from './record';
export type {
  IncomeCadence,
  IncomeEntry,
  IncomeKind,
  IncomeSummary,
  IncomeTotal,
  ProjectTotal,
} from './record';
export { incomeEntryLines } from './income-script';
export { recordLines } from './script';
export type { PersonalRecord } from './script';
