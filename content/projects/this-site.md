---
title: This site
year: 2026
status: live
summary: Static Astro portfolio whose Prompt bar answers locally, with no model and no backend.
---

## Problem

A portfolio that needs a server, a database, and an API key to answer simple questions is fragile. The questions here are simple: who is Pau, what has he built, is he open to work, how do you choose models. Those answers can ship with the page.

## Built

A static Astro site on GitHub Pages. Content lives in markdown files, so updating the site is editing text, not editing templates. One column, paper and ink, light and dark. No analytics, no backend, no model calls.

## How it works

Projects, the About page, and the FAQ are content collections: one markdown file each, rendered by templates that do not change when content does. The Prompt bar in the footer runs a deterministic Responder in the browser. It matches a prompt against fixed intents written from what this site says, and answers from those entries. Anything it does not know falls back to a prefilled email. Without JavaScript, the Prompt bar is a plain mailto form and every page still reads normally.

## Limits & next

The Responder only answers what the site already says. It does not browse, it does not guess, and it does not invent a resume. If a question is not covered here, email is the honest path. Next is keeping the answers in step with the pages, so the two never drift apart.
