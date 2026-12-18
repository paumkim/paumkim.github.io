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

import { normalize } from './memory.ts';
import { intents as barIntents } from './responder.ts';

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

/**
 * Split prose into sentences. A period inside a token (an email, a URL, a file
 * name) belongs to the word, not the sentence, so those tokens are masked
 * before the split and put back after it.
 */
function splitSentences(text: string): string[] {
  const masked: string[] = [];
  const guard = text.replace(
    /\S+@\S+|https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)+\b/gu,
    (token) => `\u0001${masked.push(token) - 1}\u0001`,
  );
  return guard
    .split(/(?<=[.!?])\s+/)
    .map((part) =>
      part
        .replace(/\u0001(\d+)\u0001/g, (_, index: string) => masked[Number(index)] ?? '')
        .trim(),
    )
    .filter(Boolean);
}

/**
 * The first one or two sentences of a paragraph, cleaned of markdown. A
 * source's first sentence can be a bare subject ("This site is a few static
 * pages") whose point is the sentence after it ("It does not try to collect
 * you"), so a fact carries its follower instead of ending on a half thought.
 */
export function firstSentences(text: string, limit = 400, count = 2): string {
  const flat = text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return '';
  // Whole sentences only: a fact cut mid-sentence reads as a fragment. When
  // not even the first one fits, it is clipped and marked.
  const found = splitSentences(flat);
  const chosen: string[] = [];
  for (const sentence of found.slice(0, count)) {
    const next = [...chosen, sentence].join(' ');
    if (next.length > limit && chosen.length > 0) break;
    chosen.push(sentence);
  }
  const joined = chosen.join(' ');
  if (joined.length <= limit) return joined;
  return `${joined.slice(0, limit).replace(/\s+\S*$/, '')}…`;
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

/**
 * Words the checks before keyword matching own: a theme request, a page play,
 * or a clock question is decided in conversation.ts before any intent is
 * scored, so the privacy page must not also claim their vocabulary.
 */
const EARLIER_MATCHERS = [
  'dark', 'light', 'mode', 'theme', 'toggle', 'switch', 'turn', 'make', 'use',
  'tilt', 'askew', 'roll', 'spin', 'reset', 'undo', 'barrel',
  'time', 'date', 'clock', 'today', 'page',
];

/**
 * Ordinary prose words that name no subject of their own: pronouns,
 * quantifiers, degree words, prepositions, light verbs, filler nouns, and
 * generic adjectives. Any source that turns whole sentences into keywords
 * drops them: the privacy page's prose would otherwise make "stores one
 * value" answer "one more" and "like any web server" answer "do you like
 * it", and a project summary's "many models tested on the same real tasks"
 * would make "how many apples" a Model Lab question.
 *
 * They are dropped from prose-derived keywords only: a heading, a bold
 * label, or a project title still keeps its own words, because those are
 * chosen to name the section.
 */
const GENERIC_PROSE = new Set([
  'again', 'against', 'all', 'also', 'any', 'anyone', 'anywhere', 'apart',
  'behind', 'changes', 'come', 'comes', 'covers', 'each', 'else', 'even',
  'every', 'few', 'fixed', 'found', 'get', 'here', 'into', 'just', 'least',
  'less', 'like', 'line', 'link', 'linked', 'links', 'list', 'many', 'mean',
  'means', 'message', 'more',
  'most', 'much', 'never', 'new', 'now', 'once', 'one', 'ones', 'only',
  'other', 'others', 'over', 'own', 'people', 'per', 'personal', 'personally',
  'purpose', 'quiet', 'real', 'receive', 'reply', 'same', 'say', 'says',
  'sent', 'server', 'several', 'side', 'small', 'some', 'something', 'source',
  'stays',
  'still', 'such', 'than', 'then', 'too', 'true', 'turns', 'type', 'under',
  'value', 'very', 'via', 'want', 'web', 'without', 'wrong',
]);

/**
 * One intent per privacy section, plus a general one for "privacy" itself.
 *
 * The privacy page is a promise the footer makes on every page, so the bar
 * should answer from it instead of falling back to email. Keywords are the
 * heading, the section's bold labels, and the words only this page uses:
 * `shared` is the vocabulary the rest of the site already routes on, so a
 * word that also drives another answer (a keyword, a link name, a topic) is
 * not a privacy word and cannot steal another prompt's match. A word the
 * page shares with ordinary English (see GENERIC_PROSE) identifies nothing
 * either, however unique it is to the page.
 */
export function privacyIntents(
  source: string,
  shared: Set<string>,
): GeneratedIntent[] {
  const intents: GeneratedIntent[] = [];
  const facts: string[] = [];
  // The matcher also credits a prefix hit ("site" for "sitemap"), so a word
  // collides when it is shared exactly or either one is a prefix of the other.
  // A phrase ("keep track") is specific by itself: only an exact copy collides.
  const taken = (keyword: string) =>
    keyword.includes(' ')
      ? shared.has(keyword)
      : [...shared].some((owned) => owned === keyword || owned.startsWith(keyword) || keyword.startsWith(owned));

  for (const [heading, text] of sections(source)) {
    // The reply is the section's own prose, one sentence per paragraph; a
    // bullet's bold label is kept so "Hosting: …" reads as a fact and not a
    // stray word.
    const sentences = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const bold = line.match(/^-\s+\*\*([^*]+)\*\*\s*(.*)$/);
        if (bold) return `${bold[1].replace(/[.:]+$/, '')}: ${firstSentences(bold[2], 260)}`;
        return firstSentences(line.replace(/^-\s+/, ''), 260);
      })
      .filter(Boolean);
    const reply = sentences.slice(0, 3).join(' ');
    facts.push(sentences[0]);

    const labels = [...text.matchAll(/\*\*([^*]+)\*\*/g)].flatMap((match) => words(match[1]));
    // A URL is not prose: its host and path ("https", "com", "developers")
    // name nothing on this page, and a keyword is supposed to identify it. A
    // markdown link's label still reads as text.
    const prose = text.replace(/https?:\/\/\S+/g, ' ');
    const distinctive = words(prose).filter((word) => !taken(word) && !GENERIC_PROSE.has(word));
    // Adjacent heading words as a phrase too: "keep track" hits where the
    // single word "keep" is owned by the rest of the site.
    const headingWords = words(heading);
    const bigrams = headingWords.slice(0, -1).map((word, index) => `${word} ${headingWords[index + 1]}`);
    const keywords = [
      ...new Set([...questionKeywords(heading), ...bigrams, ...labels, ...distinctive]),
    ].filter((keyword) => !taken(keyword));

    intents.push({
      id: `privacy-${heading.replace(/\s+/g, '-')}`,
      origin: 'privacy',
      keywords,
      replies: [reply],
    });
  }

  // The Email bullet's label is the mail link's name, so no section intent can
  // keep "email" as a keyword. Its promise ("I use them only to reply") is
  // still a real answer: it becomes its own intent under the reader's phrases
  // for their own inbox ("with my email", "do you keep my email"), while plain
  // "email" keeps reaching the mail link. "newsletter" and "mailing list" are
  // the reader's words for the list the bullet rules out, so they reach that
  // same sentence instead of the general privacy summary, which never says it.
  const emailBullet = [...sections(source).values()]
    .flatMap((text) => text.split('\n'))
    .map((line) => line.trim().match(/^-\s+\*\*Email\.?\*\*\s*(.+)$/))
    .find((match) => match !== null);
  const emailPhrases = ['with my email', 'my email', 'newsletter', 'mailing list'].filter(
    (phrase) => !taken(phrase),
  );
  if (emailBullet && emailPhrases.length > 0) {
    // The whole promise, not just its first sentence: "There is no mailing
    // list" is the answer the list words ask for, and it is the second one.
    const promise = (emailBullet[1] ?? '').replace(/\s+/g, ' ').trim();
    intents.push({
      id: 'privacy-email',
      origin: 'privacy',
      keywords: emailPhrases,
      replies: [promise.length <= 400 ? promise : firstSentence(promise, 400)],
    });
  }

  intents.unshift({
    id: 'privacy',
    origin: 'privacy',
    // The page's name and the reader's words for it; the page's own prose
    // supplies the rest of the keywords.
    keywords: ['privacy', 'privacy policy', 'policies'],
    // The page's own opening is the summary; it already says what the first
    // sections say, so a reply built from both would repeat itself.
    replies: [firstSentences(body(source), 400)],
  });

  return intents;
}

/** The Personal record's public fields, as the About page reads them. */
export interface RawRecord {
  fullName?: string;
  livesIn?: string;
}

/**
 * Words a location question owns, so the privacy page's incidental "the
 * theme value lives in the browser" cannot answer "where do you live".
 */
const LOCATION_WORDS = [
  'where do you live', 'where are you based', 'where are you located', 'where are you from',
  'location', 'located', 'live', 'lives', 'based', 'residence', 'country',
  // Country synonyms and the colloquial "in the US": the record's words cover
  // "united states" and "america", but "us" alone is too common to own.
  'in the us', 'usa',
];

/**
 * The record's published facts as intents. The record is the source: a field
 * that is not published produces no intent, so the bar never states a fact
 * the page leaves out (ADR 0005).
 */
export function recordIntents(record: RawRecord): GeneratedIntent[] {
  if (!record.livesIn) return [];
  const fullName = record.fullName?.trim() || 'Pau Kim';
  const name = normalize(fullName);
  // Keep the first name as an alias while also owning the full published name.
  const names = [...new Set([name, name.split(' ')[0]])].filter(Boolean);
  return [
    {
      id: 'record-location',
      origin: 'record',
      // The place's own words too, so naming the country ("united states")
      // finds the same answer as asking where. Third-person questions use the
      // published name: the name alone answers as identity, so a where-question
      // that names the person keeps its own location answer.
      keywords: [
        ...LOCATION_WORDS,
        ...names.flatMap((name) => [
          `where is ${name}`,
          `where does ${name} live`,
          `where is ${name} based`,
          `where is ${name} located`,
          `where is ${name} from`,
        ]),
        ...words(record.livesIn),
      ],
      replies: [`${fullName} lives in ${record.livesIn}.`],
    },
  ];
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
  /** The privacy page's markdown, when the caller reads it. */
  privacy?: string;
  /** The published fields of the Personal record, when the caller reads it. */
  record?: RawRecord;
}): GeneratedKnowledge {
  const intents: GeneratedIntent[] = [];
  const links: GeneratedLink[] = [];
  const topics: GeneratedKnowledge['topics'] = [];

  for (const project of input.projects) {
    const meta = frontmatter(project.source);
    // Private and unfinished public projects never reach the Prompt bar.
    // Skipping them here keeps every derived intent, link and topic out of
    // the generated dataset in one place.
    if (meta.visibility === 'private' || meta.status === 'in progress') continue;
    const title = meta.title || project.slug;
    const summary = meta.summary || sectionSummary(project.source, 'built');
    const lower = title.toLowerCase();
    // A summary is prose, so it is read like the privacy page's: only words
    // that can name the project become keywords and topic words.
    const summaryWords = words(summary).filter((word) => !GENERIC_PROSE.has(word));
    const nameWords = lower
      .split(/[\s-]+/)
      .filter((word) => word.length > 1 && !STOP.has(word) && !GENERIC_PROSE.has(word));

    const replies = [summary].filter(Boolean);
    for (const heading of ['problem', 'built', 'how it works', 'the lucid loop', 'limits & next']) {
      const line = sectionSummary(project.source, heading);
      if (line) replies.push(line);
    }

    intents.push({
      id: `project-${project.slug}`,
      origin: `project/${project.slug}`,
      // The slug is a name the project is known by (its URL), so it reads
      // like the title: "model-lab" reaches Model Lab, not model choice.
      // The title as prose too: "goal loop" is how the hyphenated name is
      // written in a sentence, and it must still reach the project.
      keywords: [
        ...new Set([
          lower,
          lower.replace(/-/g, ' '),
          project.slug,
          ...nameWords,
          ...summaryWords.slice(0, 6),
        ]),
      ],
      replies: [...new Set(replies)],
    });

    topics.push({
      slug: project.slug,
      title,
      words: [...new Set([...words(title), ...summaryWords])],
    });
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

  intents.push(...recordIntents(input.record ?? {}));

  // Every page the layout links gets a name here, so a link request for one
  // is answered with its URL instead of the email fallback.
  links.push(
    { names: ['github', 'code', 'repositories', 'repos', 'profile'], label: 'GitHub', url: GITHUB },
    { names: ['email', 'mail', 'contact', 'reach you'], label: 'Email', url: `mailto:${EMAIL}`, note: EMAIL },
    { names: ['x', 'twitter', 'x profile'], label: 'X', url: 'https://x.com/kim_pau86116' },
    { names: ['youtube', 'youtube channel', 'video', 'videos'], label: 'YouTube', url: 'https://www.youtube.com/@paukim_ssh' },
    { names: ['home page', 'home', 'homepage', 'front page'], label: 'Home', url: '/' },
    { names: ['about page', 'about', 'bio'], label: 'About', url: '/about/' },
    { names: ['faq', 'questions', 'answers'], label: 'FAQ', url: '/faq/' },
    { names: ['work page', 'work', 'projects', 'portfolio'], label: 'Work', url: '/work/' },
    { names: ['notes page', 'notes', 'learnings', 'ideas'], label: 'Notes', url: '/notes/' },
    // "agent link" and "agent view link" are how the page is named in the
    // layout's page index, so both phrasings must reach it.
    { names: ['agents page', 'agents', 'agent', 'agent view', 'agent view link', 'for agents'], label: 'For agents', url: '/agents/' },
    { names: ['privacy page', 'privacy', 'privacy policy', 'policies'], label: 'Privacy & policies', url: '/privacy/' },
  );

  // The privacy page answers from its own text, with keywords only for words
  // the rest of the site does not already use (see privacyIntents): the
  // generated keywords, the link names, the project topics, and the
  // hand-written intents count as taken.
  //
  // Only what the matcher can actually route on counts: a word that appears
  // in a page's prose but in no keyword, link name, or topic is owned by
  // nobody, so excluding it would leave the privacy answer unreachable
  // ("analytics", "evidence", "mailing list") without protecting any other
  // answer.
  if (input.privacy) {
    const shared = new Set<string>();
    for (const intent of intents) for (const keyword of intent.keywords) shared.add(keyword.toLowerCase());
    for (const link of links) for (const name of link.names) shared.add(name.toLowerCase());
    for (const topic of topics) for (const word of topic.words) shared.add(word);
    for (const bar of barIntents) for (const keyword of bar.keywords) shared.add(keyword.toLowerCase());
    // The checks before keyword matching own their own words too: a theme
    // request ("use dark mode"), a page play ("tilt the page"), or a clock
    // question must not be answered from the privacy page instead.
    for (const word of EARLIER_MATCHERS) shared.add(word);
    intents.push(...privacyIntents(input.privacy, shared));
  }

  return { intents, links, topics };
}
