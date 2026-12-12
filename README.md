# Pau Kim portfolio

Personal portfolio for Pau Kim, Automation Engineering. Static Astro site, hosted
on GitHub Pages.

## Run

```sh
npm install
npm run dev
```

## Build and check

```sh
npm run check
npm run build
```

## Add a project

Create `content/projects/<slug>.md`:

```md
---
title: Project name
year: 2026
status: live
summary: One line about the outcome.
---

A few short paragraphs.
```

The project appears on `/work` and `/work/<slug>` automatically. No layout edits.

## Update the FAQ

Edit `content/faq.md`. Questions are `##` headings; answers are the paragraphs below them.

## Update the About page

Edit `content/about.md`. It is a resume skeleton: replace the bracketed placeholders
(`[Role]`, `[Company]`, `[Year]`, …) as you fill it in.

## Deploy

Push to `main`. `.github/workflows/deploy.yml` builds the site and publishes it to
GitHub Pages. For a project site (not `paumkim.github.io`) the workflow sets the
base path from the repository name.
