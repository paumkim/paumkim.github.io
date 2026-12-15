# 0004 — Income ledger automation

- Status: Accepted

## Context
The Personal record already derives its figures from `content/record.json`, but
income has more shapes than one number: a workplace salary paid hourly or monthly,
and one-off money from a project. Hand-editing JSON for each change invites typos
and drift, and the owner asked for automation rather than manual editing.

## Decision
Model each income entry as either a salary (workplace name, amount, currency,
cadence hour/day/week/month/year, and paid hours per week for hourly pay) or a
project (name and one-off total). `summarizeIncome` splits the ledger into
recurring salary totals, annualized and then divided into a monthly figure per
currency, and project totals, which are summed but never annualized.

`script/income.ts` is the write path, exposed as `npm run income -- add|list|remove|clear`.
It edits the same JSON the About page reads at build time, so the page never needs
editing. The CLI prints the derived summary after each change.

## Consequences
- One command updates the ledger; the page and every figure follow on the next build.
- Hourly pay without explicit hours assumes a full week (40 h), and the page always
  shows the hours it used, so the assumption is visible.
- Project income is not treated as recurring; mixing it into the yearly figure
  would overstate it.
- Currencies are grouped, never converted.
- `content/record.json` stays valid JSON and the source of truth; the CLI reformats
  it with two-space indentation on every write.
