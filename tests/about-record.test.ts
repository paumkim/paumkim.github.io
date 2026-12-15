import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ageOn,
  formatBirthday,
  formatMoney,
  summarizeIncome,
} from '../src/features/about/record.ts';

// The About page's Personal record derives the age from the birth date and
// the income totals from ledger entries. These tests pin the arithmetic at
// the birthday boundary and across cadences, plus the published facts.

const record = JSON.parse(
  readFileSync(new URL('../content/record.json', import.meta.url), 'utf8'),
).record;

test('age counts whole years and turns over on the birthday', () => {
  assert.equal(ageOn('1990-06-15', new Date(2026, 11, 14)), 30);
  assert.equal(ageOn('1990-06-15', new Date(2026, 11, 19)), 30);
  assert.equal(ageOn('1990-06-15', new Date(2026, 11, 20)), 31);
  assert.equal(ageOn('1990-06-15', new Date(2026, 0, 1)), 30);
  assert.equal(ageOn('2000-02-29', new Date(2021, 1, 28)), 20);
  assert.equal(ageOn('2000-02-29', new Date(2021, 2, 1)), 21);
});

test('the birthday formats without a timezone shift', () => {
  assert.equal(formatBirthday('1990-06-15'), 'June 15, 1990');
});

test('no income entries means none at the moment', () => {
  const summary = summarizeIncome([]);
  assert.equal(summary.empty, true);
  assert.deepEqual(summary.totals, []);
});

test('income totals annualize each cadence and group by currency', () => {
  const summary = summarizeIncome([
    { source: 'Salary', amount: 5000, currency: 'USD', cadence: 'month' },
    { source: 'Retainer', amount: 100, currency: 'USD', cadence: 'week' },
    { source: 'Grant', amount: 1200, currency: 'EUR', cadence: 'year' },
  ]);
  assert.equal(summary.empty, false);
  assert.deepEqual(summary.totals, [
    { currency: 'EUR', annual: 1200, monthly: 100 },
    { currency: 'USD', annual: 65200, monthly: 65200 / 12 },
  ]);
});

test('money is formatted as whole grouped units', () => {
  assert.equal(formatMoney(65200, 'USD'), '$65,200');
  assert.equal(formatMoney(1200, 'EUR'), '€1,200');
});

test('the record carries the published facts', () => {
  assert.equal(record.fullName, 'Pau Kim');
  assert.equal(record.bornOn, '1990-06-15');
  assert.equal(record.bornIn, 'Country not listed');
  assert.equal(record.livesIn, 'United States of America');
  assert.deepEqual(record.family, []);
  assert.equal(record.siblings, null);
  assert.equal(record.marriage, null);
  assert.equal(record.children, null);
  assert.deepEqual(record.income, []);
});

test('the About page renders the record above the prose', () => {
  const page = readFileSync(new URL('../src/pages/about.astro', import.meta.url), 'utf8');
  assert.match(page, /getEntry\('record', 'record'\)/);
  assert.match(page, /<AboutRecord/);
});
