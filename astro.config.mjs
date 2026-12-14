// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// GitHub Pages project sites live under /<repo>; user sites live at the root.
const base = (process.env.BASE_PATH || '/').replace(/\/$/, '') || '/';

export default defineConfig({
  site: process.env.SITE_URL || 'https://paumkim.github.io',
  base,
  integrations: [sitemap()],
});
