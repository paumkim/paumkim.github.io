<!-- goal-loop:maintenance:start -->
## Maintenance scaffold (goal-loop)

Read these before changing behavior:
- `GLOSSARY.md` — canonical names; map the user's word to the canonical term and append new terms.
- `CONVENTIONS.md` — hard rules (no silent renames, new behavior = new file + export, one-way imports); automation-first: a step done twice becomes a script, prefer machine checks to hand edits.
- `docs/adr/` — architecture decisions; start with `0001-vertical-slice-boundaries.md`.
- `IDEAS.md` — raw user ideas to triage into the spec or backlog.
- Check command: `npm run check`.
<!-- goal-loop:maintenance:end -->

## Copy

When editing copy in `src/pages/` or `content/`, follow `PORTFOLIO_STYLE.md`.
