import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkOutputs,
  isLatinText,
  looksLikeCorruption,
  normalizeText,
  runCuration,
  splitFor,
  type ResolvedOptions,
} from '../script/curate-zomi.ts';

const script = fileURLToPath(new URL('../script/curate-zomi.ts', import.meta.url));

function writeDataset(
  root: string,
  files: Record<string, string>,
): void {
  const data = join(root, 'data');
  mkdirSync(data, { recursive: true });
  for (const [name, contents] of Object.entries(files)) {
    writeFileSync(join(data, name), contents);
  }
}

function readJsonl(file: string): Array<Record<string, unknown>> {
  const text = readFileSync(file, 'utf8').trim();
  return text ? text.split('\n').map((line) => JSON.parse(line) as Record<string, unknown>) : [];
}

function text(record: Record<string, unknown>): string {
  return String(record.text);
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function options(input: string, out: string, extra: Partial<ResolvedOptions> = {}): ResolvedOptions {
  return {
    input,
    out,
    minChars: 12,
    maxChars: 2000,
    conversationalMinChars: 8,
    conversationalMaxChars: 1000,
    rewrap: true,
    translationMaxChars: 1000,
    ...extra,
  };
}

function fixture(t: { after: (fn: () => void) => void }): {
  root: string;
  out: string;
  options: ResolvedOptions;
} {
  const root = mkdtempSync(join(tmpdir(), 'zomi-curation-test-'));
  const out = join(root, 'curated');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDataset(root, {
    'zomi_clean_p1.txt': [
      'Alpha beta gamma delta.',
      'Beta epsilon zeta eta.',
      'Short.',
      'Repeat repeat repeat repeat repeat word.',
      'ငါးချက် ဒါ ဟု ဆိုပြီး ဖြစ်ပါသည်။',
      'Alpha beta gamma delta.',
      'Tau alpha beta gamma delta',
      'Final sentence here.',
      '',
    ].join('\n'),
    'zomi_clean_p2.txt': [
      'Wrapped line one',
      'continues here properly.',
      'Another fragment',
      'that continues too.',
      '',
    ].join('\n'),
    'zomi_instructions.jsonl': [
      { instruction: 'Translate the following English text to Zomi.', input: 'Hello world.', output: 'A Zomi line.' },
      { instruction: 'Translate the following Zomi text to English.', input: 'A Zomi line.', output: 'Hello world.' },
      { instruction: 'Translate the following English text to Zomi.', input: 'Hello world.', output: 'A Zomi line.' },
      { instruction: 'Translate the following Zomi text to English.', input: 'A Zomi line.', output: 'Hello world.' },
      { instruction: 'Do something else.', input: 'x', output: 'y' },
      { instruction: 'Translate the following English text to Zomi.', input: '', output: 'x' },
      {
        instruction: 'Translate the following English text to Zomi.',
        input: 'ငါးချက် ဒါ ဟု ဆိုပြီး ဖြစ်ပါသည်။',
        output: 'A translation.',
      },
      { instruction: 'Translate the following English text to Zomi.', input: 'x'.repeat(1200), output: 'y' },
      { instruction: 'Translate the following English text to Zomi.', input: 'word word word word word', output: 'y' },
      { instruction: 'Translate the following English text to Zomi.', input: 'Good morning.', output: 'Zomi morning.' },
      { instruction: 'Translate the following Zomi text to English.', input: 'Zomi morning.', output: 'Good morning.' },
    ].map((row) => JSON.stringify(row)).join('\n') + '\n',
    'conversational_zomi_yt.txt': [
      'Ok',
      'A nice comment about the weather.',
      'A nice comment about the weather.',
      '😂',
      'ငါးချက် ဒါ ဟု ဆိုပြီး ဖြစ်ပါသည်။',
      'Another comment here.',
      '',
    ].join('\n'),
  });
  return { root, out, options: options(root, out) };
}

test('normalizeText decodes entities and collapses whitespace', () => {
  assert.equal(normalizeText('  hello&nbsp; world \u200B '), 'hello world');
  assert.equal(normalizeText('&#8230; and &amp; me'), '… and & me');
  assert.equal(normalizeText('a\r\nb\tc'), 'a b c');
  assert.equal(normalizeText('e\u0301'), 'é');
  assert.equal(normalizeText('\u0000hidden\u0001'), 'hidden');
});

test('isLatinText rejects non-Latin and emoji-only lines', () => {
  assert.equal(isLatinText('Ka nu leh ka pate in.'), true);
  assert.equal(isLatinText('ငါးချက် ဒါ ဟု ဆိုပြီး ဖြစ်ပါသည်။'), false);
  assert.equal(isLatinText('😂'), false);
  assert.equal(isLatinText('plain ASCII'), true);
});

test('looksLikeCorruption catches repeated words and low-entropy runs', () => {
  assert.equal(looksLikeCorruption('Repeat repeat repeat repeat repeat word.'), true);
  assert.equal(looksLikeCorruption('lummat'.repeat(200)), true);
  assert.equal(looksLikeCorruption('A normal sentence about the weather.'), false);
});

test('splitFor is deterministic and uses all three splits', () => {
  const ids = Array.from({ length: 500 }, (_, index) => sha256(`record-${index}`));
  const splits = new Set(ids.map(splitFor));
  assert.deepEqual([...splits].sort(), ['dev', 'test', 'train']);
  assert.equal(ids.map(splitFor).join(','), ids.map(splitFor).join(','));
  const counts = { train: 0, dev: 0, test: 0 };
  for (const id of ids) counts[splitFor(id)] += 1;
  assert.ok(counts.train > 450 && counts.dev > 0 && counts.test > 0);
});

test('curates prose, translations, and conversational data with a verifiable manifest', async (t) => {
  const { out, options } = fixture(t);

  const { report } = await runCuration(options);
  assert.equal(report.prose.kept, 6);
  assert.equal(report.prose.duplicates, 1);
  assert.deepEqual(report.prose.dropped, { short: 1, corrupt: 1, script: 1 });
  assert.equal(report.translations.kept, 4);
  assert.equal(report.translations.duplicates, 2);
  assert.deepEqual(report.translations.dropped, {
    empty: 1,
    unknownInstruction: 1,
    script: 1,
    long: 1,
    corrupt: 1,
  });
  assert.equal(report.translations.uniquePairs, 2);
  assert.equal(report.translations.pairsBothDirections, 2);
  assert.deepEqual(report.translations.byDirection, { en2zomi: 2, zomi2en: 2 });
  assert.equal(report.conversational.kept, 2);
  assert.equal(report.conversational.duplicates, 1);
  assert.deepEqual(report.conversational.dropped, { short: 1, script: 2 });
  assert.equal(report.outputs.total, 12);
  assert.equal(report.splits.train + report.splits.dev + report.splits.test, 12);

  const prose = readJsonl(join(out, 'prose.jsonl'));
  assert.equal(prose.length, 6);
  assert.ok(prose.some((record) => text(record) === 'Wrapped line one continues here properly.'));
  assert.ok(prose.some((record) => text(record) === 'Another fragment that continues too.'));
  assert.ok(prose.some((record) => text(record) === 'Tau alpha beta gamma delta'));
  assert.ok(prose.some((record) => text(record) === 'Final sentence here.'));
  assert.ok(!prose.some((record) => text(record) === 'Short.'));
  assert.ok(!prose.some((record) => text(record) === 'Repeat repeat repeat repeat repeat word.'));
  assert.ok(!prose.some((record) => text(record).includes('ငါးချက်')));
  for (const record of prose) {
    assert.equal(record.id, sha256(text(record)));
    assert.equal(record.chars, text(record).length);
  }

  const translations = readJsonl(join(out, 'translations.jsonl'));
  assert.equal(translations.length, 4);
  const byPair = new Map<string, Array<Record<string, unknown>>>();
  for (const record of translations) {
    const pair = String(record.pairId);
    byPair.set(pair, [...(byPair.get(pair) ?? []), record]);
    assert.equal(record.split, splitFor(String(record.pairId)));
  }
  assert.equal(byPair.size, 2);
  for (const records of byPair.values()) {
    assert.equal(records.length, 2);
    assert.equal(new Set(records.map((record) => record.split)).size, 1);
    assert.deepEqual(records.map((record) => record.direction).sort(), ['en2zomi', 'zomi2en']);
  }

  const conversational = readJsonl(join(out, 'conversational.jsonl'));
  assert.equal(conversational.length, 2);
  assert.ok(conversational.some((record) => text(record) === 'A nice comment about the weather.'));
  assert.ok(conversational.some((record) => text(record) === 'Another comment here.'));

  assert.deepEqual(report.files.map((file) => file.path).sort(), [
    'conversational.jsonl',
    'prose.jsonl',
    'translations.jsonl',
  ]);
  assert.equal(readFileSync(join(out, 'manifest.sha256'), 'utf8').trim().length > 0, true);

  // --check passes on a fresh output and rejects a tampered one.
  await checkOutputs(options);
  const original = readFileSync(join(out, 'prose.jsonl'), 'utf8');
  writeFileSync(join(out, 'prose.jsonl'), `${original}{"id":"x"}\n`);
  await assert.rejects(() => checkOutputs(options), /does not match manifest\.sha256/);
  writeFileSync(join(out, 'prose.jsonl'), original);

  // A changed input is stale too.
  writeFileSync(join(options.input, 'data/zomi_clean_p1.txt'), 'One more sentence here.\n');
  await assert.rejects(() => checkOutputs(options), /stale or edited/);
});

test('rewrapping can be disabled and missing conversational input is reported', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'zomi-curation-test-'));
  const out = join(root, 'curated');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDataset(root, {
    'zomi_clean_p1.txt': 'One wrapped sentence\nthat continues here.\n',
    'zomi_instructions.jsonl':
      '{"instruction":"Translate the following English text to Zomi.","input":"Hi.","output":"Zomi hi."}\n',
  });

  const noRewrap = await runCuration(options(root, out, { rewrap: false }));
  const plain = readJsonl(join(out, 'prose.jsonl'));
  assert.equal(noRewrap.report.prose.kept, 2);
  assert.deepEqual(plain.map(text), ['One wrapped sentence', 'that continues here.']);

  const withRewrap = await runCuration(options(root, join(root, 'curated-rewrap')));
  assert.deepEqual(
    readJsonl(join(root, 'curated-rewrap/prose.jsonl')).map(text),
    ['One wrapped sentence that continues here.'],
  );
  assert.equal(withRewrap.report.input.warnings.length, 1);
  assert.match(withRewrap.report.input.warnings[0], /conversational_zomi_yt\.txt not found/);
});

test('rewrapping accounts for non-Latin and corrupt lines', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'zomi-curation-test-'));
  const out = join(root, 'curated');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeDataset(root, {
    'zomi_clean_p3.txt': [
      'First wrapped fragment',
      'continues with enough words',
      'ငါးချက် ဒါ ဟု ဆိုပြီး ဖြစ်ပါသည်။',
      'Repeat repeat repeat repeat repeat word.',
      'Last wrapped fragment',
      'continues here properly',
      '',
    ].join('\n'),
    'zomi_instructions.jsonl': '',
  });

  const { report } = await runCuration(options(root, out));
  const [file] = report.prose.files;
  assert.equal(file.rewrapped, true);
  assert.equal(file.inputLines, 6);
  assert.equal(file.kept, 2);
  assert.deepEqual(file.dropped, { script: 1, corrupt: 1 });
  assert.equal(file.records, file.kept + Object.values(file.dropped).reduce((sum, count) => sum + count, 0));
  assert.deepEqual(
    readJsonl(join(out, 'prose.jsonl')).map(text),
    ['First wrapped fragment continues with enough words', 'Last wrapped fragment continues here properly'],
  );
});

test('CLI help and unknown arguments behave', () => {
  const help = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:/);

  const bad = spawnSync(process.execPath, [script, '--not-a-flag'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /unknown argument/);
});