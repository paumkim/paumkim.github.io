import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/projects' }),
  schema: z.object({
    title: z.string(),
    year: z.number(),
    status: z.enum(['live', 'in progress']),
    // Private projects are named on /work but keep their details off the
    // site: no detail page, no repository link, no Prompt knowledge.
    visibility: z.enum(['public', 'private']).default('public'),
    summary: z.string(),
    link: z.url().optional(),
  }),
});

const usage = defineCollection({
  loader: file('content/usage.json'),
  schema: z.object({
    opencode: z.object({
      // Total tokens reported by OpenCode; null or omitted means unavailable.
      tokens: z.number().int().nonnegative().nullable().optional(),
      // OpenCode-reported USD cost; null or omitted means unavailable.
      costUsd: z.number().nonnegative().nullable().optional(),
    }),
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

const celebrations = defineCollection({
  loader: file('content/celebrations.json'),
  schema: z.object({
    id: z.string().min(1),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
    title: z.string().min(1),
    note: z.string().optional(),
  }),
});

const record = defineCollection({
  loader: file('content/record.json'),
  schema: z.object({
    fullName: z.string(),
    bornOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    bornIn: z.string().optional(),
    livesIn: z.string(),
    family: z.array(z.string()).default([]),
    siblings: z.number().int().nonnegative().nullable().default(null),
    marriage: z.string().nullable().default(null),
    children: z.string().nullable().default(null),
    income: z
      .array(
        z.object({
          kind: z.enum(['salary', 'project']).default('salary'),
          source: z.string().min(1),
          amount: z.number().nonnegative(),
          currency: z.string().regex(/^[A-Z]{3}$/).default('USD'),
          cadence: z.enum(['hour', 'day', 'week', 'month', 'year']).default('month'),
          hoursPerWeek: z.number().positive().max(168).default(40),
        }),
      )
      .default([]),
  }),
});

const modelComparison = defineCollection({
  loader: file('content/model-comparison.json'),
  schema: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    provider: z.string().trim().min(1).optional(),
    model: z.string().trim().min(1).optional(),
    task: z.string().trim().min(1).optional(),
    source: z.string().trim().min(1).optional(),
    sourceUrl: z.url().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    scores: z.array(
      z.object({
        label: z.string().trim().min(1),
        value: z.number(),
        unit: z.string().trim().min(1).optional(),
        direction: z.enum(['higher', 'lower']).optional(),
      }),
    ),
  }),
});

const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './content/notes' }),
  schema: z.object({
    title: z.string(),
    date: z.union([
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      // An unquoted YAML date parses as a Date; keep it a YYYY-MM-DD string.
      z.date().transform((value) => value.toISOString().slice(0, 10)),
    ]),
    tag: z.enum(['TIL', 'Idea', 'Plan']),
    summary: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = {
  projects,
  usage,
  faq,
  about,
  privacy,
  record,
  celebrations,
  modelComparison,
  notes,
};
