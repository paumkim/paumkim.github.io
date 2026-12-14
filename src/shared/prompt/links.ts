/**
 * The links the Prompt bar can hand back by name.
 *
 * A link is only listed when the site really has it: the projects come from
 * content/projects frontmatter (link) and their detail pages, and the
 * personal links are the ones the pages print. The list is passed in at
 * render time, so adding a project adds its link without touching this file.
 */

import { normalize } from './memory.ts';

export interface PromptLink {
  /** Lowercase names a reader might use; the title is always included. */
  names: string[];
  label: string;
  url: string;
  /** A short line on where it goes, printed with the link. */
  note?: string;
}

export const EMAIL = 'paukim.portfolio@gmail.com';
export const GITHUB = 'https://github.com/paumkim';

export interface ProjectLinkSource {
  title: string;
  slug: string;
  link?: string;
  path: string;
}

/** Build the catalog from the projects the build knows about. */
export function linkCatalog(projects: ProjectLinkSource[]): PromptLink[] {
  const links: PromptLink[] = [];

  for (const project of projects) {
    if (!project.link) continue;
    const title = project.title.toLowerCase();
    links.push({
      names: [`${title} repo`, `${title} source`, `${title} code`, `${title} repository`],
      label: `${project.title} source`,
      url: project.link,
      note: 'the code repository',
    });
  }

  // The page link is named after the project itself: with no repo it is the
  // only link, and with one, "goal-loop repo" is the more specific ask.
  for (const project of projects) {
    const title = project.title.toLowerCase();
    links.push({
      names: [title, `${title} page`],
      label: project.title,
      url: project.path,
      note: 'the project page here',
    });
  }

  links.push(
    {
      names: ['github', 'code', 'repositories', 'repos', 'profile'],
      label: 'GitHub',
      url: GITHUB,
    },
    {
      names: ['email', 'mail', 'contact', 'reach you'],
      label: 'Email',
      url: `mailto:${EMAIL}`,
      note: EMAIL,
    },
    {
      names: ['about page', 'about', 'bio'],
      label: 'About',
      url: '/about/',
    },
    {
      names: ['faq', 'questions', 'answers'],
      label: 'FAQ',
      url: '/faq/',
    },
    {
      names: ['work page', 'work', 'projects', 'portfolio'],
      label: 'Work',
      url: '/work/',
    },
  );

  return links;
}

/**
 * Find the link a prompt is asking for. A named link wins; a bare link
 * request with no name falls back to the previous turn's topic, then to
 * the only link when exactly one is plausible.
 */
export function findLink(
  prompt: string,
  links: PromptLink[],
  previousPrompt = '',
): PromptLink | null {
  const search = ` ${normalize(`${prompt} ${previousPrompt}`)} `;

  let best: { link: PromptLink; score: number } | null = null;
  for (const link of links) {
    let score = 0;
    for (const name of link.names) {
      // Whole words only: "about" must not match inside another word, and a
      // longer name ("goal-loop repo") beats a shorter one ("goal-loop").
      if (search.includes(` ${normalize(name)} `)) score = Math.max(score, name.length);
    }
    if (score > 0 && (!best || score > best.score)) best = { link, score };
  }
  return best?.link ?? null;
}
