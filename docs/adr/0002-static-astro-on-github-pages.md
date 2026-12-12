# 0002 — Static Astro site on GitHub Pages

- Status: Accepted

## Context
The portfolio must be cheap to host, simple to maintain, and easy to update with new
projects. It has no accounts, no database, and no server-side behavior.

## Decision
Build with Astro using content collections, output static HTML, and deploy to GitHub
Pages through a GitHub Actions workflow.

- Projects live as Markdown files in `content/projects/`. Adding a file adds a project.
- The site is base-path aware: `BASE_PATH` is set from the repository name at deploy
  time, so it works both at `paumkim.github.io` and `paumkim.github.io/<repo>`.
- No client-side JavaScript, no web fonts, no analytics.

## Consequences
- Hosting is free and the deployed artifact is plain files.
- A content change is a Markdown edit, not a layout edit.
- Moving to a custom domain later only changes `SITE_URL` and `BASE_PATH`.
