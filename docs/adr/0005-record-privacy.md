# 0005 — Personal record publishes only hiring-relevant facts

- Status: Accepted
- Supersedes: 0003 (in part)

## Context
The About page's Personal record published an exact birth date with a derived
age, birthplace, family details, and a live income ledger. Those facts are PII a
crawler can harvest, and they invite age, family, and salary bias in hiring. The
transparency that made the section interesting is already carried by the prose
below it; the table does not need the sensitive facts to make the point.

## Decision
Publish only the display name and residence by default. Keep the other fields in
the `record` schema as optional so the owner can publish one deliberately, but
render a group only when it has facts and omit a row whose fact is absent. The
Income ledger machinery stays for private bookkeeping; an empty ledger renders
nothing, and income is only shown when entries are published on purpose.

## Consequences
- The page no longer exposes birth date, age, birthplace, family, marriage,
  children, or current income.
- `ageOn` and `summarizeIncome` remain pure, tested derivations for when a fact
  is published; there is no client-side script.
- The JSON file stays the single source of truth, so updating a fact is still
  one edit.
