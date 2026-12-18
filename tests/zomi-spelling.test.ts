import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeCurated,
  buildGuide,
  formatJsonlText,
  foldAscii,
  normalizeText,
} from '../script/zomi-spell.ts';

const script = fileURLToPath(new URL('../script/zomi-spell.ts', import.meta.url));

function writeJsonl(file: string, records: Array<Record<string, unknown>>): void {
  writeFileSync(file, `${records.map((record) => JSON.stringify(record)).join('\n')}\n`);
}

function fixture(
  t: { after: (fn: () => void) => void },
  prose: string[],
  translations: Array<Record<string, unknown>> = [],
  conversational: Array<Record<string, unknown>> = [],
): string {
  const dir = mkdtempSync(join(tmpdir(), 'zomi-spell-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeJsonl(
    join(dir, 'prose.jsonl'),
    prose.map((text, index) => ({ id: String(index), source: 'fixture', text, chars: text.length, split: 'train' })),
  );
  if (translations.length > 0) writeJsonl(join(dir, 'translations.jsonl'), translations);
  if (conversational.length > 0) writeJsonl(join(dir, 'conversational.jsonl'), conversational);
  return dir;
}

const fixtureProse = [
  'A kipat cil in Pasian in vantung le leitung a piangsak hi.',
  'Jesuhâ€™ min; “Pasianʼ Tapa” kâng â€œxâ€\u009d y... a–b.',
  'Tua hîh hih; pih pîh; François Francois; tua TUA.',
  'Mihingte in "\u04fd" suut dan thei lo uhi, tua ahih manin "\u0439" zang zaw uhi.',
  'Kawlkam-a “Ko Maung Bo (ကုိေမာင္ဘုိ) cih bang pen “Ku',
  'See https://example.com/a%20b?x=1 .',
  '{ Topa } Pasian in leitung leh vantungte a bawl hi.',
  'No final punctuation here',
  'Tua hîh hih',
  'Another line with ‘single’ quotes and – dash.',
];

test('normalizeText canonicalizes mojibake, quotes, dashes, and spacing', () => {
  assert.equal(
    normalizeText('Jesuhâ€™ min; “Pasianʼ Tapa” â€œxâ€\u009d y ... a–b c—d'),
    "Jesuh' min; \"Pasian' Tapa\" \"x\" y... a-b c-d",
  );
  assert.equal(normalizeText('\u00C2\u201A'), "'");
  assert.equal(normalizeText('  Hello ,   world .  '), 'Hello, world.');
  assert.equal(normalizeText('a\u00ADb\u200Bc\u200Bd\u0000e'), 'abcde');
  assert.equal(normalizeText('see https://example.com/a%20b?x=1 .'), 'see https://example.com/a%20b?x=1.');
  assert.equal(normalizeText('e\u0301'), 'é');
  assert.equal(normalizeText('Tua kâng Dâl'), 'Tua kâng Dâl');
});

test('normalizeText is idempotent and keeps lexical forms', () => {
  const input = 'Tua hîh hih; “Pasianʼ Tapa” kâng â€œxâ€\u009d y ... a–b.';
  const once = normalizeText(input);
  assert.equal(normalizeText(once), once);
  assert.equal(once, "Tua hîh hih; \"Pasian' Tapa\" kâng \"x\" y... a-b.");
});

test('normalizeText preserves URLs while normalizing surrounding prose', () => {
  const url = 'https://example.com/“a”—b…c\u200Bd';
  const input = `  “See” ${url} .  `;
  const once = normalizeText(input);
  assert.equal(once, `"See" ${url}.`);
  assert.equal(normalizeText(once), once);
  assert.equal(normalizeText('www.example.com/a—b'), 'www.example.com/a—b');
});

test('foldAscii groups diacritics and ligatures without rewriting text', () => {
  assert.equal(foldAscii('hîh'), 'hih');
  assert.equal(foldAscii('François'), 'francois');
  assert.equal(foldAscii('Straße'), 'strasse');
});

test('analyzeCurated reports issues, scripts, variants, and guide content', async (t) => {
  const dir = fixture(
    t,
    fixtureProse,
    [
      { id: 't1', pairId: 'p1', direction: 'en2zomi', sourceText: 'Hello', targetText: 'A kipat', source: 'fixture', split: 'train' },
      { id: 't2', pairId: 'p1', direction: 'zomi2en', sourceText: 'A kipat', targetText: 'Hello', source: 'fixture', split: 'train' },
    ],
    [{ id: 'c1', source: 'fixture', text: 'Ok comment.', chars: 10, split: 'train' }],
  );

  const report = await analyzeCurated(dir, {
    minVariantCount: 1,
    maxTopWords: 50,
    maxNonAsciiChars: 20,
    maxOrthographicVariants: 20,
    maxCaseVariants: 20,
  });

  assert.equal(report.input.proseRecords, 10);
  assert.equal(report.input.translationRecords, 2);
  assert.equal(report.input.conversationalRecords, 1);
  assert.equal(report.totals.records, 10);
  assert.ok(report.totals.tokens > 50);
  assert.ok(report.totals.vocabulary > 30);

  const issues = Object.fromEntries(report.issues.map((item) => [item.issue, item.records]));
  assert.ok((issues['curly quotes'] ?? 0) >= 3);
  assert.ok((issues.mojibake ?? 0) >= 1);
  assert.ok((issues.URLs ?? 0) >= 1);
  assert.ok((issues['braces/code'] ?? 0) >= 1);
  assert.ok((issues['space before punctuation'] ?? 0) >= 1);

  const scripts = Object.fromEntries(report.scripts.map((item) => [item.script, item.records]));
  assert.ok((scripts['latin-diacritics'] ?? 0) >= 2);
  assert.ok((scripts.cyrillic ?? 0) >= 1);
  assert.ok((scripts.myanmar ?? 0) >= 1);

  const chars = new Map(report.nonAsciiChars.map((item) => [item.char, item.count]));
  assert.ok((chars.get('ʼ') ?? 0) >= 1);
  assert.ok((chars.get('“') ?? 0) >= 1);

  const orthographicKeys = new Set(report.variants.orthographic.map((group) => group.key));
  assert.ok(orthographicKeys.has('hih'));
  assert.ok(orthographicKeys.has('francois'));
  assert.ok(orthographicKeys.has('pih'));

  const hih = report.variants.orthographic.find((group) => group.key === 'hih');
  assert.ok(hih);
  assert.deepEqual(hih.forms.map((form) => form.form).sort(), ['hih', 'hîh']);

  const caseKeys = new Set(report.variants.case.map((group) => group.key));
  assert.ok(caseKeys.has('tua'));
  assert.ok(caseKeys.has('a'));
  const tua = report.variants.case.find((group) => group.key === 'tua');
  assert.ok(tua);
  assert.ok(tua.forms.some((form) => form.form === 'Tua'));
  assert.ok(tua.forms.some((form) => form.form === 'TUA'));

  const punctuation = Object.fromEntries(report.grammar.finalPunctuation.map((item) => [item.mark, item.records]));
  assert.equal(Object.values(punctuation).reduce((sum, count) => sum + count, 0), 10);
  assert.ok((punctuation['.'] ?? 0) >= 5);
  assert.ok((punctuation.other ?? 0) >= 2);
  assert.ok(report.grammar.finalTokens.some((item) => item.word === 'hi'));
  assert.ok(report.topWords.every((item) => !/^\d+$/.test(item.word)));

  const options = { minVariantCount: 1, maxTopWords: 20, maxCaseVariants: 5, maxOrthographicVariants: 10, maxNonAsciiChars: 10 };
  const first = buildGuide(report, options);
  assert.equal(buildGuide(report, options), first);
  assert.match(first, /## Variant review/);
  assert.match(first, /`hih`/);
  assert.match(first, /## Grammar notes/);
  assert.match(first, /## Before a masterpiece/);
  assert.ok(!first.includes(dir));
});

test('formatJsonlText normalizes text, updates chars, and preserves fields', () => {
  const input =
    JSON.stringify({ id: '1', source: 'fixture', text: 'Hello , world .', chars: 18, split: 'train' }) +
    '\n' +
    JSON.stringify({ id: '2', text: 'Tua hîh hih.', chars: 15 }) +
    '\n';
  const output = formatJsonlText(input);
  const lines = output.trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
  assert.equal(lines[0].text, 'Hello, world.');
  assert.equal(lines[0].chars, 13);
  assert.equal(lines[0].id, '1');
  assert.equal(lines[0].source, 'fixture');
  assert.equal(lines[1].text, 'Tua hîh hih.');
  assert.equal(formatJsonlText(output), output);
});

test('analyzeCurated reports a helpful error when prose.jsonl is missing', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'zomi-spell-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await assert.rejects(() => analyzeCurated(dir), /prose\.jsonl not found/);
});

test('CLI help, version, and unknown arguments behave', () => {
  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:/);

  const version = spawnSync(process.execPath, [script, '--version'], { encoding: 'utf8' });
  assert.equal(version.status, 0);
  assert.match(version.stdout, /1\.0\.0/);

  const badCommand = spawnSync(process.execPath, [script, 'bogus'], { encoding: 'utf8' });
  assert.equal(badCommand.status, 1);
  assert.match(badCommand.stderr, /unknown command/);

  const badOption = spawnSync(process.execPath, [script, 'format', '--not-a-flag'], { encoding: 'utf8' });
  assert.equal(badOption.status, 1);
  assert.match(badOption.stderr, /unknown option/);
});

test('guide --check passes for current output and fails when tampered', (t) => {
  const dir = fixture(t, fixtureProse.slice(0, 4));
  const out = join(dir, 'guide.md');
  const write = spawnSync(
    process.execPath,
    [script, 'guide', '--input', dir, '--out', out],
    { encoding: 'utf8' },
  );
  assert.equal(write.status, 0, write.stderr);

  const check = spawnSync(
    process.execPath,
    [script, 'guide', '--input', dir, '--out', out, '--check'],
    { encoding: 'utf8' },
  );
  assert.equal(check.status, 0, check.stderr);

  writeFileSync(out, `${readFileSync(out, 'utf8')}tampered`);
  const tampered = spawnSync(
    process.execPath,
    [script, 'guide', '--input', dir, '--out', out, '--check'],
    { encoding: 'utf8' },
  );
  assert.equal(tampered.status, 1);
  assert.match(tampered.stderr, /is stale/);
});