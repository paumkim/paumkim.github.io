import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/projects' }),
  schema: z.object({
    title: z.string(),
    year: z.number(),
    status: z.enum(['live', 'in progress']),
    summary: z.string(),
    link: z.url().optional(),
  }),
});

const faq = defineCollection({
  loader: glob({ pattern: 'faq.md', base: './content' }),
});

const about = defineCollection({
  loader: glob({ pattern: 'about.md', base: './content' }),
});

const privacy = defineCollection({
  loader: glob({ pattern: 'privacy.md', base: './content' }),
});

export const collections = { projects, faq, about, privacy };
