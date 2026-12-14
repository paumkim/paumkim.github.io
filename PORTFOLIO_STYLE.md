# PORTFOLIO_STYLE

Copy rules for paumkim.github.io. Read this before editing visible text in
`src/pages/`, `content/projects/`, `content/about.md`, or `content/faq.md`.
Source, tests, and real project evidence outrank this file.

## Voice

- First person for the hero and bio; objective, declarative prose for project pages.
- Write like a systems engineer explaining a tool to another engineer.
- Show the mechanism. Replace praise with a concrete noun: `exit-0 gate`, `FIFO queue`,
  `zero-backend`, `worktree merge`.
- One clear idea per sentence. Present tense. Common verbs.
- No exclamation marks. No hype. No filler openings (`In today's...`, `Imagine...`).
- Banned words: powerful, seamless, robust, cutting-edge, innovative, comprehensive,
  leverage, empower, delve, holistic, effortless, game-changing, AI-powered.
- Do not invent metrics, clients, benchmarks, or capabilities. If the body does not
  support a claim, cut it.
- No duplicate copy across the hero, project rows, starter-work offers, and prompt answers.

## Homepage budgets

| Slot | Rule | Budget |
| --- | --- | --- |
| Status | `Available — [role] · [engagement] · [engagement]` | 8 words max |
| H1 | `[What you build] that [survival condition].` | 10–14 words, one sentence |
| Lead | `I'm [Name], an [stage + title] building [artifact] and [problem solved].` | 22 words max, one sentence |
| Project row | Title, year, one-sentence summary | 10–15 words per summary; two lines max at the desktop measure |
| Starter work | Three offers; deliverable first, then cap or verification | 1–2 sentences each |
| Prompt chip | Direct question | 4–6 words |
| Prompt answer | Answer first, no preamble | 1–2 sentences, 35 words max |

Homepage editorial copy (status, hero, selected work, starter work) stays under 150
words. Interface labels and footer metadata do not count.

## Selected work summaries

Formula: `[What it is] with [mechanism] and [outcome].`

Good: `Workspace generator that creates project rules, a spec, and a task loop in milliseconds.`

Bad: `An innovative and comprehensive CLI tool that effortlessly sets up your workspace and helps agents stay on track.`

A summary must match the project body and the row. Change all three together.

## Project pages

Every file in `content/projects/` keeps the same shape:

```markdown
---
title: Project name
year: 2026
status: live
summary: 10–15 word one-liner matching the homepage row.
link: https://github.com/...   # optional
---

## Problem

## Built

## How it works

## Limits & next
```

Do not rename these headings during a UI or copy edit. `Problem`, `Built`, and
`How it works` carry the mechanism and the proof; `Limits & next` keeps the claims
honest. The original template's `Mechanism` and `Proof` map to `Built`/`How it works`
plus the `link` field. A rename needs a dedicated content migration, not a drive-by edit.

Each section is 2–4 short paragraphs or a three-item bullet list. The frontmatter
summary is the only project text reused on the homepage; it must match the row.

## Prompt bar

- Suggested prompts are short questions. They fill the field and never submit.
- The responder answers only from what the site says. Update
  `src/shared/prompt/responder.ts` when a fact changes; never add an invented answer.
- The fallback points to email. Keep it direct.

## About and FAQ

- About: roles, work, and evidence. No third-person bio.
- FAQ: short answers, one idea each. Link to the project page instead of repeating it.

## Pre-flight checklist

- [ ] Status <= 8 words; H1 <= 14; lead <= 22; project summaries <= 15.
- [ ] Banned-word scan returns nothing.
- [ ] No sentence repeats a fact already stated in the same viewport.
- [ ] Every selected-work summary matches its project body and detail meta description.
- [ ] Homepage editorial copy stays under 150 words.
- [ ] No exclamation marks.
- [ ] Build and tests pass.

## Reference

`content/projects/goal-loop.md` is the canonical project shape. Read it before adding
or editing another project.
