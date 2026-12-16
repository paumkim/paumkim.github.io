# Pau Kim portfolio

Personal portfolio for Pau Kim, Automation Engineering. Static Astro site;
Cloudflare Workers is the primary host and GitHub Pages is the fallback.

## Run

```sh
npm install
npm run dev
```

## Build and check

```sh
npm run check
```

`check` is the full gate: typecheck, boundaries, generated-file freshness,
tests, the spec-count probe, and the build (with its sitemap guard) — the
same chain the coordinator runs on the merged tree before landing.

## Curate the Zomi dataset

The Zomi (Tedim) snapshot is raw research data, not site content.
`script/curate-zomi.ts` streams it, normalizes and deduplicates records, drops
non-Latin, too-short, too-long, and corrupt lines, rewraps padded sources, and
writes split-ready JSONL plus a report and manifest. The raw snapshot and curated
output are gitignored (`data/zomi/`, `data/zomi-src/`, `data/zomi-curated/`).

```sh
node script/curate-zomi.ts --input /path/to/zomi-dataset --out data/zomi-curated
node script/curate-zomi.ts --input /path/to/zomi-dataset --out data/zomi-curated --check
```

On the current snapshot this yields 2,055,387 prose records, 499,922 translation
records (249,961 pairs, both directions), and 517 comments. See
`docs/adr/0006-zomi-curation-pipeline.md` for filters, limits, and the split rule.

## Spell and distill the Zomi corpus

`script/zomi-spell.ts` is a conservative spelling formatter and a generated
style guide. It normalizes unambiguous orthography/formatting noise (mojibake,
curly quotes, the multiple apostrophe styles, spaces before punctuation, and
invisible characters) and never changes lexical forms, capitalization, or
diacritics. It also analyzes a curated directory and writes
`docs/zomi-spelling-guide.md` with observed orthography, issue/script counts, a
variant-review list, final-token and punctuation profiles, a top-word profile,
and grammar caveats.

```sh
npm run zomi:spell           # regenerate docs/zomi-spelling-guide.md
npm run zomi:spell:check     # fail if the guide is stale
npm run zomi:spell:report    # write spell-report.json + guide to data/zomi-spell
node script/zomi-spell.ts format --input corpus.txt --output corpus.fmt.txt
```

Run `npm run zomi:curate` first if `data/zomi-curated` does not exist. The
guide is descriptive, not prescriptive: it does not autocorrect and does
not choose a dialect. Review the variant tables with a native speaker or
dialect editor before using the output for a masterpiece. On the current
snapshot it covers 2,055,387 prose records and 589,494 surface forms, and it
flags 83,686 curly-quote records, 21,048 space-before-punctuation records,
17,383 code/brace records, 1,529 mojibake records, and 12,375 records with
Latin diacritics. See `docs/adr/0007-zomi-spelling-formatter.md`.

## Add a project

Create `content/projects/<slug>.md`:

```md
---
title: Project name
year: 2026
status: live
summary: One line about the outcome.
---

A few short paragraphs.
```

The project appears on `/work` and `/work/<slug>` automatically. No layout edits.
Adding a markdown file under `content/projects/` adds a build/practice page the same way.

## Update the FAQ

Edit `content/faq.md`. Questions are `##` headings; answers are the paragraphs below them.

## Update the About page

Edit `content/about.md`.

## Deploy

Cloudflare Workers is the primary host; GitHub Pages is the fallback. Both serve
the same static build.

### Cloudflare Workers (primary)

```sh
npm run deploy
```

That builds the site and uploads `dist/` as static assets with Wrangler
(`wrangler.jsonc`, Worker `pau-portfolio`), served at
https://pau-portfolio.paumkim.workers.dev. The script defaults `SITE_URL` to that
address for canonical links and the sitemap; override it (and `BASE_PATH`) to
deploy anywhere else, for example `SITE_URL=https://example.com npm run deploy`.

Wrangler is only the uploader; `cf` manages the rest of the Cloudflare account
(DNS, email routing, analytics) once a domain is attached.

Pushes to `main` also deploy the Worker: `.github/workflows/deploy-workers.yml`
runs the tests and `npm run deploy`. It needs two repository secrets,
`CLOUDFLARE_API_TOKEN` (a token with Workers Scripts: Edit) and
`CLOUDFLARE_ACCOUNT_ID`. Without them the deploy step fails and the GitHub Pages
workflow is unaffected.

### GitHub Pages (fallback)

Push to `main`. `.github/workflows/deploy.yml` builds the site and publishes it to
GitHub Pages. For a project site (not `paumkim.github.io`) the workflow sets the
base path from the repository name.

### Agent gateway

`workers/ci-gateway` is a small Worker that verifies GitHub Actions OIDC tokens,
so automation can prove its identity without a stored secret. See
`workers/ci-gateway/README.md`.
