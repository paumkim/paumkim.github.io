# 0003 — Personal record on the About page

- Status: Superseded in part by 0005

## Context
The About page is prose. Personal facts the owner chooses to publish (birth
date, family, marriage, children, income) change over time, and two of them are
arithmetic: age from the birth date, and totals from an income ledger. Typing
"30" or "none" into the page would drift the moment the data changes.

## Decision
Store the published facts in `content/record.json`, loaded as the `record`
collection with Astro's `file()` loader. Derive the age and the income totals at
build time in `src/features/about/record.ts` (pure functions, tested without
Astro), and render them as a definition list above the About prose.
A null field renders "Not listed yet"; an empty income ledger renders
"None at the moment". Only fields present in the JSON are published.

## Consequences
- Updating personal facts is one JSON edit; the page and the derived numbers
  follow on the next build.
- Age is as of the build, not the reader's clock: it refreshes on the next
  deploy, with no client-side script.
- Multi-currency income is grouped by currency, never converted.
- The record is public by intent; fields left null stay unpublished.
