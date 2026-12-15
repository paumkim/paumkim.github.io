import type { APIRoute } from 'astro';

// Serve a crawler policy that points at the generated sitemap. The sitemap
// URL follows the configured site and base path, so project-site deploys and
// the user site both point at the right index.
export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const origin = site ?? new URL('https://paumkim.github.io');
  const sitemap = new URL(`${base}/sitemap-index.xml`, origin).href;
  const llms = new URL(`${base}/llms.txt`, origin).href;
  return new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n\n# For language models: ${llms}\n`,
    {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    },
  );
};
