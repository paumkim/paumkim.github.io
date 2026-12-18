#!/usr/bin/env node
/**
 * Curates the Zomi (Tedim) dataset into split-ready text and translation files.
 *
 * Input is a Hugging Face dataset snapshot with this layout:
 *
 *   data/zomi_clean_p1.txt ... data/zomi_clean_p4.txt   prose shards
 *   data/zomi_instructions.jsonl                       translation pairs
 *   data/conversational_zomi_yt.txt                    short comments (optional)
 *
 * The pipeline normalizes each record, removes duplicates, drops lines that are
 * too short, too long, non-Latin, or corrupt, optionally rewraps the padded
 * sources that break sentences across lines, and writes:
 *
 *   prose.jsonl             one record per kept prose line
 *   translations.jsonl      one record per direction of every translation pair
 *   conversational.jsonl    kept comments
 *   report.json / report.md counts, filter yields, input hashes, split sizes
 *   manifest.sha256         hashes of every output above
 *
 * Each record carries a deterministic `split` (train/dev/test) derived from a
 * SHA-256 of its content. Translation records share a `pairId`, so both
 * directions of a pair land in the same split and cannot leak across it.
 *
 * The output is deterministic: same input and config, same bytes. `--check`
 * reruns the pipeline into a temporary directory and compares the manifest,
 * which catches a stale or edited output and a changed input.
 *
 * Run:
 *   node script/curate-zomi.ts --input /path/to/dataset --out data/zomi-curated
 *   node script/curate-zomi.ts --input /path/to/dataset --out data/zomi-curated --check
 *
 * Defaults: input ./data/zomi, output ./data/zomi-curated, min 12 chars,
 * max 2000 chars, conversational min 8 / max 1000, rewrapping on, translation
 * max 1000 chars. Override with --min-chars, --max-chars,
 * --conversational-min-chars, --conversational-max-chars, --translation-max-chars,
 * or --no-rewrap.
 */

import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, renameSync, statSync, writeFileSync } from 'node:fs';
import type { WriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

export type Split = 'train' | 'dev' | 'test';
export type TranslationDirection = 'en2zomi' | 'zomi2en';

export interface ProseRecord {
  id: string;
  source: string;
  text: string;
  chars: number;
  split: Split;
}

export interface TranslationRecord {
  id: string;
  pairId: string;
  direction: TranslationDirection;
  sourceText: string;
  targetText: string;
  source: string;
  split: Split;
}

export type DropCounts = Record<string, number>;

export interface InputFile {
  path: string;
  bytes: number;
  sha256: string;
  kind: 'prose' | 'translations' | 'conversational';
}

export interface ProseSourceStats {
  path: string;
  inputLines: number;
  records: number;
  kept: number;
  duplicates: number;
  dropped: DropCounts;
  rewrapped: boolean;
}

export interface TranslationStats {
  path: string;
  inputRecords: number;
  kept: number;
  duplicates: number;
  dropped: DropCounts;
  uniquePairs: number;
  pairsBothDirections: number;
  byDirection: Record<TranslationDirection, number>;
}

export interface OutputFile {
  path: string;
  bytes: number;
  sha256: string;
}

export interface SplitCounters {
  train: number;
  dev: number;
  test: number;
  byKind: {
    prose: Record<Split, number>;
    translations: Record<Split, number>;
    conversational: Record<Split, number>;
  };
}

export interface CurationReport {
  pipeline: 'zomi-curation';
  version: 1;
  config: {
    minChars: number;
    maxChars: number;
    conversationalMinChars: number;
    conversationalMaxChars: number;
    rewrap: boolean;
    translationMaxChars: number;
  };
  input: { files: InputFile[]; warnings: string[] };
  prose: { files: ProseSourceStats[]; kept: number; duplicates: number; dropped: DropCounts };
  translations: TranslationStats;
  conversational: { files: ProseSourceStats[]; kept: number; duplicates: number; dropped: DropCounts };
  outputs: { prose: number; translations: number; conversational: number; total: number };
  splits: SplitCounters;
  files: OutputFile[];
}

export interface ResolvedOptions {
  input: string;
  out: string;
  minChars: number;
  maxChars: number;
  conversationalMinChars: number;
  conversationalMaxChars: number;
  rewrap: boolean;
  translationMaxChars: number;
}

export const DEFAULTS = {
  input: 'data/zomi',
  out: 'data/zomi-curated',
  minChars: 12,
  maxChars: 2000,
  conversationalMinChars: 8,
  conversationalMaxChars: 1000,
  rewrap: true,
  translationMaxChars: 1000,
} as const;

export const OUTPUT_FILES = [
  'conversational.jsonl',
  'prose.jsonl',
  'report.json',
  'report.md',
  'translations.jsonl',
] as const;

const DATA_OUTPUTS = ['prose.jsonl', 'translations.jsonl', 'conversational.jsonl'] as const;

const TERMINAL = /[.!?…""’)\]]$/;
const LATIN_LETTER = /\p{Script=Latin}/gu;
const LETTER = /\p{L}/gu;
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const WHITESPACE = /[ \t\r\n]+/g;
const NUMERIC_ENTITY = /&#x([0-9a-f]+);?|&#(\d+);?/gi;
const NAMED_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&nbsp;': ' ',
  '&hellip;': '…',
  '&mdash;': '—',
  '&ndash;': '–',
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&ldquo;': '“',
  '&rdquo;': '”',
  '&copy;': '©',
  '&reg;': '®',
  '&trade;': '™',
};

function safeCodePoint(value: number): string {
  return Number.isInteger(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : '';
}

/** Decode the entities a text extraction is likely to leave behind, then normalize whitespace. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFC')
    .replace(NUMERIC_ENTITY, (entity, hex, decimal) => {
      if (hex !== undefined) return safeCodePoint(Number.parseInt(hex, 16));
      if (decimal !== undefined) return safeCodePoint(Number.parseInt(decimal, 10));
      return entity;
    })
    .replace(/&(amp|lt|gt|quot|apos|nbsp|hellip|mdash|ndash|rsquo|lsquo|ldquo|rdquo|copy|reg|trade);/g, (entity) => NAMED_ENTITIES[entity] ?? entity)
    .replace(/\r\n?/g, '\n')
    .replace(ZERO_WIDTH, '')
    .replace(CONTROL, '')
    .replace(WHITESPACE, ' ')
    .trim();
}

function countLetters(text: string): { latin: number; other: number } {
  let latin = 0;
  for (const _ of text.matchAll(LATIN_LETTER)) latin += 1;
  const letters = text.match(LETTER)?.length ?? 0;
  return { latin, other: letters - latin };
}

/** Zomi is written in Latin script; a line that is mostly another script is not usable prose. */
export function isLatinText(text: string): boolean {
  const { latin, other } = countLetters(text);
  const letters = latin + other;
  if (letters === 0 || latin === 0) return false;
  return other / letters <= 0.2;
}

function hasRepeatedWord(text: string): boolean {
  const words = text.split(/\s+/);
  for (let index = 0; index + 4 < words.length; index += 1) {
    const word = words[index]?.toLowerCase();
    if (
      words[index + 1]?.toLowerCase() === word &&
      words[index + 2]?.toLowerCase() === word &&
      words[index + 3]?.toLowerCase() === word &&
      words[index + 4]?.toLowerCase() === word
    ) {
      return true;
    }
  }
  return false;
}

/** Drop concatenated/repeated corruption: repeated words, or long low-entropy runs. */
export function looksLikeCorruption(text: string): boolean {
  if (hasRepeatedWord(text)) return true;
  if (text.length > 1000) {
    const compressed = gzipSync(text, { level: 1 });
    if (compressed.length / text.length < 0.2) return true;
  }
  return false;
}

function isTerminal(line: string): boolean {
  return TERMINAL.test(line);
}

export function splitFor(id: string): Split {
  const bucket = createHash('sha256').update(id).digest().readUInt32BE(0) % 1000;
  if (bucket < 5) return 'dev';
  if (bucket < 10) return 'test';
  return 'train';
}

const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

async function sha256File(file: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function* readLines(file: string): AsyncGenerator<string> {
  const reader = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of reader) yield line;
}

class JsonlWriter {
  private readonly stream: WriteStream;

  constructor(file: string) {
    this.stream = createWriteStream(file, { encoding: 'utf8' });
  }

  async write(record: unknown): Promise<void> {
    if (!this.stream.write(`${JSON.stringify(record)}\n`)) await once(this.stream, 'drain');
  }

  async close(): Promise<void> {
    this.stream.end();
    await once(this.stream, 'finish');
  }
}

/** A source is padded when most lines do not end a sentence; joining then recovers records. */
async function needsRewrap(file: string, threshold = 0.6): Promise<boolean> {
  let total = 0;
  let terminal = 0;
  for await (const raw of readLines(file)) {
    const line = normalizeText(raw);
    if (!line || !isLatinText(line)) continue;
    total += 1;
    if (isTerminal(line)) terminal += 1;
  }
  return total > 0 && terminal / total < threshold;
}

function bump(counts: DropCounts, reason: string, count = 1): void {
  counts[reason] = (counts[reason] ?? 0) + count;
}

function emptySplitCounters(): SplitCounters {
  return {
    train: 0,
    dev: 0,
    test: 0,
    byKind: { prose: { train: 0, dev: 0, test: 0 }, translations: { train: 0, dev: 0, test: 0 }, conversational: { train: 0, dev: 0, test: 0 } },
  };
}

function recordSplit(counters: SplitCounters, kind: keyof SplitCounters['byKind'], split: Split): void {
  counters[split] += 1;
  counters.byKind[kind][split] += 1;
}

async function processProseFile(
  file: string,
  source: string,
  options: { minChars: number; maxChars: number; rewrap: boolean },
  writer: JsonlWriter,
  seen: Set<string>,
  stats: ProseSourceStats,
  counters: SplitCounters,
  kind: keyof SplitCounters['byKind'],
): Promise<void> {
  const rewrap = options.rewrap && (await needsRewrap(file));
  const dropped: DropCounts = {};
  let buffer = '';
  let inputLines = 0;
  let records = 0;

  const flush = async (text: string): Promise<void> => {
    records += 1;
    if (!isLatinText(text)) {
      bump(dropped, 'script');
      return;
    }
    if (text.length < options.minChars) {
      bump(dropped, 'short');
      return;
    }
    if (text.length > options.maxChars) {
      bump(dropped, 'long');
      return;
    }
    if (looksLikeCorruption(text)) {
      bump(dropped, 'corrupt');
      return;
    }
    const id = sha256(text);
    if (seen.has(id)) {
      stats.duplicates += 1;
      return;
    }
    seen.add(id);
    const split = splitFor(id);
    await writer.write({ id, source, text, chars: text.length, split });
    recordSplit(counters, kind, split);
    stats.kept += 1;
  };

  for await (const raw of readLines(file)) {
    inputLines += 1;
    const line = normalizeText(raw);
    if (!line) {
      if (buffer) {
        await flush(buffer);
        buffer = '';
      }
      continue;
    }

    if (!rewrap) {
      await flush(line);
      continue;
    }
    if (!isLatinText(line) || looksLikeCorruption(line)) {
      if (buffer) {
        await flush(buffer);
        buffer = '';
      }
      await flush(line);
      continue;
    }

    if (!buffer) {
      buffer = line;
      if (isTerminal(buffer)) {
        await flush(buffer);
        buffer = '';
      }
      continue;
    }
    if (isTerminal(buffer)) {
      await flush(buffer);
      buffer = line;
      if (isTerminal(buffer)) {
        await flush(buffer);
        buffer = '';
      }
      continue;
    }
    if (buffer.length + 1 + line.length <= options.maxChars) {
      buffer += ` ${line}`;
      if (isTerminal(buffer)) {
        await flush(buffer);
        buffer = '';
      }
    } else {
      await flush(buffer);
      buffer = line;
      if (isTerminal(buffer)) {
        await flush(buffer);
        buffer = '';
      }
    }
  }
  if (buffer) await flush(buffer);

  stats.path = source;
  stats.inputLines = inputLines;
  stats.records = records;
  stats.dropped = dropped;
  stats.rewrapped = rewrap;
}

async function processTranslations(
  file: string,
  source: string,
  options: { maxChars: number },
  writer: JsonlWriter,
  seenExact: Set<string>,
  pairDirections: Map<string, number>,
  stats: TranslationStats,
  counters: SplitCounters,
): Promise<void> {
  const dropped: DropCounts = {};

  for await (const raw of readLines(file)) {
    stats.inputRecords += 1;
    if (!raw.trim()) {
      bump(dropped, 'empty');
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      bump(dropped, 'malformed');
      continue;
    }
    if (typeof parsed !== 'object' || parsed === null) {
      bump(dropped, 'malformed');
      continue;
    }
    const record = parsed as Record<string, unknown>;
    const instruction = normalizeText(typeof record.instruction === 'string' ? record.instruction : '');
    const input = normalizeText(typeof record.input === 'string' ? record.input : '');
    const output = normalizeText(typeof record.output === 'string' ? record.output : '');
    if (!instruction || !input || !output) {
      bump(dropped, 'empty');
      continue;
    }

    const direction: TranslationDirection | null = /English text to Zomi/i.test(instruction)
      ? 'en2zomi'
      : /Zomi text to English/i.test(instruction)
        ? 'zomi2en'
        : null;
    if (!direction) {
      bump(dropped, 'unknownInstruction');
      continue;
    }
    if (!isLatinText(input) || !isLatinText(output)) {
      bump(dropped, 'script');
      continue;
    }
    if (input.length > options.maxChars || output.length > options.maxChars) {
      bump(dropped, 'long');
      continue;
    }
    if (looksLikeCorruption(input) || looksLikeCorruption(output)) {
      bump(dropped, 'corrupt');
      continue;
    }

    const pairId = sha256([input, output].sort().join('\u0000'));
    const id = sha256(`${direction}\u0000${input}\u0000${output}`);
    if (seenExact.has(id)) {
      stats.duplicates += 1;
      continue;
    }
    seenExact.add(id);

    const bit = direction === 'en2zomi' ? 1 : 2;
    pairDirections.set(pairId, (pairDirections.get(pairId) ?? 0) | bit);

    const split = splitFor(pairId);
    await writer.write({ id, pairId, direction, sourceText: input, targetText: output, source, split });
    recordSplit(counters, 'translations', split);
    stats.kept += 1;
    stats.byDirection[direction] = (stats.byDirection[direction] ?? 0) + 1;
  }

  stats.path = source;
  stats.dropped = dropped;
  stats.uniquePairs = pairDirections.size;
  stats.pairsBothDirections = [...pairDirections.values()].filter((mask) => mask === 3).length;
}

async function writeManifest(dir: string): Promise<void> {
  const lines: string[] = [];
  for (const file of OUTPUT_FILES) lines.push(`${await sha256File(join(dir, file))}  ${file}`);
  writeFileSync(join(dir, 'manifest.sha256'), `${lines.join('\n')}\n`);
}

function formatDropped(dropped: DropCounts): string {
  const entries = Object.entries(dropped).filter(([, count]) => count > 0);
  if (entries.length === 0) return '0';
  return entries.map(([reason, count]) => `${reason}: ${count}`).join(', ');
}

function renderReportMarkdown(report: CurationReport): string {
  const lines: string[] = [];
  lines.push('# Zomi curation report', '');
  lines.push(`Pipeline: \`${report.pipeline}\` v${report.version}`, '');
  lines.push('## Config', '');
  lines.push(`- prose length: ${report.config.minChars}–${report.config.maxChars} characters`);
  lines.push(`- conversational length: ${report.config.conversationalMinChars}–${report.config.conversationalMaxChars} characters`);
  lines.push(`- translation length: up to ${report.config.translationMaxChars} characters per side`);
  lines.push(`- rewrapping: ${report.config.rewrap ? 'on (sources under 60% sentence-final lines)' : 'off'}`);
  lines.push('');
  lines.push('## Input', '');
  lines.push('| file | bytes | sha256 | kind |');
  lines.push('| --- | ---: | --- | --- |');
  for (const file of report.input.files) {
    lines.push(`| \`${file.path}\` | ${file.bytes} | \`${file.sha256}\` | ${file.kind} |`);
  }
  for (const warning of report.input.warnings) lines.push('', `> ${warning}`);
  lines.push('');
  lines.push('## Prose', '');
  lines.push('| source | input lines | records | kept | duplicates | dropped | rewrapped |');
  lines.push('| --- | ---: | ---: | ---: | ---: | --- | --- |');
  for (const file of report.prose.files) {
    lines.push(
      `| \`${file.path}\` | ${file.inputLines} | ${file.records} | ${file.kept} | ${file.duplicates} | ${formatDropped(file.dropped)} | ${file.rewrapped ? 'yes' : 'no'} |`,
    );
  }
  lines.push(
    `| **total** |  |  | **${report.prose.kept}** | **${report.prose.duplicates}** | ${formatDropped(report.prose.dropped)} |  |`,
  );
  lines.push('');
  lines.push('## Translations', '');
  lines.push(`- input records: ${report.translations.inputRecords}`);
  lines.push(`- kept: ${report.translations.kept}`);
  lines.push(`- duplicates: ${report.translations.duplicates}`);
  lines.push(`- dropped: ${formatDropped(report.translations.dropped)}`);
  lines.push(`- unique pairs: ${report.translations.uniquePairs}`);
  lines.push(`- pairs with both directions: ${report.translations.pairsBothDirections}`);
  lines.push(
    `- by direction: en2zomi ${report.translations.byDirection.en2zomi ?? 0}, zomi2en ${report.translations.byDirection.zomi2en ?? 0}`,
  );
  lines.push('');
  lines.push('## Conversational', '');
  if (report.conversational.files.length === 0) {
    lines.push('No conversational file was present.');
  } else {
    lines.push('| source | input lines | records | kept | duplicates | dropped | rewrapped |');
    lines.push('| --- | ---: | ---: | ---: | ---: | --- | --- |');
    for (const file of report.conversational.files) {
      lines.push(
        `| \`${file.path}\` | ${file.inputLines} | ${file.records} | ${file.kept} | ${file.duplicates} | ${formatDropped(file.dropped)} | ${file.rewrapped ? 'yes' : 'no'} |`,
      );
    }
    lines.push(
      `| **total** |  |  | **${report.conversational.kept}** | **${report.conversational.duplicates}** | ${formatDropped(report.conversational.dropped)} |  |`,
    );
  }
  lines.push('');
  lines.push('## Splits', '');
  lines.push('| split | prose | translations | conversational | total |');
  lines.push('| --- | ---: | ---: | ---: | ---: |');
  for (const split of ['train', 'dev', 'test'] as const) {
    const prose = report.splits.byKind.prose[split] ?? 0;
    const translations = report.splits.byKind.translations[split] ?? 0;
    const conversational = report.splits.byKind.conversational[split] ?? 0;
    lines.push(`| ${split} | ${prose} | ${translations} | ${conversational} | ${prose + translations + conversational} |`);
  }
  lines.push(
    `| **total** | **${report.outputs.prose}** | **${report.outputs.translations}** | **${report.outputs.conversational}** | **${report.outputs.total}** |`,
  );
  lines.push('');
  lines.push('## Outputs', '');
  lines.push('| file | bytes | sha256 |');
  lines.push('| --- | ---: | --- |');
  for (const file of report.files) lines.push(`| \`${file.path}\` | ${file.bytes} | \`${file.sha256}\` |`);
  lines.push('');
  lines.push('Also written: `report.json`, `report.md`, and `manifest.sha256`.');
  lines.push('');
  return lines.join('\n');
}

export async function runCuration(options: ResolvedOptions): Promise<{ report: CurationReport; out: string }> {
  const input = resolve(options.input);
  const out = resolve(options.out);
  if (!existsSync(input) || !statSync(input).isDirectory()) throw new Error(`input directory not found: ${input}`);
  const dataDir = join(input, 'data');
  if (!existsSync(dataDir) || !statSync(dataDir).isDirectory()) throw new Error(`missing data directory: ${dataDir}`);

  const proseFiles = readdirSync(dataDir)
    .filter((name) => /^zomi_clean_.*\.txt$/.test(name))
    .sort()
    .map((name) => join(dataDir, name));
  const translationPath = join(dataDir, 'zomi_instructions.jsonl');
  const conversationalPath = join(dataDir, 'conversational_zomi_yt.txt');
  if (proseFiles.length === 0) throw new Error('no zomi_clean_*.txt files found in input/data');
  if (!existsSync(translationPath)) throw new Error(`missing translation file: ${translationPath}`);

  const warnings: string[] = [];
  const conversationalFile = existsSync(conversationalPath) ? conversationalPath : null;
  if (!conversationalFile) warnings.push('conversational_zomi_yt.txt not found; skipped');

  const inputFiles: InputFile[] = [];
  for (const file of [...proseFiles, translationPath, ...(conversationalFile ? [conversationalFile] : [])]) {
    inputFiles.push({
      path: relative(input, file),
      bytes: statSync(file).size,
      sha256: await sha256File(file),
      kind: file === translationPath ? 'translations' : file === conversationalFile ? 'conversational' : 'prose',
    });
  }

  mkdirSync(dirname(out), { recursive: true });
  const staging = mkdtempSync(join(dirname(out), `.${basename(out)}.tmp-`));
  try {
    const proseWriter = new JsonlWriter(join(staging, 'prose.jsonl'));
    const translationWriter = new JsonlWriter(join(staging, 'translations.jsonl'));
    const conversationalWriter = new JsonlWriter(join(staging, 'conversational.jsonl'));
    const seenProse = new Set<string>();
    const seenTranslations = new Set<string>();
    const pairDirections = new Map<string, number>();
    const splitCounters = emptySplitCounters();
    const proseStats: ProseSourceStats[] = [];
    const conversationalStats: ProseSourceStats[] = [];

    for (const file of proseFiles) {
      const stats: ProseSourceStats = {
        path: relative(input, file),
        inputLines: 0,
        records: 0,
        kept: 0,
        duplicates: 0,
        dropped: {},
        rewrapped: false,
      };
      await processProseFile(
        file,
        relative(input, file),
        { minChars: options.minChars, maxChars: options.maxChars, rewrap: options.rewrap },
        proseWriter,
        seenProse,
        stats,
        splitCounters,
        'prose',
      );
      proseStats.push(stats);
    }

    const translationStats: TranslationStats = {
      path: relative(input, translationPath),
      inputRecords: 0,
      kept: 0,
      duplicates: 0,
      dropped: {},
      uniquePairs: 0,
      pairsBothDirections: 0,
      byDirection: { en2zomi: 0, zomi2en: 0 },
    };
    await processTranslations(
      translationPath,
      relative(input, translationPath),
      { maxChars: options.translationMaxChars },
      translationWriter,
      seenTranslations,
      pairDirections,
      translationStats,
      splitCounters,
    );

    if (conversationalFile) {
      const stats: ProseSourceStats = {
        path: relative(input, conversationalFile),
        inputLines: 0,
        records: 0,
        kept: 0,
        duplicates: 0,
        dropped: {},
        rewrapped: false,
      };
      await processProseFile(
        conversationalFile,
        relative(input, conversationalFile),
        { minChars: options.conversationalMinChars, maxChars: options.conversationalMaxChars, rewrap: false },
        conversationalWriter,
        seenProse,
        stats,
        splitCounters,
        'conversational',
      );
      conversationalStats.push(stats);
    }

    await proseWriter.close();
    await translationWriter.close();
    await conversationalWriter.close();

    const sum = (files: ProseSourceStats[]) => {
      const dropped: DropCounts = {};
      let kept = 0;
      let duplicates = 0;
      for (const file of files) {
        kept += file.kept;
        duplicates += file.duplicates;
        for (const [reason, count] of Object.entries(file.dropped)) bump(dropped, reason, count);
      }
      return { kept, duplicates, dropped };
    };
    const proseTotals = sum(proseStats);
    const conversationalTotals = sum(conversationalStats);

    const report: CurationReport = {
      pipeline: 'zomi-curation',
      version: 1,
      config: {
        minChars: options.minChars,
        maxChars: options.maxChars,
        conversationalMinChars: options.conversationalMinChars,
        conversationalMaxChars: options.conversationalMaxChars,
        rewrap: options.rewrap,
        translationMaxChars: options.translationMaxChars,
      },
      input: { files: inputFiles, warnings },
      prose: { files: proseStats, ...proseTotals },
      translations: translationStats,
      conversational: { files: conversationalStats, ...conversationalTotals },
      outputs: {
        prose: proseTotals.kept,
        translations: translationStats.kept,
        conversational: conversationalTotals.kept,
        total: proseTotals.kept + translationStats.kept + conversationalTotals.kept,
      },
      splits: splitCounters,
      files: [],
    };

    const files: OutputFile[] = [];
    for (const file of DATA_OUTPUTS) {
      const path = join(staging, file);
      files.push({ path: file, bytes: statSync(path).size, sha256: await sha256File(path) });
    }
    report.files = files;
    writeFileSync(join(staging, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(join(staging, 'report.md'), renderReportMarkdown(report));
    await writeManifest(staging);

    mkdirSync(out, { recursive: true });
    for (const file of OUTPUT_FILES) renameSync(join(staging, file), join(out, file));
    renameSync(join(staging, 'manifest.sha256'), join(out, 'manifest.sha256'));
    return { report, out };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function manifestDiff(existing: string, fresh: string): string {
  const parse = (text: string): Map<string, string> =>
    new Map(
      text
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const separator = line.indexOf('  ');
          return [line.slice(separator + 2), line.slice(0, separator)];
        }),
    );
  const left = parse(existing);
  const right = parse(fresh);
  const parts: string[] = [];
  for (const file of right.keys()) {
    if (!left.has(file)) parts.push(`missing: ${file}`);
    else if (left.get(file) !== right.get(file)) parts.push(`changed: ${file}`);
  }
  for (const file of left.keys()) if (!right.has(file)) parts.push(`only in the existing output: ${file}`);
  return parts.length ? ` (${parts.join('; ')})` : '';
}

async function verifyManifest(dir: string): Promise<void> {
  const manifest = join(dir, 'manifest.sha256');
  if (!existsSync(manifest)) throw new Error(`missing manifest: ${manifest}`);
  for (const line of readFileSync(manifest, 'utf8').split('\n')) {
    if (!line) continue;
    const separator = line.indexOf('  ');
    const expected = line.slice(0, separator);
    const file = line.slice(separator + 2);
    const path = join(dir, file);
    if (!existsSync(path)) throw new Error(`missing output: ${file}`);
    if ((await sha256File(path)) !== expected) throw new Error(`${file} does not match manifest.sha256`);
  }
}

export async function checkOutputs(options: ResolvedOptions): Promise<void> {
  const manifest = join(options.out, 'manifest.sha256');
  if (!existsSync(manifest)) throw new Error(`--check needs a curated output with manifest.sha256: ${options.out}`);
  await verifyManifest(options.out);
  const temp = mkdtempSync(join(tmpdir(), 'zomi-curate-check-'));
  try {
    await runCuration({ ...options, out: temp });
    const current = readFileSync(manifest, 'utf8');
    const fresh = readFileSync(join(temp, 'manifest.sha256'), 'utf8');
    if (current !== fresh) throw new Error(`curated output is stale or edited${manifestDiff(current, fresh)}`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function parseInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${flag} needs a positive integer`);
  return parsed;
}

function parseOptions(argv: string[]): ResolvedOptions & { check: boolean; help: boolean } {
  const options: ResolvedOptions & { check: boolean; help: boolean } = {
    input: DEFAULTS.input,
    out: DEFAULTS.out,
    minChars: DEFAULTS.minChars,
    maxChars: DEFAULTS.maxChars,
    conversationalMinChars: DEFAULTS.conversationalMinChars,
    conversationalMaxChars: DEFAULTS.conversationalMaxChars,
    rewrap: DEFAULTS.rewrap,
    translationMaxChars: DEFAULTS.translationMaxChars,
    check: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = (): string => {
      const next = argv[index + 1];
      if (next === undefined) throw new Error(`${flag} needs a value`);
      index += 1;
      return next;
    };

    switch (flag) {
      case '--input':
        options.input = value();
        break;
      case '--out':
        options.out = value();
        break;
      case '--min-chars':
        options.minChars = parseInteger(value(), '--min-chars');
        break;
      case '--max-chars':
        options.maxChars = parseInteger(value(), '--max-chars');
        break;
      case '--conversational-min-chars':
        options.conversationalMinChars = parseInteger(value(), '--conversational-min-chars');
        break;
      case '--conversational-max-chars':
        options.conversationalMaxChars = parseInteger(value(), '--conversational-max-chars');
        break;
      case '--translation-max-chars':
        options.translationMaxChars = parseInteger(value(), '--translation-max-chars');
        break;
      case '--no-rewrap':
        options.rewrap = false;
        break;
      case '--check':
        options.check = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        throw new Error(`unknown argument: ${flag}`);
    }
  }
  return options;
}

const HELP = `Curates the Zomi dataset into split-ready JSONL files.

Usage: node script/curate-zomi.ts [options]

Options:
  --input <dir>                  dataset snapshot (default: ${DEFAULTS.input})
  --out <dir>                    output directory (default: ${DEFAULTS.out})
  --min-chars <n>                drop prose/comment lines shorter than n (default: ${DEFAULTS.minChars})
  --max-chars <n>                drop prose/comment lines longer than n (default: ${DEFAULTS.maxChars})
  --conversational-min-chars <n> drop comment lines shorter than n (default: ${DEFAULTS.conversationalMinChars})
  --conversational-max-chars <n> drop comment lines longer than n (default: ${DEFAULTS.conversationalMaxChars})
  --translation-max-chars <n>    drop translation sides longer than n (default: ${DEFAULTS.translationMaxChars})
  --no-rewrap                    do not join padded sources
  --check                        rerun into a temp dir and verify --out against the manifest
  -h, --help                     show this help

Outputs: prose.jsonl, translations.jsonl, conversational.jsonl, report.json,
report.md, and manifest.sha256.
`;

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(`${HELP}`);
    return;
  }
  if (options.check) {
    await checkOutputs(options);
    process.stdout.write(`ok: ${options.out} matches the curated outputs\n`);
    return;
  }
  const { report } = await runCuration(options);
  process.stdout.write(`${renderReportMarkdown(report)}\n`);
  process.stdout.write(`Outputs written to ${resolve(options.out)}\n`);
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main().catch((error: unknown) => {
    process.stderr.write(`curate-zomi: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}