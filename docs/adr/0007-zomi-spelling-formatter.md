# 0007 — Zomi spelling formatter and distilled guide

- Status: Accepted

## Context
The curation pipeline (`docs/adr/0006-zomi-curation-pipeline.md`) produces a
large, mixed corpus: Zomi prose, dictionary and linguistic entries, parallel
translations, and YouTube comments. The prose is not one uniform orthography.
It mixes several apostrophe styles (`'`, `’`, `ʼ`, and mojibake such as `Â'`),
curly quotes, multiple dash/quote characters, circumflex variants (`hîh` vs
`hih`, `pih` vs `pîh`), heavy case variation, and non-Zomi material (Burmese,
Cyrillic, Arabic, CJK, dictionary entries, IPA/transliteration, and German or
French sentences). A "masterpiece" needs consistent spelling and formatting,
but an automatic corrector would have to choose a standard the corpus does not
contain.

## Decision
Add `script/zomi-spell.ts`, a conservative formatter plus a generated guide.

`format` performs only unambiguous normalization: NFC; repair of the observed
mojibake; removal of soft hyphens, zero-width/bidi controls, BOM, variation
selectors, and remaining C0/C1 controls; canonicalization of apostrophes,
quotes, dashes, and ellipses to ASCII; removal of spaces before
`. , ! ? ; :`; and whitespace collapse. URLs are protected from the
punctuation/whitespace pass. It never changes word forms, capitalization,
diacritics, or meaning, and it never rewrites a lexical form.

`analyze` streams a curated directory (`prose.jsonl`, optional
`translations.jsonl`/`conversational.jsonl`) and counts issues, scripts,
non-ASCII characters, final punctuation, final tokens, top words, and
case/diacritic variant groups. `guide` writes a Markdown reference with those
counts, a variant-review table, formatting observations, a core-word profile,
surface-only grammar notes, a checklist, and limitations. `--check`
regenerates and compares the guide, so a stale guide fails. The optional JSON
report is written by `analyze`; the guide itself is committed.

The guide is descriptive, not prescriptive. It records observed frequencies,
separates orthographic from case variants, flags foreign/linguistic groups, and
leaves the actual standard choice to native-speaker/dialect review. No
auto-correct, language filtering, dialect standardization, or grammar rule
invention is included.

Options considered:

- **Frequency-derived autocorrect.** Rejected: frequency favors OCR errors,
  foreign borrowings, proper nouns, and ambiguous variants; it is not a
  standard.
- **Automatic language filtering.** Rejected for the formatter: script checks
  are reported, not used to delete records; contamination needs human review.
- **A prescriptive standard baked into the formatter.** Rejected: dialect and
  diacritic policy is a human/editorial decision that should be reviewable.

Consequences:

- Same input and options produce the same guide; `--check` catches stale or
  edited output and a changed curated snapshot.
- Analysis is streaming and takes roughly 40 seconds on the full snapshot; it
  requires `data/zomi-curated` from the curation pipeline.
- The variant list is a review handoff, not a patch list. Applying decisions
  belongs in a separate reviewed mapping with a diff and tests.
- Tests cover normalization, variant grouping, JSONL formatting, CLI errors,
  and `--check` pass/tamper behavior.
- Grammar content is surface-only: the corpus has parallel text but no
  morphology, syntax annotations, treebank, dialect labels, or native-speaker
  judgments. No word-order, case-marking, negation, or tense rules are claimed.

Non-goals: dialect standardization, a dictionary with glosses/POS, automatic
language filtering, and grammar generation.
