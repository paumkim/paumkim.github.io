# 0001 — Vertical slice boundaries

- Status: Accepted

## Context
The codebase is organised as vertical slices: each feature owns its own code and exposes a small
public surface. Without an import rule, slices grow hidden dependencies on each other's internals and
turn back into a layered tangle.

## Decision
Use vertical slices with a single-direction import rule:

`app -> features -> shared`

- `app` wires features together and may import feature `index.ts` files.
- `features/<name>` owns its slice and exposes its public surface in `index.ts`. A feature never
  imports another feature's internals; a cross-feature call goes through that feature's `index.ts`.
- `shared` holds cross-cutting utilities and imports no `app` or `features` code.

The rule is enforced in this repo by `script/check-boundaries.mjs` (wired as
`npm run check:boundaries`): it reads the import graph of `src/`, maps each file to a layer, and
fails on any edge against the one-way rule or a cross-feature import that skips `index.ts`. It
needs no linter; see `CONVENTIONS.md` for the per-stack table if a richer tool is added later.

## Consequences
- Slices stay independently changeable and testable.
- A new cross-boundary dependency requires an explicit, reviewable public export.
- New behavior gets a new file and export rather than growing an existing module.
