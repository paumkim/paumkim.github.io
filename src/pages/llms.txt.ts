import type { APIRoute } from 'astro';

// A plain-text map for language models, next to robots.txt. Generated at
// build time so the base path and the site URL are the real ones.
export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const origin = (site ?? new URL('https://paumkim.github.io')).href.replace(/\/$/, '');
  const url = (path: string) => `${origin}${base}${path}`;

  const body = `# Pau Kim

> Early-career automation engineer building model-agnostic agent systems:
> the workspace agents start in, the harness they run in, and the judgment
> to stop them when they get stuck.

## Pages
- [Home](${url('/')}): who Pau is, selected work, starter offers.
- [Work](${url('/work/')}): projects and practice notes.
- [About](${url('/about/')}): what he has done, how he chooses models, the lucid loop.
- [FAQ](${url('/faq/')}): short answers on availability, model testing, contact.
- [For agents](${url('/agents/')}): how agents should read this site, and the real GitHub Pages limits.

## Notes
- Static HTML, read without JavaScript. No API, no accounts, no tracking.
- Open to a junior automation role, small pilot projects, and authorized
  early-access model testing: paukim.portfolio@gmail.com
- Sitemap: ${url('/sitemap-index.xml')}
`;

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
