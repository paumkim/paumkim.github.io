import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { publicProjects } from '../features/work/index';

// A plain-text map for language models, next to robots.txt: pages, what Pau
// offers, how to reach him, and the project repositories, so an agent acting
// for a recruiter or founder can summarize fit in one fetch. Generated at
// build time so the base path, the site URL, and the projects are the real
// ones, never a hand-kept copy.
export const GET: APIRoute = async ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const origin = (site ?? new URL('https://paumkim.github.io')).href.replace(/\/$/, '');
  const url = (path: string) => `${origin}${base}${path}`;

  const projects = publicProjects(await getCollection('projects')).sort(
    (a, b) => b.data.year - a.data.year || a.data.title.localeCompare(b.data.title),
  );

  const notes = (await getCollection('notes', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.localeCompare(a.data.date) || a.data.title.localeCompare(b.data.title),
  );

  const body = `# Pau Kim

> Early-career automation engineer building model-agnostic agent systems:
> the workspace agents start in, the harness they run in, and the judgment
> to stop them when they get stuck.

## Pages
- [Home](${url('/')}): who Pau is, selected work, starter offers.
- [Work](${url('/work/')}): projects and practice notes.
- [Model selection comparison](${url('/work/model-comparison/')}): raw comparison values and an accessible radar chart.
- [Notes](${url('/notes/')}): short learnings, ideas and plans, tagged TIL / Idea / Plan.
- [All notes](${url('/notes/all/')}): every note, newest first.
- [About](${url('/about/')}): what he has done, how he chooses models, the lucid loop.
- [FAQ](${url('/faq/')}): short answers on availability, model testing, contact.
- [For agents](${url('/agents/')}): how agents should read this site, and the real GitHub Pages limits of the fallback host.
- [Privacy](${url('/privacy/')}): what is tracked (nothing), the search policies followed, and how claims are fact-checked.

## Starter work
- Early-access model evaluation: authorized testing on real tasks, reported
  by role, within agreed caps and confidentiality.
- Agent workflow cost and routing audit: where a script or a cheaper model
  tier can safely replace an expensive default.
- One bounded automation pilot: one task, a budget cap, a fallback, and
  verification against tests and logs.

## Availability
Open to a junior automation role, small pilot projects, and authorized
early-access model testing.

## Contact
- Email (preferred): paukim.portfolio@gmail.com
- GitHub: https://github.com/paumkim
- X: https://x.com/kim_pau86116
- YouTube: https://www.youtube.com/@paukim_ssh

## Projects
${projects
  .map((project) => {
    const line = `- ${project.data.title} (${project.data.status}): ${project.data.summary}`;
    const page = `  page: ${url(`/work/${project.id}/`)}`;
    const repo = project.data.link ? `\n  repo: ${project.data.link}` : '';
    return `${line}\n${page}${repo}`;
  })
  .join('\n')}
${notes.length > 0
    ? `
## Note posts
${notes
  .map(
    (note) =>
      `- [${note.data.title}](${url(`/notes/${note.id}/`)}) (${note.data.tag}, ${note.data.date})`,
  )
  .join('\n')}
`
    : ''}
## Site notes
- Static HTML, read without JavaScript. No API, no accounts, no tracking.
- The Prompt bar answers from a local script in the browser: no API calls.
- Sitemap: ${url('/sitemap-index.xml')}
`;

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
