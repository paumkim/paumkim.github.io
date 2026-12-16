import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKnowledge } from '../src/shared/prompt/knowledge.ts';
import { isPublic, publicProjects } from '../src/features/work/visibility.ts';

// A private project is still named on /work, but nothing that can leak gets
// built from it: no detail page, no repo link, no homepage slot, no llms.txt
// entry, and no Prompt-bar knowledge. These tests pin that split.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const project = (id: string, visibility: 'public' | 'private') =>
  ({ id, data: { visibility } }) as unknown as Parameters<typeof isPublic>[0];

test('project frontmatter has a work visibility field, public by default', () => {
  assert.match(
    read('src/content.config.ts'),
    /visibility: z\.enum\(\['public', 'private'\]\)\.default\('public'\)/,
  );
});

test('only public projects pass the visibility filter', () => {
  const projects = [project('open', 'public'), project('wrapped', 'private')];
  assert.equal(isPublic(projects[0]), true);
  assert.equal(isPublic(projects[1]), false);
  assert.deepEqual(publicProjects(projects).map((entry) => entry.id), ['open']);
});

test('/work tags the private exception and links only public entries', () => {
  const list = read('src/features/work/ProjectList.astro');
  assert.match(list, /isPublic \? \(/);
  assert.match(list, /<span class="project-tag">Private<\/span>/);
  assert.match(list, /<span class="project-arrow" aria-hidden="true">View →<\/span>/);
  assert.doesNotMatch(list, />Public</);
  assert.doesNotMatch(list, /showVisibility/);
  assert.match(read('src/pages/work/index.astro'), /<ProjectList projects=\{projects\} \/>/);
  // The tag sits in the arrow's right-edge slot, not in the narrow title column.
  assert.match(read('src/shared/styles/global.css'), /\.project-tag \{[^}]*justify-self: end;/s);
});

test('private projects get no page and no public surface', () => {
  assert.match(
    read('src/pages/work/[slug].astro'),
    /publicProjects\(await getCollection\('projects'\)\)/,
  );
  assert.match(read('src/pages/index.astro'), /publicProjects\(projects\)/);
  assert.match(read('src/pages/llms.txt.ts'), /publicProjects\(await getCollection\('projects'\)\)/);
});

test('a private project stays out of the Prompt knowledge', () => {
  const knowledge = generateKnowledge({
    projects: [
      {
        slug: 'shareable',
        source: '---\ntitle: Shareable\nsummary: "A public summary."\n---\n\n## Built\n\nPublic body.',
      },
      {
        slug: 'under-wraps',
        source:
          '---\ntitle: Under Wraps\nvisibility: private\nsummary: "A private summary."\n---\n\n## Built\n\nPrivate body.',
      },
    ],
    about: '',
    faq: '',
  });

  assert.ok(knowledge.topics.some((topic) => topic.slug === 'shareable'));
  assert.ok(!knowledge.topics.some((topic) => topic.slug === 'under-wraps'));
  assert.ok(!knowledge.intents.some((intent) => intent.origin === 'project/under-wraps'));
  assert.ok(!knowledge.links.some((link) => link.url.includes('under-wraps')));
  assert.ok(!JSON.stringify(knowledge).includes('Private summary'));
});
