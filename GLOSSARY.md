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

### A data-driven comparison of models across labeled criteria, with a table and an accessible radar view
Canonical: Model selection comparison
Do NOT call it: model scorecard, benchmark leaderboard

### A third-party benchmark image displayed with creator attribution and source links
Canonical: Third-party benchmark reference
Do NOT call it: own benchmark, original result

### A loop where the agent knows it is stuck and can describe the fix, but repeats the failed action
Canonical: Lucid loop
Do NOT call it: infinite loop, prompt loop

### Sustained model testing at multi-billion-token scale within an agreed budget
Canonical: High-volume model testing
Do NOT call it: token racking, wasting

### A model available before general release, tested only with authorization (map "stealth model" here)
Canonical: Early-access model
Do NOT call it: stealth model

### The Prompt bar replayed as turns, so answers can recall and resolve against what came before
Canonical: Conversation memory
Do NOT call it: chat history, context window, LLM memory

### A real link the Prompt bar hands back by name (project repo, project page, GitHub, email)
Canonical: Prompt link
Do NOT call it: citation, source, URL list

### The Prompt bar's intents, links, and topics derived from content/ at build time
Canonical: Generated knowledge
Do NOT call it: training data, dataset dump, hard-coded replies

### Shaping a matched reply to the prompt that asked it (greeting, hedge, continuation, fallback)
Canonical: Reply composition
Do NOT call it: template, paraphrase, prompt engineering

### The page the Prompt bar is rendered on (path, title, description), passed in by the layout
Canonical: Page context
Do NOT call it: current URL, route guess, crawled page

### The reader's local time, formatted from the device clock with nothing sent
Canonical: Local time
Do NOT call it: server time, geolocated time, timezone lookup

### A prompt that changes the page instead of only answering; the light/dark theme and the page play
Canonical: Prompt tool
Do NOT call it: command, action, side effect, theme button

### The Prompt bar's small nostalgic jokes on the page: a lean ("tilt"), one spin ("barrel roll"), and "reset"
Canonical: Page play
Do NOT call it: easter egg, prank, gimmick, win95 mode

### Exact arithmetic computed in the browser from the prompt itself, with the expression shown
Canonical: Calculator
Do NOT call it: math model, LLM math, eval

### The calculator's real intermediate lines, one per operation, in the order they ran
Canonical: Calculation steps
Do NOT call it: chain of thought, reasoning trace, scratch work

### The real decisions a reply took, recorded in order and shown collapsed above it
Canonical: Trace block
Do NOT call it: Thought block, chain of thought, reasoning tokens, scratch pad, hidden prompt

### The documentation library an agent queries on its own machine (SQLite + MCP), not a hosted service
Canonical: Local docs
Do NOT call it: local-documentation download, docs API, hosted docs

### Structured public facts about Pau (birth date and derived age, places, family, marriage, children, income) shown on the About page
Canonical: Personal record
Do NOT call it: bio table, infobox, profile card, resume header

### The facts a page compiles for the Prompt bar at build time, recited before generic matching
Canonical: Page script
Do NOT call it: prompt payload, knowledge blob, canned answers

### The salary and project entries behind the Personal record's derived figures, written by the Income CLI
Canonical: Income ledger
Do NOT call it: salary field, earnings table, budget

### The command that adds, lists, and removes Income ledger entries instead of editing JSON by hand
Canonical: Income CLI
Do NOT call it: payroll script, salary editor

### One day-of-year event shown as a quiet line on that day, from content/celebrations.json
Canonical: Celebration
Do NOT call it: birthday popup, confetti, banner, event card

### The grammatical form of a prompt (greeting, yes/no, wh-question, imperative, negation) and the subject phrase it carries
Canonical: Prompt shape
Do NOT call it: intent, syntax tree, NLU, part-of-speech tag

### A keyword phrase made only of stop words ("what do you do"): it opens a question but names no subject
Canonical: Question frame
Do NOT call it: stop phrase, filler question

### A reply assembled in layers from a seeded chooser and checked against its palette before it is shown
Canonical: Procedural reply
Do NOT call it: generative model, hallucination engine, template picker

### A one-edit correction of an unknown prompt word against the vocabulary the matcher already knows, never of a real English word
Canonical: Typo repair
Do NOT call it: spellcheck, autocorrect, fuzzy match

### Emptying the Prompt bar transcript and its stored session from a command
Canonical: Clear request
Do NOT call it: reset (that is the page play), new chat model

### A prompt that only answers yes/no/ok instead of asking; it gets one short honest line, never a keyword match
Canonical: Acknowledgement
Do NOT call it: small talk, confirmation, filler

### The Zomi (Tedim) corpus from the public CC0 dataset: prose shards, translation pairs, and YouTube comments
Canonical: Zomi dataset
Do NOT call it: Zomi corpus, Tedim dataset, zomi_src, raw download

### The streaming script that normalizes, deduplicates, filters, rewraps, splits, and reports on the Zomi dataset
Canonical: Data curation pipeline
Do NOT call it: data curriated, cleaning script, filter only, preprocessing

### The conservative CLI that normalizes Zomi orthography/formatting, reports spelling and case variants, and distills the guide
Canonical: Zomi spelling formatter
Do NOT call it: spelling corrector, autocorrect, fixer, text cleaner

### The generated Markdown reference that records the corpus's observed spelling, formatting, variants, and caveats
Canonical: Zomi spelling and style guide
Do NOT call it: spelling document, lexicon, grammar book, style sheet alone

### The human review of frequency groups before any spelling is chosen or applied
Canonical: Variant review
Do NOT call it: autocorrect list, correction table, fix list, proposed replacements

### The corpus-derived frequency table used as a starting point for a core lexicon
Canonical: Core word profile
Do NOT call it: frequency list, vocabulary list, lexicon

### Pick a sample task and see script vs small model vs frontier routing, with a loop guard
Canonical: Routing demo
Do NOT call it: simulator, widget, playground

### A `/...` prompt acting immediately, e.g. /help
Canonical: Prompt shortcut
Do NOT call it: Prompt tool, command palette

### A short captured learning, idea, or plan, dated and tagged, kept on the Notes page for later
Canonical: Note
Do NOT call it: post, blog entry, memo, snippet, log entry (TIL is one tag, not the concept)

### The repo `check` chain the coordinator runs on the merged tree before a lease lands
Canonical: Merged-tree gate
Do NOT call it: CI, preflight, typecheck (preflight is the merge-risk warning, typecheck is one segment)

### Whether a project's details are shareable: `public` gets a page and links, `private` is named on /work only
Canonical: Work visibility
Do NOT call it: secret flag, published/hidden, draft (that is a Note's unpublished state)

### The bottom edge of the page content, where the fixed Prompt bar docks; the band hugs the bar's composer and never follows an open transcript
Canonical: Content dock
Do NOT call it: footer mask, scroll scrim, bottom fade overlay, prompt bar background

### The pass that shapes a reply into one answer: a repeated sentence is said once, a sentence that only restates an earlier one is dropped, the rest stay in order
Canonical: Reply synthesis
Do NOT call it: summarizer, paraphrase, rewrite, LLM pass, post-processing

### The wording around a fact: the opener that continues the conversation, the lead-in for a supporting sentence, and the line that admits a thin match
Canonical: Reply voice
Do NOT call it: persona, tone of voice, prompt engineering, copy deck

### The state-action-reward-next_state cycle that ranks the grounded answers a prompt admits, by policy from conversation experience
Canonical: Agent loop
Do NOT call it: MDP code, RL engine, chat bot loop
### The loop action recorded with a stored reply ("script", "here", "link", "answer")
Canonical: Turn action
Do NOT call it: label, tag, metadata
### The canonical subject of a turn in the agent loop: the matched intent id, or the prompt's subject phrase when nothing matches
Canonical: Loop topic
Do NOT call it: topic fragment, state key, raw subject
### A second grounded attempt at a reply the direct attempt scored below the confidence floor
Canonical: Reply retry
Do NOT call it: regeneration, hallucination check, model retry, loop
### The replayable prefix of one transcript entry (4,000 characters, cut at a word)
Canonical: Entry clip
Do NOT call it: truncation, summary, pruning

### Public per-project token and cost totals exported from OpenCode
Canonical: Project usage
Do NOT call it: analytics, billing statement, live usage
