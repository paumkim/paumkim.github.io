/**
 * Reads the site's own content and turns it into Prompt bar knowledge.
 *
 * The pages are the source of truth, so nothing here is hand-written copy:
 * projects, About, and FAQ come in as file text, and every intent, link, and
 * topic is derived from them. Add a markdown file and the assistant knows it
 * on the next build.
 *
 * Pure functions over strings: no filesystem, no Astro, testable in node.
 */

export interface RawProject {
  /** The file name without .md, which is also the route slug. */
  slug: string;
  /** The whole markdown file, frontmatter included. */
  source: string;
}

export interface GeneratedIntent {
  id: string;
  keywords: string[];
  replies: string[];
  /** Where this intent came from, e.g. "project/model-lab". */
  origin: string;
}

export interface GeneratedLink {
  names: string[];
  label: string;
  url: string;
  note?: string;
}

export interface GeneratedKnowledge {
  intents: GeneratedIntent[];
  links: GeneratedLink[];
  /** Every project-derived topic, for matching a prompt to a project. */
  topics: { slug: string; title: string; words: string[] }[];
}

const EMAIL = 'paukim.portfolio@gmail.com';
const GITHUB = 'https://github.com/paumkim';

/** Words too common to identify a topic. */
const STOP = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for',
  'from', 'has', 'have', 'how', 'i', 'if', 'in', 'is', 'it', 'its', 'me', 'my',
  'no', 'not', 'of', 'on', 'or', 'so', 'that', 'the', 'their', 'them', 'then',
  'there', 'these', 'they', 'this', 'to', 'was', 'we', 'what', 'when', 'where',
  'which', 'who', 'why', 'will', 'with', 'you', 'your',
]);

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** Parse the simple `key: value` frontmatter these files use. */
export function frontmatter(source: string): Record<string, string> {
  const match = source.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return {};
  const data: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const entry = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!entry) continue;
    let value = entry[2].trim();
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    data[entry[1]] = value;
  }
  return data;
}

/** The body after the frontmatter. */
export function body(source: string): string {
  return source.replace(/^---\n[\s\S]*?\n---\n?/, '');
}

/** Split a markdown body into `## Heading` sections, keyed by lowercase heading. */
export function sections(source: string): Map<string, string> {
  const found = new Map<string, string>();
  const text = body(source);
  const parts = text.split(/^## /m);
  for (const part of parts.slice(1)) {
    const [heading, ...rest] = part.split('\n');
    found.set(heading.trim().toLowerCase(), rest.join('\n').trim());
  }
  return found;
}

/** The first sentence of a paragraph, trimmed to a readable length. */
export function firstSentence(text: string, limit = 260): string {
  const flat = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Inline formatting goes, word characters stay: "goal-loop" must not
    // collapse into "goalloop" because a hyphen sat between emphasis.
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return '';
  const end = flat.search(/\.(\s|$)/);
  const sentence = end === -1 ? flat : flat.slice(0, end + 1);
  if (sentence.length <= limit) return sentence;
  return `${sentence.slice(0, limit).replace(/\s+\S*$/, '')}…`;
}

/** The first paragraph under a heading, as one sentence. */
export function sectionSummary(source: string, heading: string, limit = 260): string {
  const text = sections(source).get(heading.toLowerCase());
  if (!text) return '';
  const paragraph = text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .find((part) => part && !part.startsWith('- ') && !/^\d+\./.test(part));
  return paragraph ? firstSentence(paragraph, limit) : '';
}

/** Turn a FAQ heading into keyword phrases: "How do you choose models?" -> how do you choose models. */
export function questionKeywords(question: string): string[] {
  const clean = question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const keywords = [clean];
  const content = words(clean);
  // A short phrase of the content words catches paraphrases of the heading.
  if (content.length >= 2) keywords.push(content.slice(0, 3).join(' '));
  return keywords;
}

/** Parse "## Question\n\nAnswer" pairs from the FAQ page. */
export function faqPairs(source: string): { question: string; answer: string }[] {
  const pairs: { question: string; answer: string }[] = [];
  const text = body(source);
  for (const part of text.split(/^## /m).slice(1)) {
    const [question, ...rest] = part.split('\n');
    const answer = firstSentence(rest.join('\n').trim(), 400);
    if (question.trim() && answer) pairs.push({ question: question.trim(), answer });
  }
  return pairs;
}

/** Parse the bullet list under "## What I have actually done" on About. */
export function doneItems(source: string): string[] {
  const text = sections(source).get('what i have actually done');
  if (!text) return [];
  return text
    .split('\n')
    .filter((line) => /^\s*-\s+/.test(line))
    .map((line) => firstSentence(line.replace(/^\s*-\s+/, ''), 220))
    .filter(Boolean);
}

/**
 * Build everything the Prompt bar knows from the site's files.
 *
 * Intents are per project (from its summary and the first line of each
 * section), per FAQ question, and one for what About says has been done.
 * Links are the project page plus its repository when it has one, and the
 * personal links the pages print.
 */
export function generateKnowledge(input: {
  projects: RawProject[];
  about: string;
  faq: string;
}): GeneratedKnowledge {
  const intents: GeneratedIntent[] = [];
  const links: GeneratedLink[] = [];
  const topics: GeneratedKnowledge['topics'] = [];

  for (const project of input.projects) {
    const meta = frontmatter(project.source);
    const title = meta.title || project.slug;
    const summary = meta.summary || sectionSummary(project.source, 'built');
    const lower = title.toLowerCase();

    const replies = [summary].filter(Boolean);
    for (const heading of ['problem', 'built', 'how it works', 'the lucid loop', 'limits & next']) {
      const line = sectionSummary(project.source, heading);
      if (line) replies.push(line);
    }

    intents.push({
      id: `project-${project.slug}`,
      origin: `project/${project.slug}`,
      keywords: [lower, ...lower.split(/[\s-]+/), ...words(summary).slice(0, 6)],
      replies: [...new Set(replies)],
    });

    topics.push({ slug: project.slug, title, words: words(`${title} ${summary}`) });
    links.push({
      names: [lower, `${lower} page`],
      label: title,
      url: `/work/${project.slug}/`,
      note: 'the project page here',
    });
    if (meta.link) {
      links.push({
        names: [`${lower} repo`, `${lower} source`, `${lower} code`, `${lower} repository`],
        label: `${title} source`,
        url: meta.link,
        note: 'the code repository',
      });
    }
  }

  for (const { question, answer } of faqPairs(input.faq)) {
    intents.push({
      id: `faq-${questionKeywords(question)[0].replace(/\s+/g, '-')}`,
      origin: 'faq',
      keywords: questionKeywords(question),
      replies: [answer],
    });
  }

  const done = doneItems(input.about);
  if (done.length > 0) {
    intents.push({
      id: 'about-done',
      origin: 'about',
      keywords: ['what have you done', 'done', 'built so far', 'accomplished'],
      replies: [`What the About page says I have done: ${done.join(' ')}`],
    });
  }

  // Every page the layout links gets a name here, so a link request for one
  // is answered with its URL instead of the email fallback.
  links.push(
    { names: ['github', 'code', 'repositories', 'repos', 'profile'], label: 'GitHub', url: GITHUB },
    { names: ['email', 'mail', 'contact', 'reach you'], label: 'Email', url: `mailto:${EMAIL}`, note: EMAIL },
    { names: ['home page', 'home', 'homepage', 'front page'], label: 'Home', url: '/' },
    { names: ['about page', 'about', 'bio'], label: 'About', url: '/about/' },
    { names: ['faq', 'questions', 'answers'], label: 'FAQ', url: '/faq/' },
    { names: ['work page', 'work', 'projects', 'portfolio'], label: 'Work', url: '/work/' },
    { names: ['agents page', 'agents', 'for agents'], label: 'For agents', url: '/agents/' },
    { names: ['privacy page', 'privacy', 'privacy policy', 'policies'], label: 'Privacy & policies', url: '/privacy/' },
  );

  return { intents, links, topics };
}
