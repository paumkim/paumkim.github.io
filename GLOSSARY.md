# GLOSSARY

One canonical name per concept. Code and docs use the canonical name; any other word is a synonym
that must be mapped before it reaches a symbol.

## How to use
- When a user names a concept, map their word to the canonical term below before writing code.
- If a word has no entry, append one in the same `Canonical:` / `Do NOT call it:` shape.
- Never invent a new name for an existing concept: one concept, one name.

## Entries

<!-- Example entry (replace or delete):
Canonical: Account
Do NOT call it: customer, client, tenant
-->

### Choosing a model tier by task role and cost, with caps and fallbacks
Canonical: Model routing
Do NOT call it: model picking, always use the strongest model

### Sustained multi-model testing practice and its field notes; self-directed, not client work or a product
Canonical: Model Lab
Do NOT call it: benchmark suite, client work, software product

### A loop where the agent knows it is stuck and can describe the fix, but repeats the failed action
Canonical: Lucid loop
Do NOT call it: infinite loop, prompt loop

### Sustained model testing at multi-billion-token scale within an agreed budget
Canonical: High-volume model testing
Do NOT call it: token racking, wasting

### A model available before general release, tested only with authorization (map "stealth model" here)
Canonical: Early-access model
Do NOT call it: stealth model
