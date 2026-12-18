import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ageOn,
  formatBirthday,
  formatMoney,
  summarizeIncome,
  DEFAULT_HOURS_PER_WEEK,
  type IncomeEntry,
} from '../src/features/about/record.ts';
import { runIncome } from '../script/income.ts';

// The About page's Personal record derives the age from the birth date and
// the income figures from ledger entries. These tests pin the arithmetic at
// the birthday boundary and across cadences, plus the CLI write path.

const record = JSON.parse(
  readFileSync(new URL('../content/record.json', import.meta.url), 'utf8'),
).record;

const salary = (over: Partial<IncomeEntry> = {}): IncomeEntry => ({
  kind: 'salary',
  source: 'Salary',
  amount: 1000,
  currency: 'USD',
  cadence: 'month',
  ...over,
});

const project = (over: Partial<IncomeEntry> = {}): IncomeEntry => ({
  kind: 'project',
  source: 'Pilot',
  amount: 500,
  currency: 'USD',
  cadence: 'month',
  ...over,
});

test('age counts whole years and turns over on the birthday', () => {
  assert.equal(ageOn('1990-06-15', new Date(2026, 5, 14)), 35);
  assert.equal(ageOn('1990-06-15', new Date(2026, 5, 15)), 36);
  assert.equal(ageOn('1990-06-15', new Date(2026, 0, 1)), 35);
  assert.equal(ageOn('2000-02-29', new Date(2021, 1, 28)), 20);
  assert.equal(ageOn('2000-02-29', new Date(2021, 2, 1)), 21);
});

test('the birthday formats without a timezone shift', () => {
  assert.equal(formatBirthday('1990-06-15'), 'June 15, 1990');
});

test('no income entries means none at the moment', () => {
  const summary = summarizeIncome([]);
  assert.equal(summary.empty, true);
  assert.deepEqual(summary.recurring, []);
  assert.deepEqual(summary.projects, []);
});

test('salary totals annualize each cadence and group by currency', () => {
  const summary = summarizeIncome([
    salary({ amount: 5000 }),
    salary({ source: 'Retainer', amount: 100, cadence: 'week' }),
    salary({ source: 'Grant', amount: 1200, currency: 'EUR', cadence: 'year' }),
  ]);
  assert.equal(summary.empty, false);
  assert.deepEqual(summary.recurring, [
    { currency: 'EUR', annual: 1200, monthly: 100 },
    { currency: 'USD', annual: 65200, monthly: 65200 / 12 },
  ]);
  assert.deepEqual(summary.projects, []);
});

test('hourly pay uses the weekly hours and works without them', () => {
  const partTime = summarizeIncome([
    salary({ amount: 25, cadence: 'hour', hoursPerWeek: 20 }),
  ]);
  assert.deepEqual(partTime.recurring, [
    { currency: 'USD', annual: 26000, monthly: 26000 / 12 },
  ]);
  const fullTime = summarizeIncome([salary({ amount: 10, cadence: 'hour' })]);
  assert.equal(fullTime.recurring[0].annual, 10 * DEFAULT_HOURS_PER_WEEK * 52);
});

test('project income is summed as a total, never annualized', () => {
  const summary = summarizeIncome([
    project({ source: 'goal-loop pilot', amount: 800 }),
    project({ source: 'routing audit', amount: 200 }),
    project({ source: 'EU client', amount: 300, currency: 'EUR' }),
  ]);
  assert.deepEqual(summary.projects, [
    { currency: 'EUR', total: 300 },
    { currency: 'USD', total: 1000 },
  ]);
  assert.deepEqual(summary.recurring, []);
});

test('money is formatted as whole grouped units', () => {
  assert.equal(formatMoney(65200, 'USD'), '$65,200');
  assert.equal(formatMoney(1200, 'EUR'), '€1,200');
});

test('the record publishes only the safe facts', () => {
  assert.equal(record.fullName, 'Pau Kim');
  assert.equal(record.livesIn, 'United States of America');
  // PII and negotiation-sensitive facts stay unpublished.
  assert.equal(record.bornOn, undefined);
  assert.equal(record.bornIn, undefined);
  assert.deepEqual(record.family ?? [], []);
  assert.equal(record.siblings ?? null, null);
  assert.equal(record.marriage ?? null, null);
  assert.equal(record.children ?? null, null);
  assert.deepEqual(record.income ?? [], []);
});

test('the About page renders the record above the prose', () => {
  const page = readFileSync(new URL('../src/pages/about.astro', import.meta.url), 'utf8');
  assert.match(page, /getEntry\('record', 'record'\)/);
  assert.match(page, /<AboutRecord/);
});

test('the income CLI adds, lists, and removes entries', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'income-')), 'record.json');
  copyFileSync(new URL('../content/record.json', import.meta.url), file);

  runIncome(
    ['add', '--source', 'Acme Corp', '--amount', '25', '--cadence', 'hour', '--hours', '20'],
    { file },
  );
  let saved = JSON.parse(readFileSync(file, 'utf8')).record.income;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].source, 'Acme Corp');
  assert.equal(saved[0].cadence, 'hour');
  assert.equal(saved[0].hoursPerWeek, 20);

  runIncome(['add', '--project', '--source', 'goal-loop pilot', '--amount', '800'], {
    file,
  });
  saved = JSON.parse(readFileSync(file, 'utf8')).record.income;
  assert.equal(saved.length, 2);
  assert.equal(saved[1].kind, 'project');

  const listed = runIncome(['list'], { file });
  assert.match(listed, /Acme Corp · \$25 \/ hour at 20 h\/week/);
  assert.match(listed, /\$26,000 a year/);
  assert.match(listed, /Projects · \$800 total/);

  runIncome(['remove', 'Acme Corp'], { file });
  saved = JSON.parse(readFileSync(file, 'utf8')).record.income;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].source, 'goal-loop pilot');

  runIncome(['clear'], { file });
  saved = JSON.parse(readFileSync(file, 'utf8')).record.income;
  assert.deepEqual(saved, []);
});

test('the income CLI uses the record default when hourly hours are omitted', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'income-')), 'record.json');
  copyFileSync(new URL('../content/record.json', import.meta.url), file);

  runIncome(['add', '--source', 'Acme Corp', '--amount', '10', '--cadence', 'hour'], {
    file,
  });
  const saved = JSON.parse(readFileSync(file, 'utf8')).record.income;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].hoursPerWeek, undefined);

  const listed = runIncome(['list'], { file });
  assert.match(listed, /Acme Corp · \$10 \/ hour at 40 h\/week/);
  assert.match(listed, /\$20,800 a year/);
});

test('the record schema requires an uppercase three-letter currency code', () => {
  const config = readFileSync(new URL('../src/content.config.ts', import.meta.url), 'utf8');
  assert.match(
    config,
    /currency: z\.string\(\)\.regex\(\/\^\[A-Z\]\{3\}\$\/\)\.default\('USD'\)/,
  );
});

test('the income CLI rejects values the record schema would reject', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'income-')), 'record.json');
  copyFileSync(new URL('../content/record.json', import.meta.url), file);
  const before = readFileSync(file, 'utf8');

  // content.config.ts caps hoursPerWeek at 168 and requires a 3-letter
  // currency; the CLI is the write path, so it must refuse these itself
  // instead of writing an entry the next build cannot load.
  assert.throws(
    () =>
      runIncome(
        ['add', '--source', 'Acme Corp', '--amount', '10', '--cadence', 'hour', '--hours', '200'],
        { file },
      ),
    /--hours must be at most 168/,
  );
  assert.throws(
    () => runIncome(['add', '--source', 'Acme Corp', '--amount', '10', '--currency', 'US'], { file }),
    /--currency must be a three-letter code/,
  );
  assert.throws(
    () => runIncome(['add', '--project', '--source', 'Pilot', '--amount', '10', '--currency', 'US1'], { file }),
    /--currency must be a three-letter code/,
  );
  assert.equal(readFileSync(file, 'utf8'), before, 'a rejected add writes nothing');
});

test('the record is grouped by what the facts are about', () => {
  const component = readFileSync(
    new URL('../src/features/about/AboutRecord.astro', import.meta.url),
    'utf8',
  );
  for (const group of ['record-family', 'record-work']) {
    assert.match(component, new RegExp(`id="${group}"`));
  }
  // Identity rows sit directly under the record heading, with no subheading.
  assert.match(component, /<dl class="record-identity">/);
  assert.doesNotMatch(component, /id="record-identity"/);
  // Real group sections, not just styled rows.
  assert.match(component, /<section class="record-group"/);
  // A group with no facts stays off the page.
  assert.match(component, /\{hasFamily && \(/);
  assert.match(component, /\{hasIncome && \(/);
  // Salary and project income get their own rows instead of one mixed list.
  assert.match(component, /<dt>Salary<\/dt>/);
  assert.match(component, /<dt>Projects<\/dt>/);
  assert.match(component, /<dt>Parents<\/dt>/);

  const css = readFileSync(
    new URL('../src/shared/styles/global.css', import.meta.url),
    'utf8',
  );
  assert.match(css, /\.record-group h3::after/);
});

test('a shown income group marks an empty category as not listed', () => {
  const component = readFileSync(
    new URL('../src/features/about/AboutRecord.astro', import.meta.url),
    'utf8',
  );

  for (const category of ['Salary', 'Projects']) {
    const row = component.match(
      new RegExp(`<div class="record-row">\\s*<dt>${category}</dt>[\\s\\S]*?</div>`),
    )?.[0];
    assert.ok(row, `${category} row exists`);
    assert.match(row, /notListed/, `${category} uses the missing-fact fallback`);
  }
});
