#!/usr/bin/env node
/**
 * Formats Zomi (Tedim) text and distills a spelling/style guide from curated data.
 *
 * The formatter is deliberately conservative. It repairs the unambiguous
 * orthography/formatting noise in the corpus (mojibake, curly quotes, the
 * multiple apostrophe styles, spaces before punctuation, invisible characters)
 * and leaves every lexical form, capitalization, and diacritic alone. It never
 * autocorrects a word.
 *
 * The guide is generated from a curated directory (the output of
 * `script/curate-zomi.ts`). It counts records, scripts, issues, final tokens,
 * top words, and spelling/case variants, then writes a Markdown reference.
 * `--check` regenerates the guide and compares it, so a stale guide fails.
 *
 * Run:
 *   node script/zomi-spell.ts format --input <file> --output <file>
 *   node script/zomi-spell.ts analyze --input data/zomi-curated --out data/zomi-spell
 *   node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md
 *   node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md --check
 *
 * Defaults: format reads stdin/writes stdout; analyze/guide read
 * ./data/zomi-curated and write ./data/zomi-spell or
 * ./docs/zomi-spelling-guide.md. Curate first with `npm run zomi:curate`.
 */

import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface VariantForm {
  form: string;
  count: number;
}

export interface VariantGroup {
  key: string;
  forms: VariantForm[];
  total: number;
  example: string;
}

export interface IssueCount {
  issue: string;
  records: number;
}

export interface ScriptCount {
  script: string;
  records: number;
}

export interface NonAsciiChar {
  char: string;
  codepoint: number;
  count: number;
}

export interface TopWord {
  word: string;
  count: number;
}

export interface FinalPunctuation {
  mark: string;
  records: number;
}

export interface SpellReport {
  tool: 'zomi-spelling';
  version: 1;
  input: {
    dir: string;
    proseRecords: number;
    translationRecords: number;
    conversationalRecords: number;
  };
  totals: {
    records: number;
    chars: number;
    tokens: number;
    vocabulary: number;
    averageChars: number;
    averageWords: number;
  };
  issues: IssueCount[];
  scripts: ScriptCount[];
  nonAsciiChars: NonAsciiChar[];
  variants: {
    orthographic: VariantGroup[];
    case: VariantGroup[];
  };
  topWords: TopWord[];
  grammar: {
    finalPunctuation: FinalPunctuation[];
    finalTokens: TopWord[];
  };
}

export interface AnalyzeOptions {
  minVariantCount?: number;
  maxOrthographicVariants?: number;
  maxCaseVariants?: number;
  maxTopWords?: number;
  maxNonAsciiChars?: number;
}

interface VariantEntry {
  first: string;
  total: number;
  forms?: Map<string, number>;
  example?: string;
}

/**
 * Groups surface forms that share a case-folded, ASCII-folded key. The first
 * form is kept without an example; an example is stored only once a second
 * form appears, so variant review gets an example without paying for one per
 * token.
 */
class VariantIndex {
  private entries = new Map<string, VariantEntry>();

  add(key: string, surface: string, context?: { text: string; index: number }): void {
    let entry = this.entries.get(key);
    if (!entry) {
      this.entries.set(key, { first: surface, total: 1 });
      return;
    }
    if (entry.first === surface) {
      entry.total += 1;
      if (entry.forms) entry.forms.set(surface, (entry.forms.get(surface) ?? 0) + 1);
      return;
    }
    entry.total += 1;
    if (!entry.forms) {
      entry.forms = new Map([[entry.first, entry.total - 1]]);
      entry.forms.set(surface, 1);
      entry.example = context ? snippet(context.text, context.index) : '';
      return;
    }
    const known = entry.forms.has(surface);
    entry.forms.set(surface, (entry.forms.get(surface) ?? 0) + 1);
    if (!known && context) entry.example = snippet(context.text, context.index);
  }

  groups(minCount: number): VariantGroup[] {
    const groups: VariantGroup[] = [];
    for (const [key, entry] of this.entries) {
      if (!entry.forms || entry.forms.size < 2) continue;
      const forms = [...entry.forms.entries()]
        .map(([form, count]) => ({ form, count }))
        .sort((a, b) => b.count - a.count || a.form.localeCompare(b.form));
      if (forms.some((form) => form.count < minCount)) continue;
      groups.push({ key, forms, total: entry.total, example: entry.example ?? '' });
    }
    groups.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
    return groups;
  }
}

const MOJIBAKE_MAP: Record<string, string> = {
  '\u00E2\u20AC\u2122': '’',
  '\u00E2\u20AC\u0153': '“',
  '\u00E2\u20AC\u009D': '”',
  '\u00E2\u20AC\u0093': '–',
  '\u00E2\u20AC\u0094': '—',
  '\u00E2\u20AC\u0098': '‘',
  '\u00E2\u20AC\u009E': '„',
  '\u00E2\u20AC\u00A6': '…',
  '\u00C2\u0027': "'",
  '\u00C2\u2019': "'",
  '\u00C2\u2018': "'",
  '\u00C2\u201C': '"',
  '\u00C2\u201D': '"',
  '\u00C2\u201A': "'",
  '\u00C2\u201E': '"',
  '\u00C2\u201F': '"',
};

const MOJIBAKE_RE = new RegExp(
  '\\u00E2\\u20AC(?:[\\u2122\\u0153\\u009D\\u0093\\u0094\\u0098\\u009E\\u00A6])|\\u00C2[\\u0027\\u2018\\u2019\\u201A\\u201C\\u201D\\u201E\\u201F]',
  'g',
);

function repairMojibake(text: string): string {
  return text.replace(MOJIBAKE_RE, (match) => MOJIBAKE_MAP[match] ?? match);
}

const LIGATURES: Record<string, string> = {
  'ß': 'ss',
  'æ': 'ae',
  'œ': 'oe',
  'ø': 'o',
  'đ': 'd',
  'ð': 'd',
  'ħ': 'h',
  'ł': 'l',
  'ŧ': 't',
  'ĳ': 'ij',
};

/** Case-fold and strip combining marks; used only to group variants. */
export function foldAscii(value: string): string {
  let folded = value.toLowerCase();
  folded = folded.replace(/[ßæœøđðħłŧĳ]/g, (char) => LIGATURES[char] ?? char);
  return folded
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}'-]/gu, '');
}

const TOKEN_OR_URL_RE = /(?:https?:\/\/|www\.)\S+|[\p{L}][\p{L}\p{N}'-]*/gu

function tokenizeNormalized(text: string): Array<{ token: string; index: number }> {
  const tokens: Array<{ token: string; index: number }> = [];
  for (const match of text.matchAll(TOKEN_OR_URL_RE)) {
    const value = match[0];
    if (/^(?:https?:\/\/|www\.)/i.test(value)) continue;
    if (/\p{L}/u.test(value)) tokens.push({ token: value, index: match.index });
  }
  return tokens;
}

function snippet(text: string, index: number, radius = 60): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

/**
 * Canonicalizes the corpus's orthographic noise without touching lexical
 * forms. NFC, mojibake repair, invisible-character removal, quote/apostrophe/
 * dash/ellipsis canonicalization, space-before-punctuation removal, and
 * whitespace collapse. URLs are protected from the punctuation/whitespace pass.
 */
export function normalizeText(input: string): string {
  const spaced = input.replace(/\r\n?|[\n\t\f\v]/g, ' ');
  const urls: string[] = [];
  const protectedUrls = spaced.replace(/\b(?:https?:\/\/|www\.)\S+/gi, (url) => {
    const index = urls.push(url) - 1;
    return `\uE000${index}\uE001`;
  });
  const repaired = repairMojibake(protectedUrls).normalize('NFC');
  const cleaned = repaired
    .replace(/[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\uFE00-\uFE0F]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u2018\u2019\u201B\u02BC]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"')
    .replace(/[\u2013\u2014\u2212\u2010\u2011\u2012\u2015]/g, '-')
    .replace(/\u2026/g, '...');

  const unspaced = cleaned
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return unspaced.replace(/\uE000(\d+)\uE001/g, (_, index: string) => urls[Number(index)] ?? '');
}

function isPureCase(group: VariantGroup): boolean {
  const lowered = new Set(group.forms.map((form) => form.form.toLowerCase()));
  return lowered.size === 1;
}

function displayChar(char: string): string {
  const code = char.codePointAt(0) ?? 0;
  if (code < 0x20 || (code >= 0x7F && code <= 0x9F) || /[\u200B-\u200F\u202A-\u202E\uFEFF]/.test(char)) {
    return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return char;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function markdownTable(headers: string[], rows: string[][]): string {
  const body = rows.length > 0 ? rows.map((row) => `| ${row.map(escapeCell).join(' | ')} |`) : ['| — | — |'];
  return [`| ${headers.map(escapeCell).join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`, ...body].join('\n');
}

function countLabel(value: number): string {
  return value.toLocaleString('en-US');
}

function share(part: number, whole: number): string {
  return whole === 0 ? '0.0%' : `${((part / whole) * 100).toFixed(1)}%`;
}

function shorten(value: string, limit = 180): string {
  return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
}

function variantRow(group: VariantGroup): string[] {
  return [
    `\`${group.key}\``,
    group.forms.map((form) => `${form.form} × ${countLabel(form.count)}`).join(', '),
    countLabel(group.total),
    shorten(group.example) || '—',
  ];
}

async function* readJsonlRecords(filePath: string): AsyncGenerator<Record<string, unknown>> {
  const stream = createReadStream(filePath, { encoding: 'utf8' });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  let lineNumber = 0;
  for await (const line of lines) {
    lineNumber += 1;
    if (line.trim() === '') continue;
    try {
      yield JSON.parse(line) as Record<string, unknown>;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${filePath}:${lineNumber}: invalid JSON: ${reason}`);
    }
  }
}

async function countJsonl(filePath: string): Promise<number> {
  if (!existsSync(filePath)) return 0;
  let count = 0;
  for await (const _record of readJsonlRecords(filePath)) count += 1;
  return count;
}

const SCRIPT_RANGES: Array<[string, [number, number]]> = [
  ['myanmar', [0x1000, 0x109f]],
  ['cyrillic', [0x0400, 0x04ff]],
  ['cyrillic-ext', [0x0500, 0x052f]],
  ['armenian', [0x0530, 0x058f]],
  ['hebrew', [0x0590, 0x05ff]],
  ['arabic', [0x0600, 0x06ff]],
  ['devanagari', [0x0900, 0x097f]],
  ['thai', [0x0e00, 0x0e7f]],
  ['kana', [0x3040, 0x30ff]],
  ['cjk', [0x3400, 0x9fff]],
  ['hangul', [0xac00, 0xd7af]],
];

const CURLY_QUOTE_RE = /[\u2018\u2019\u201C\u201D\u201E\u201F\u00AB\u00BB]/;
const BIDI_RE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;
const URL_RE = /\b(?:https?:\/\/|www\.)/i;
const BRACE_RE = /[{}]/;
const SPACE_BEFORE_PUNCT_RE = /\s+[,.;:!?]/;

/** Analyzes a curated directory (prose.jsonl plus optional translations/conversational). */
export async function analyzeCurated(inputDir: string, options: AnalyzeOptions = {}): Promise<SpellReport> {
  const dir = resolve(inputDir);
  const prosePath = join(dir, 'prose.jsonl');
  if (!existsSync(prosePath)) {
    throw new Error(`${prosePath} not found; run the curation pipeline first (npm run zomi:curate)`);
  }
  const minVariantCount = options.minVariantCount ?? 10;
  const maxTopWords = options.maxTopWords ?? 200;
  const maxNonAsciiChars = options.maxNonAsciiChars ?? 40;

  const wordCounts = new Map<string, number>();
  const variantIndex = new VariantIndex();
  const issueCounts = new Map<string, number>();
  const scriptCounts = new Map<string, number>();
  const nonAsciiCounts = new Map<string, number>();
  const finalPunctuation = new Map<string, number>([
    ['.', 0],
    ['?', 0],
    ['!', 0],
    ['other', 0],
  ]);
  const finalTokens = new Map<string, number>();

  let records = 0;
  let chars = 0;
  let tokens = 0;

  const noteIssue = (issue: string): void => {
    issueCounts.set(issue, (issueCounts.get(issue) ?? 0) + 1);
  };

  for await (const record of readJsonlRecords(prosePath)) {
    const raw = typeof record.text === 'string' ? record.text : '';
    const normalized = normalizeText(raw);
    records += 1;
    chars += normalized.length;

    if (repairMojibake(raw) !== raw) noteIssue('mojibake');
    if (CURLY_QUOTE_RE.test(raw)) noteIssue('curly quotes');
    if (BIDI_RE.test(raw)) noteIssue('bidi/zero-width');
    if (URL_RE.test(raw)) noteIssue('URLs');
    if (BRACE_RE.test(raw)) noteIssue('braces/code');
    if (SPACE_BEFORE_PUNCT_RE.test(raw)) noteIssue('space before punctuation');

    const recordScripts = new Set<string>();
    let hasLatinDiacritic = false;
    for (const char of raw) {
      const code = char.codePointAt(0) ?? 0;
      if (code <= 0x7f) continue;
      nonAsciiCounts.set(char, (nonAsciiCounts.get(char) ?? 0) + 1);
      if (/\p{L}/u.test(char)) {
        if ((code >= 0x00c0 && code <= 0x024f) || (code >= 0x1e00 && code <= 0x1fff)) {
          hasLatinDiacritic = true;
        }
        for (const [name, [start, end]] of SCRIPT_RANGES) {
          if (code >= start && code <= end) recordScripts.add(name);
        }
      }
    }
    if (hasLatinDiacritic) recordScripts.add('latin-diacritics');
    for (const script of recordScripts) {
      scriptCounts.set(script, (scriptCounts.get(script) ?? 0) + 1);
    }

    const tokensHere = tokenizeNormalized(normalized);
    tokens += tokensHere.length;
    for (const { token, index } of tokensHere) {
      wordCounts.set(token, (wordCounts.get(token) ?? 0) + 1);
      const key = foldAscii(token.toLowerCase());
      if (key !== '') variantIndex.add(key, token, { text: normalized, index });
    }

    const withoutClosing = normalized.replace(/["')\]]+$/u, '');
    const last = withoutClosing.slice(-1);
    const mark = last === '.' || last === '?' || last === '!' ? last : 'other';
    finalPunctuation.set(mark, (finalPunctuation.get(mark) ?? 0) + 1);

    const finalToken = tokensHere.at(-1)?.token.toLowerCase();
    if (finalToken) finalTokens.set(finalToken, (finalTokens.get(finalToken) ?? 0) + 1);
  }

  const allVariants = variantIndex.groups(minVariantCount);
  const variants = {
    orthographic: allVariants.filter((group) => !isPureCase(group)).slice(0, options.maxOrthographicVariants ?? 200),
    case: allVariants.filter((group) => isPureCase(group)).slice(0, options.maxCaseVariants ?? 200),
  };

  const topWords = [...wordCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, maxTopWords)
    .map(([word, count]) => ({ word, count }));

  const finalPunctuationList = [...finalPunctuation.entries()]
    .map(([mark, count]) => ({ mark, records: count }))
    .sort((a, b) => b.records - a.records || a.mark.localeCompare(b.mark));

  const finalTokenList = [...finalTokens.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 30)
    .map(([word, count]) => ({ word, count }));

  const nonAsciiChars = [...nonAsciiCounts.entries()]
    .map(([char, count]) => ({ char, codepoint: char.codePointAt(0) ?? 0, count }))
    .sort((a, b) => b.count - a.count || a.char.localeCompare(b.char))
    .slice(0, maxNonAsciiChars);

  return {
    tool: 'zomi-spelling',
    version: 1,
    input: {
    dir: inputDir,
      proseRecords: records,
      translationRecords: await countJsonl(join(dir, 'translations.jsonl')),
      conversationalRecords: await countJsonl(join(dir, 'conversational.jsonl')),
    },
    totals: {
      records,
      chars,
      tokens,
      vocabulary: wordCounts.size,
      averageChars: records === 0 ? 0 : Math.round((chars / records) * 10) / 10,
      averageWords: records === 0 ? 0 : Math.round((tokens / records) * 10) / 10,
    },
    issues: [...issueCounts.entries()]
      .map(([issue, count]) => ({ issue, records: count }))
      .sort((a, b) => b.records - a.records || a.issue.localeCompare(b.issue)),
    scripts: [...scriptCounts.entries()]
      .map(([script, count]) => ({ script, records: count }))
      .sort((a, b) => b.records - a.records || a.script.localeCompare(b.script)),
    nonAsciiChars,
    variants,
    topWords,
    grammar: { finalPunctuation: finalPunctuationList, finalTokens: finalTokenList },
  };
}

export function formatJsonlText(input: string): string {
  return input
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const record = JSON.parse(line) as Record<string, unknown>;
      if (typeof record.text !== 'string') return line;
      const text = normalizeText(record.text);
      const next: Record<string, unknown> = { ...record, text };
      if (typeof next.chars === 'number') next.chars = text.length;
      return JSON.stringify(next);
    })
    .join('\n') + '\n';
}

export function formatPlainText(input: string): string {
  return normalizeText(input);
}

export function buildGuide(report: SpellReport, options: AnalyzeOptions = {}): string {
  const maxTopWords = options.maxTopWords ?? 100;
  const maxOrthographic = options.maxOrthographicVariants ?? 40;
  const maxCase = options.maxCaseVariants ?? 20;
  const maxNonAscii = options.maxNonAsciiChars ?? 25;
  const records = report.totals.records;

  const issueRows = report.issues.map((issue) => [issue.issue, countLabel(issue.records), share(issue.records, records)]);
  const scriptRows = report.scripts.map((script) => [script.script, countLabel(script.records), share(script.records, records)]);
  const charRows = report.nonAsciiChars.slice(0, maxNonAscii).map((char) => [
    char.char === '' ? '—' : displayChar(char.char),
    `U+${char.codepoint.toString(16).toUpperCase().padStart(4, '0')}`,
    countLabel(char.count),
  ]);
  const punctuationRows = report.grammar.finalPunctuation.map((item) => [
    item.mark === 'other' ? 'other/no terminal mark' : `\`${item.mark}\``,
    countLabel(item.records),
    share(item.records, records),
  ]);
  const finalTokenRows = report.grammar.finalTokens.slice(0, 20).map((item) => [
    `\`${item.word}\``,
    countLabel(item.count),
    share(item.count, records),
  ]);
  const wordRows = report.topWords.slice(0, maxTopWords).map((item) => [`\`${item.word}\``, countLabel(item.count)]);
  const orthographicRows = report.variants.orthographic.slice(0, maxOrthographic).map(variantRow);
  const caseRows = report.variants.case.slice(0, maxCase).map(variantRow);

  return `# Zomi (Tedim) spelling and style guide

Distilled from the curated CC0 Zomi snapshot by \`script/zomi-spell.ts\`.
This is a **descriptive** reference: it records how this corpus spells and words
things and normalizes only unambiguous orthography. It is not a dictionary, a
prescriptive standard, or a grammar textbook. Before a "masterpiece" is
published, a native speaker or dialect editor should review the variant tables
and the choices below.

## Current snapshot

- Prose records analyzed: ${countLabel(report.input.proseRecords)}
- Translation records: ${countLabel(report.input.translationRecords)}
- Conversational records: ${countLabel(report.input.conversationalRecords)}
- Tokens: ${countLabel(report.totals.tokens)}
- Vocabulary (surface forms): ${countLabel(report.totals.vocabulary)}
- Average record: ${report.totals.averageChars} characters / ${report.totals.averageWords} tokens

## What this is, and what it is not

Is:

- a deterministic formatter for unambiguous spelling/formatting noise in the corpus;
- a variant-review list generated from observed frequencies;
- a distilled orthography/style note with counts and caveats.

Is not:

- an autocorrector: it does not choose a spelling for a word and never rewrites a lexical form;
- a dialect standard: the corpus contains more than one orthographic habit and a lot of non-Zomi material;
- a grammar description: it has parallel translations but no morphological annotations or treebank.

## Run it

Curate first, then format or regenerate the guide:

\`\`\`sh
npm run zomi:curate -- --input /path/to/zomi-dataset --out data/zomi-curated
npm run zomi:spell
npm run zomi:spell:check
\`\`\`

Or directly:

\`\`\`sh
node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md
node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md --check
node script/zomi-spell.ts analyze --input data/zomi-curated --out data/zomi-spell
node script/zomi-spell.ts format --input corpus.txt --output corpus.fmt.txt
node script/zomi-spell.ts format --input corpus.jsonl --output corpus.fmt.jsonl
\`\`\`

\`zomi:spell\` defaults to \`data/zomi-curated\` and
\`docs/zomi-spelling-guide.md\`. \`format\` reads stdin and writes stdout when
no output path is given; auto-detects JSONL when the first non-space character
is a JSON object.

## What the formatter changes

1. Normalizes to NFC and repairs the observed mojibake: \`â€™\` to an apostrophe,
   \`â€œ\`/\`â€\` + U+009D to double quotes, \`â€˜\` to a single quote, and the
   \`Â'\`/\`Â“\` variants to ASCII apostrophes/quotes.
2. Removes invisible/control characters: soft hyphen, zero-width and bidi
   controls, BOM, variation selectors, and remaining C0/C1 controls.
3. Canonicalizes apostrophes/quotes (\`' ' ‛ ʼ\` → \`'\`,
   \`“ ” „ ‟ « »\` → \`"\`), dashes/minus/hyphens (\`– — − ‐ ‑ ‒ ―\` → \`-\`),
   and \`…\` → \`...\`.
4. Removes spaces before \`.,!?;:\` and collapses whitespace, trimming the ends.
5. Leaves URLs untouched during the punctuation/whitespace pass.

It does not:

- change word forms, capitalization, or lexical choices;
- fold or remove diacritics; circumflex is genuine in Zomi (\`kâng\`, \`dâl\`);
- translate, filter by language, or drop records;
- rewrite URLs.

A prescriptive standard should be a separate, reviewed mapping with a diff and
tests. Do not bake it into this formatter.

## Observed orthography

### What the corpus contains

Issue counts over prose records (a record can have more than one issue, so the
rows sum to more than the record count):

${markdownTable(['issue', 'records', 'share'], issueRows)}

Script counts over prose records (a record can appear in more than one row):

${markdownTable(['script or mark', 'records', 'share'], scriptRows)}

Most frequent non-ASCII characters in the raw prose:

${markdownTable(['character', 'codepoint', 'count'], charRows)}

Interpretation:

- Core Zomi prose here is mostly ASCII Latin. The apostrophe appears in
  several styles (\`'\`, \`’\`, \`‘\`, \`ʼ\`, and the mojibake \`Â'\`); the formatter
  maps the observed variants to ASCII \`'\`.
- Circumflex is genuine, not only noise: \`kâng\`, \`dâl\`, and similar forms
  occur. The formatter preserves diacritics.
- The corpus also contains dictionary entries, linguistic notes, Burmese, and
  other languages. The formatter reports those records; it does not silently
  delete them. Decide treatment in review, not in the formatter.

## Variant review

Method: tokenize normalized prose, group surfaces that share a
case-folded/ASCII-folded key, and report groups where every form occurs at
least the minimum count (default 10). "Orthographic" groups are not pure case
differences; "case" groups differ only by case. The formatter never rewrites
these groups.

${markdownTable(
  ['key', 'forms (form × count)', 'total', 'example'],
  orthographicRows,
)}

Many of these groups are foreign or linguistic material (German, French,
Vietnamese, names, IPA/transliteration) rather than Zomi spelling variants;
the Zomi-looking circumflex pairs are mixed in. Review by source and example,
not frequency alone.

Case differences (sentence-initial and proper-noun capitalization are common;
the formatter preserves case):

${markdownTable(
  ['key', 'forms (form × count)', 'total', 'example'],
  caseRows,
)}

How to review:

1. Choose the dialect/orthography standard (for example Tedim) and whether
   diacritics are used.
2. Read the examples. Frequency alone can favor an OCR error or a foreign
   borrowing.
3. Decide per family, then apply reviewed mappings in a separate step with a
   diff and tests. Keep rejected variants in this report for audit.

## Formatting observations

Final punctuation over prose records:

${markdownTable(['final mark', 'records', 'share'], punctuationRows)}

Final tokens (top 20):

${markdownTable(['final token', 'count', 'share of records'], finalTokenRows)}

Observations:

- \`hi\` dominates the final-token profile, with \`hiam\`, \`in\`, \`maw\`, and
  others following. That is a surface observation about clause/sentence-final
  particles, not a complete grammar.
- Most prose ends in \`.\`; a smaller share ends in \`?\` or \`!\`, and a notable
  share has no terminal punctuation (often short, list, or dictionary lines).
- Token frequencies mix prose, dictionary entries, linguistic notes, and foreign
  material, so use them as a profile, not as a frequency dictionary.

## Core word profile

Top ${Math.min(maxTopWords, report.topWords.length)} tokens by corpus frequency:

${markdownTable(['token', 'count'], wordRows)}

This is corpus frequency, not dictionary frequency. It includes function words,
names, and foreign tokens. It is a starting point for a core lexicon, not a
lexicon: a real core list needs glosses, parts of speech, and dialect notes.

## Grammar notes (surface only)

- The final-particle and final-punctuation tables above are the strongest
  grammar-adjacent signals in this data: \`hi\` and its compounds dominate
  final position, and most sentences end in a period.
- The corpus lacks morphology, syntax annotations, a treebank, dialect labels,
  and native-speaker judgments. The translation file gives parallel text but no
  alignment. This guide therefore does not claim word order, case marking,
  negation, or tense rules.
- For grammar tooling next, add an annotation layer (POS/morphology/parallel
  alignment) and derive patterns with held-out validation. Do not infer rules
  from raw frequency alone.

## Before a masterpiece: checklist

- [ ] Choose the dialect/orthography standard and whether diacritics are used.
- [ ] Run \`npm run zomi:curate\` and \`npm run zomi:spell\` on the exact snapshot.
- [ ] Review the variant tables with a native speaker or dialect editor and record decisions.
- [ ] Decide treatment of foreign/linguistic material, proper nouns, and abbreviations.
- [ ] Apply reviewed mappings separately; diff the output; spot-check URLs, code, quotes, and apostrophes.
- [ ] Run \`npm run zomi:spell:check\` after any data or guide change.
- [ ] Record provenance, license, and snapshot hashes.

## Limitations and provenance

- Descriptive, not prescriptive; no auto-correct.
- The corpus mixes Zomi prose with dictionary/linguistic material and other
  languages; contamination counts are reported, not removed.
- The guide is generated from the curated snapshot. It goes stale when the data
  or thresholds change; \`--check\` fails until regenerated.
- The Zomi snapshot is CC0-1.0 (verify the dataset card/license for your use);
  raw and curated data are gitignored.
`;
}

export async function writeGuide(
  inputDir: string,
  outFile: string,
  options: AnalyzeOptions = {},
): Promise<{ report: SpellReport; guide: string }> {
  const report = await analyzeCurated(inputDir, options);
  const guide = buildGuide(report, options);
  writeFileSync(outFile, guide);
  return { report, guide };
}

const KNOWN_OPTIONS = new Set([
  'input',
  'output',
  'out',
  'min-variant-count',
  'max-top-words',
  'max-non-ascii-chars',
  'max-orthographic-variants',
  'max-case-variants',
]);

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const options: Record<string, string> = {};
  let check = false;
  let jsonl = false;
  let command: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      check = true;
      continue;
    }
    if (arg === '--jsonl') {
      jsonl = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      process.stdout.write(helpText());
      return;
    }
    if (arg === '--version') {
      process.stdout.write('zomi-spell 1.0.0\n');
      return;
    }
    if (!arg.startsWith('--')) {
      if (command === undefined) command = arg;
      else throw new Error(`unexpected argument ${arg}`);
      continue;
    }
    if (!KNOWN_OPTIONS.has(arg.slice(2).split('=')[0])) throw new Error(`unknown option ${arg}`);
    const eq = arg.indexOf('=');
    const key = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    let value: string;
    if (eq === -1) {
      value = argv[i + 1] ?? '';
      if (value === '' || value.startsWith('--')) throw new Error(`missing value for ${arg}`);
      i += 1;
    } else {
      value = arg.slice(eq + 1);
    }
    options[key] = value;
  }
  const commandName = command ?? 'guide';
  if (!['format', 'analyze', 'guide'].includes(commandName)) {
    throw new Error(`unknown command ${commandName}; use --help`);
  }

  if (commandName === 'format') {
    const input = options.input ?? '-';
    const output = options.output;
    const raw = input === '-' ? readFileSync(0, 'utf8') : readFileSync(resolve(input), 'utf8');
    const isJsonl = jsonl || looksLikeJsonl(raw);
    const result = isJsonl ? formatJsonlText(raw) : formatPlainText(raw);
    if (output) {
      mkdirSync(dirname(resolve(output)), { recursive: true });
      writeFileSync(resolve(output), result);
      process.stdout.write(`wrote ${output}\n`);
    } else {
      process.stdout.write(result);
    }
    return;
  }

  if (commandName === 'analyze' || commandName === 'guide') {
    const input = options.input ?? 'data/zomi-curated';
    const numberOption = (name: string, fallback: number): number => {
      const value = options[name];
      if (value === undefined) return fallback;
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`--${name} must be a positive number`);
      return parsed;
    };
    const analyzeOptions = {
      minVariantCount: numberOption('min-variant-count', 10),
      maxTopWords: numberOption('max-top-words', 200),
      maxNonAsciiChars: numberOption('max-non-ascii-chars', 40),
      maxOrthographicVariants: numberOption('max-orthographic-variants', 200),
      maxCaseVariants: numberOption('max-case-variants', 200),
    };
    if (commandName === 'analyze') {
      const outDir = resolve(options.out ?? 'data/zomi-spell');
      mkdirSync(outDir, { recursive: true });
      const report = await analyzeCurated(input, analyzeOptions);
      const reportFile = join(outDir, 'spell-report.json');
      const guideFile = join(outDir, 'zomi-spelling-guide.md');
      writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
      writeFileSync(guideFile, buildGuide(report));
      process.stdout.write(`wrote ${reportFile} and ${guideFile}\n`);
      return;
    }
    const outFile = resolve(options.out ?? 'docs/zomi-spelling-guide.md');
    if (check) {
      const current = existsSync(outFile) ? readFileSync(outFile, 'utf8') : '';
      const report = await analyzeCurated(input, analyzeOptions);
      const guide = buildGuide(report, analyzeOptions);
      if (current !== guide) {
        process.stderr.write(`${outFile} is stale; run:\n  node script/zomi-spell.ts guide --input ${input} --out ${outFile}\n`);
        process.exitCode = 1;
        return;
      }
      process.stdout.write(`${outFile} is up to date\n`);
      return;
    }
    const { report } = await writeGuide(input, outFile, analyzeOptions);
    process.stdout.write(
      `wrote ${outFile} (${report.totals.records} prose records, ${report.totals.vocabulary} vocabulary forms)\n`,
    );
    return;
  }

  if (commandName === '--help' || commandName === '-h' || commandName === 'help') {
    process.stdout.write(helpText());
    return;
  }

  throw new Error(`unknown command ${commandName}; use --help`);
}

function looksLikeJsonl(input: string): boolean {
  const lines = input.split('\n').map((line) => line.trim()).filter((line) => line !== '');
  if (lines.length === 0) return false;
  const first = lines[0];
  if (!first.startsWith('{') || !first.endsWith('}')) return false;
  try {
    JSON.parse(first);
    return true;
  } catch {
    return false;
  }
}

function helpText(): string {
  return `
Usage: node script/zomi-spell.ts <command> [options]

Commands:
  format   Normalize text or JSONL (default: stdin to stdout)
  analyze  Write spell-report.json and zomi-spelling-guide.md to a directory
  guide    Write (or, with --check, verify) the Markdown spelling guide

Options:
  --input <path>     Input file or curated directory (default: data/zomi-curated)
  --output <path>    Output file (format) or directory (analyze)
  --out <path>       Output file (guide) or directory (analyze)
  --jsonl            Treat format input as JSONL
  --check            Verify the guide is current instead of writing it
  --min-variant-count <n>  Minimum forms per variant group (default 10)
  --max-top-words <n>      Top words in the report/guide (default 200/100)
  --help             Show this help
  --version          Show the version

Examples:
  node script/zomi-spell.ts format --input corpus.txt --output corpus.fmt.txt
  node script/zomi-spell.ts analyze --input data/zomi-curated --out data/zomi-spell
  node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md
  node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md --check
`.trim();
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}