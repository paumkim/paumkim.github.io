# 0006 — Zomi curation pipeline

- Status: Accepted

## Context
The public `paumkim/zomi-dataset` snapshot (CC0-1.0) is raw and uneven: four
prose shards of 763,158 lines each, 500,000 translation records in both
directions, and 650 YouTube comments. It has wrapped sentences, concatenated
and repeated corruption, duplicates, and non-Latin (e.g. Burmese) lines. The
downloaded snapshot was verified against the Hugging Face tree (LFS sha256 for
the data files and git blob IDs for the small files), so the input was complete;
what was missing was a reproducible way to turn it into train/dev/test files
with honest yields.

## Decision
Add `script/curate-zomi.ts`, a streaming, deterministic CLI with `--check`.

Input contract:

- `data/zomi_clean_*.txt` prose shards (one record per line, unless rewrapped)
- `data/zomi_instructions.jsonl` with `instruction`, `input`, and `output`
- `data/conversational_zomi_yt.txt` optional short comments

Outputs: `prose.jsonl`, `translations.jsonl`, `conversational.jsonl`,
`report.json`, `report.md`, and `manifest.sha256`. Each record carries a stable
content id and a deterministic split. Translation records share a `pairId` so
both directions stay in one split.

Stages:

1. Normalize: NFC, decode common/numeric HTML entities, strip zero-width and
   control characters, collapse whitespace.
2. Filter: keep Latin-script text (no more than 20% non-Latin letters), drop
   records outside the length bounds, drop repeated-word or low-entropy
   (gzip ratio below 0.2 over 1,000 characters) corruption, and drop duplicates
   by content id.
3. Rewrap: a source whose Latin-line sentence-final rate is under 60% is joined
   across non-terminal lines up to the max length; p3/p4 use this, p1/p2 do not.
4. Translations: direction comes from the instruction; dedupe exact direction
   records; `pairId` is the hash of the sorted pair; both directions share a
   split. A pair whose source equals its target is one pair but two directional
   records.
5. Split: SHA-256 bucket mod 1000; 0–4 dev, 5–9 test, otherwise train.
6. Report: per-file and per-filter counts, input hashes, output hashes, and
   split totals. `manifest.sha256` covers every output.

Defaults: prose 12–2,000 characters, comments 8–1,000, translation sides up to
1,000. Limits: English-only Latin lines are kept (the corpus contains headings,
dictionary entries, and proper nouns), so language is enforced by script rather
than an English dictionary; near-duplicates are not collapsed; the pipeline does
not translate or resample. Thresholds are the tuning knob: lowering
`--min-chars` keeps more short list items, raising `--max-chars` keeps more long
paragraphs, and `--no-rewrap` keeps padded lines separate.

The raw snapshot and curated output are gitignored (`data/zomi/`,
`data/zomi-src/`, `data/zomi-curated/`). On the current snapshot the pipeline
takes ~70 seconds and writes ~640 MB: 2,055,387 prose records, 499,922
translation records (249,961 pairs, both directions), and 517 comments, with
12,784 dev and 12,642 test records.

## Consequences
- Same input and config produce byte-identical outputs; `--check` verifies the
  existing manifest and files, then regenerates to catch stale or edited output
  and a changed input.
- Curating is explicit and reproducible, with per-filter yields instead of a
  silent filter.
- The dataset stays out of git; the pipeline is the reviewable artifact.
- The 139 pairs whose source equals its target are kept once per direction and
  counted once as a pair, which is why translation duplicates are 0 while every
  kept pair is bidirectional.