# CONVENTIONS

Hard rules. Follow these unless the current task explicitly overrides a rule.

## Rules
1. **Never rename a public symbol unless the task says "rename".** A rename is not a side effect of
   another change; keep existing names and signatures stable by default.
2. **Map unknown words to GLOSSARY canonical terms; never invent a name.** If a concept is missing
   from `GLOSSARY.md`, add an entry there first.
3. **New behavior = new file + new export.** Do not rewrite an existing signature to make room for
   new behavior; add a new module and a new export instead.
4. **One-direction imports: `app -> features -> shared`.** Layers import downward only. A
   cross-feature import goes through the target feature's public `index.ts`, never deep into its
   files.
5. **Renames are their own atomic codemod task.** Do a rename as a separate change with the check
   passing; never bundle a rename with a feature or fix.
6. **Every change ends with the check command passing.** Run the project check (see
   `script/check-boundaries.mjs` and any `check` script) and paste fresh output in the handoff.

## Boundary enforcement per stack
`script/check-boundaries.mjs` is the check for this repo: it builds the import graph of `src/` and
fails on any edge against the one-way rule (`app -> features -> shared`, cross-feature only via
`index.ts`), with no extra dependency. A stack-specific tool is optional; if you add one, wire it
here and keep the script as the fallback.

| Stack | Tool | Where to configure |
| --- | --- | --- |
| TypeScript / JavaScript | `script/check-boundaries.mjs` (wired); `eslint-plugin-boundaries` or `dependency-cruiser` optional | `script/boundary-rules.mjs` / ESLint config / `.dependency-cruiser.js` |
| Python | `import-linter` | `.importlinter` contracts |
| Java / Kotlin | ArchUnit | an `ArchitectureTest` |
| Any language | a boundaries test | assert import direction in a test that fails on a forbidden edge |

A language-agnostic boundaries check: build the import graph, then fail when any edge points against
the one-way rule (`app -> features -> shared`, cross-feature only via `index.ts`). This works
without a linter and encodes the same rule as the table above; this repo does it in
`script/import-graph.mjs` + `script/boundary-rules.mjs`, with `tests/boundaries.test.ts` pinning both.
