# SPEC

## Purpose
Personal portfolio for **Pau Kim**, Automation Engineering. Targets job and client
opportunities. Static site hosted on GitHub Pages. Quiet, text-first, easy to update.

## Audience
A hiring manager or a potential client. They should understand who Pau is, what he does,
and how to reach him without scrolling or guessing.

## Content

### Identity
- Name: Pau Kim
- Role line: "Automation engineer. I build the systems that let agents work: the workspace
  they start in, the harness they run in."
- Email: paukim.portfolio@gmail.com (mailto link)
- GitHub: https://github.com/paumkim

### Projects (finished only)
Unfinished projects are excluded on purpose: they cost more to explain than they return.

| Slug | Title | Status | One line |
| --- | --- | --- | --- |
| `goal-loop` | goal-loop | live | Generates a ready workspace for an agent in milliseconds. Open your CLI and everything is set up. |

Each project is one markdown file in `content/projects/` with frontmatter:
`title, year, status, summary, link` and a body of a few short paragraphs.
Adding a project = adding a file. No layout edits.

### Pages
- `/` one screen: role line, selected work, contact links.
- `/work` all finished projects, newest first.
- `/work/<slug>` project detail.
- `/about` short bio.
- `/faq` short answers and a prefilled email link.

Global footer: a Prompt bar (a prompt field that opens a prefilled email), GitHub, email.
  Colophon line optional ("Built with Astro").

## Design
- Direction A, The Document: one column, hairline rules, generous whitespace.
- Palette: light paper `#FAFAF7`, ink `#161616`, gray `#6F6F6F`; dark paper `#131312`,
  ink `#ECEaE4`, gray `#9C9A92`. No accent color. Links are ink with an underline.
- Light and dark themes: follows the system preference on first visit, a nav toggle
  overrides it, and the choice is remembered. Print output is always light.
- Type: one sans family. Hierarchy from size and weight only.
- No motion, no hero image, no modal, no screenshots required.
- The Prompt bar is progressive enhancement: without JavaScript it is a mailto form. With
  JavaScript it runs a small scripted session: the Responder answers from what this site says
  about Pau, and anything it does not know falls back to a prefilled email. Enter sends,
  Shift+Enter adds a line, and the field grows with the text.
- The Responder is deterministic and local: no network, no model, no API key, no backend.
- The email address is the only call to action.

## Structure
- Astro, static output, content collections.
- Deploy to GitHub Pages with a GitHub Actions workflow.
- Base-path aware, so both `pauk.github.io` and `pauk.github.io/<repo>` work.
- Semantic HTML, real metadata (title, description, Open Graph, JSON-LD Person).
- No JavaScript required to read any page.

## Acceptance criteria
- [x] Home page answers who / what / how to reach in one screen (single column, responsive).
- [x] Every internal link resolves; the contact address is a `mailto:` link.
- [x] Adding a markdown file to `content/projects/` adds a project with no layout change.
- [x] Zero blocking overlays; no content hidden behind interaction.
- [ ] Lighthouse: accessibility and SEO at 100 on the deployed site (not run yet).
- [x] Deployed and reachable on GitHub Pages: https://paumkim.github.io

## Verification
- [x] `npm run build` succeeds: 5 static pages built (`/`, `/about/`, `/work/`, `/work/goal-loop/`, `/404.html`).
- [x] `npm run check` passes: 0 errors, 0 warnings, 0 hints.
- [x] Internal link check over `dist/`: all internal links resolve.
- [x] Base-path build (`BASE_PATH=/pau`): links are prefixed with `/pau/`.
- [x] Project list matches `content/projects/` (only `goal-loop.md`).
- [x] Deployed: `/`, `/work/`, `/work/goal-loop/`, `/about/` return HTTP 200; unknown paths return 404.
- [ ] Manual check of the deployed URL at mobile and desktop widths.
- [ ] Lighthouse run on the deployed site.

## Open decisions
- About page: short bio only, or also a resume PDF link? (bio text not yet written)
- Custom domain later? Not needed for v1.

## Notes
- Keep this file updated as the source of truth for scope and acceptance.
