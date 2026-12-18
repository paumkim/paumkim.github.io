/**
 * A small English realizer: the morphology and grammar that turn structured
 * clauses into sentences.
 *
 * Most replies come from the site's own prose. A sentence that was never
 * written down can still be said, though: a fact is a clause (subject, verb,
 * object), and English tells you how to inflect and order it. This module owns
 * exactly that part - plural and third-person forms, past tense, a/an,
 * subject-verb agreement, negation with do-support, coordinated verbs, and
 * relative clauses - so a caller supplies the words and gets grammar back.
 *
 * Deliberately bounded: the irregular forms this site's vocabulary needs are
 * listed below and everything else follows the regular English rules. It never
 * invents content and never decides a fact: the caller supplies every word.
 */

/** One fact to say: a subject, a verb, and an optional complement. */
export interface Clause {
  /** The subject phrase: "I", "goal-loop", "the Prompt bar", "three projects". */
  subject: string;
  /** The verb lemma: "be", "have", "run", "generate". */
  verb: string;
  /** The complement, if the verb takes one: "a workspace", "in your browser". */
  object?: string;
  negated?: boolean;
  tense?: 'present' | 'past';
  /** Force the subject's grammatical number when the words cannot say it. */
  number?: 'singular' | 'plural';
}

// ---------------------------------------------------------------------------
// Morphology
// ---------------------------------------------------------------------------

const IRREGULAR_PLURALS: Record<string, string> = {
  person: 'people', child: 'children', man: 'men', woman: 'women',
  foot: 'feet', tooth: 'teeth', goose: 'geese', mouse: 'mice', ox: 'oxen',
  datum: 'data', medium: 'media', criterion: 'criteria', phenomenon: 'phenomena',
  analysis: 'analyses', basis: 'bases', crisis: 'crises', thesis: 'theses',
  index: 'indices', matrix: 'matrices', vertex: 'vertices', appendix: 'appendices',
  cactus: 'cacti', focus: 'foci', fungus: 'fungi', nucleus: 'nuclei',
  radius: 'radii', stimulus: 'stimuli', syllabus: 'syllabi',
  sheep: 'sheep', fish: 'fish', species: 'species', series: 'series',
  leaf: 'leaves', life: 'lives', wife: 'wives', knife: 'knives',
  wolf: 'wolves', half: 'halves', shelf: 'shelves', self: 'selves', thief: 'thieves',
  hero: 'heroes', potato: 'potatoes', tomato: 'tomatoes', echo: 'echoes',
};

/** Nouns with no plural use: a count of them never changes the word. */
const UNCOUNTABLE = new Set([
  'information', 'advice', 'software', 'hardware', 'knowledge', 'evidence',
  'feedback', 'research', 'traffic', 'content', 'equipment', 'homework',
]);

/** Words already plural that end in -s, so the -s heuristic must not run. */
const PLURAL_HEADS = new Set([
  ...Object.values(IRREGULAR_PLURALS),
  'they', 'we', 'you', 'these', 'those',
]);

/** Singular nouns that end in -s: the heuristic must not read them as plural. */
const SINGULAR_S = new Set([
  'this', 'is', 'was', 'has', 'does', 'news', 'series', 'species', 'status',
  'analysis', 'basis', 'crisis', 'thesis', 'process', 'access', 'address',
  'business', 'class', 'glass', 'boss', 'gas', 'plus', 'yes', 'us', 'always',
  'perhaps', 'less', 'unless', 'across', 'various', 'previous', 'famous',
  'serious', 'nervous', 'curious', 'obvious', 'anonymous', 'anonymous',
]);

function matchCase(source: string, result: string): string {
  return /^[A-Z]/.test(source) ? result[0].toUpperCase() + result.slice(1) : result;
}

/** The plural of a noun: irregulars first, then the regular English rules. */
export function plural(noun: string): string {
  const lower = noun.toLowerCase();
  const irregular = IRREGULAR_PLURALS[lower];
  if (irregular) return matchCase(noun, irregular);
  if (UNCOUNTABLE.has(lower)) return noun;
  if (/(?:s|x|z|ch|sh)$/i.test(noun)) return `${noun}es`;
  if (/[^aeiou]y$/i.test(noun)) return `${noun.slice(0, -1)}ies`;
  return `${noun}s`;
}

/** A count and its noun: "1 turn", "2 turns", "0 turns". */
export function counted(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun : plural(noun)}`;
}

/** How many vowel groups a word has: one group reads as one syllable. */
function vowelGroups(word: string): number {
  return word.match(/[aeiouy]+/gi)?.length ?? 0;
}

/** A final consonant is doubled before -ed/-ing for a one-syllable CVC word. */
function doublesFinal(verb: string): boolean {
  if (vowelGroups(verb) !== 1) return false;
  const [, last, middle, before] = /([^aeiouywx])([aeiou])([^aeiouywx])$/i.exec(verb) ?? [];
  return Boolean(last && middle && before);
}

const IRREGULAR_3SG: Record<string, string> = {
  be: 'is', have: 'has', do: 'does', go: 'goes', die: 'dies',
};

/** The verb as a third-person singular: "runs", "watches", "carries", "has". */
export function thirdPerson(verb: string): string {
  const lower = verb.toLowerCase();
  if (IRREGULAR_3SG[lower]) return matchCase(verb, IRREGULAR_3SG[lower]);
  if (/(?:s|x|z|ch|sh)$/.test(lower)) return `${verb}es`;
  if (/[^aeiou]y$/.test(lower)) return `${verb.slice(0, -1)}ies`;
  return `${verb}s`;
}

const IRREGULAR_PAST: Record<string, string> = {
  be: 'was', have: 'had', do: 'did', go: 'went', run: 'ran', write: 'wrote',
  build: 'built', make: 'made', give: 'gave', take: 'took', see: 'saw',
  say: 'said', get: 'got', come: 'came', know: 'knew', think: 'thought',
  find: 'found', keep: 'kept', hold: 'held', lead: 'led', break: 'broke',
  begin: 'began', choose: 'chose', speak: 'spoke', read: 'read', set: 'set',
  put: 'put', cut: 'cut', hit: 'hit', let: 'let', send: 'sent', spend: 'spent',
  sit: 'sat', stand: 'stood', win: 'won', lose: 'lost', pay: 'paid',
  meet: 'met', feel: 'felt', leave: 'left', bring: 'brought', buy: 'bought',
  teach: 'taught', catch: 'caught', fight: 'fought', sleep: 'slept',
  eat: 'ate', drink: 'drank', sing: 'sang', swim: 'swam', ride: 'rode',
  drive: 'drove', fly: 'flew', grow: 'grew', throw: 'threw', wear: 'wore',
  bear: 'bore', become: 'became', fall: 'fell', forget: 'forgot',
  freeze: 'froze', hide: 'hid', rise: 'rose', shake: 'shook', shoot: 'shot',
  steal: 'stole', stick: 'stuck', strike: 'struck', tear: 'tore', wake: 'woke',
};

const IRREGULAR_PARTICIPLE: Record<string, string> = {
  be: 'been', have: 'had', do: 'done', go: 'gone', run: 'run', write: 'written',
  build: 'built', make: 'made', give: 'given', take: 'taken', see: 'seen',
  say: 'said', get: 'got', come: 'come', know: 'known', think: 'thought',
  find: 'found', keep: 'kept', hold: 'held', lead: 'led', break: 'broken',
  begin: 'begun', choose: 'chosen', speak: 'spoken', read: 'read', set: 'set',
  put: 'put', cut: 'cut', hit: 'hit', let: 'let', send: 'sent', spend: 'spent',
  sit: 'sat', stand: 'stood', win: 'won', lose: 'lost', pay: 'paid',
  meet: 'met', feel: 'felt', leave: 'left', bring: 'brought', buy: 'bought',
  teach: 'taught', catch: 'caught', fight: 'fought', sleep: 'slept',
  eat: 'eaten', drink: 'drunk', sing: 'sung', swim: 'swum', ride: 'ridden',
  drive: 'driven', fly: 'flown', grow: 'grown', throw: 'thrown', wear: 'worn',
  bear: 'borne', become: 'become', fall: 'fallen', forget: 'forgotten',
  freeze: 'frozen', hide: 'hidden', rise: 'risen', shake: 'shaken',
  shoot: 'shot', steal: 'stolen', stick: 'stuck', strike: 'struck',
  tear: 'torn', wake: 'woken',
};

function regularPast(verb: string): string {
  if (/e$/i.test(verb)) return `${verb}d`;
  if (/[^aeiou]y$/i.test(verb)) return `${verb.slice(0, -1)}ied`;
  if (doublesFinal(verb)) return `${verb}${verb.at(-1)}ed`;
  return `${verb}ed`;
}

/** The simple past: "generated", "ran", "stopped", "carried". */
export function past(verb: string): string {
  const lower = verb.toLowerCase();
  const irregular = IRREGULAR_PAST[lower];
  return irregular ? matchCase(verb, irregular) : regularPast(verb);
}

/** The past participle: "generated", "run", "stopped". */
export function participle(verb: string): string {
  const lower = verb.toLowerCase();
  const irregular = IRREGULAR_PARTICIPLE[lower];
  return irregular ? matchCase(verb, irregular) : regularPast(verb);
}

/**
 * Every surface form this module knows for a verb: "sleep", "sleeps",
 * "sleeping", "slept". The verb is one word: a multi-word phrase is the
 * caller's to spell out.
 */
export function verbForms(verb: string): string[] {
  return [...new Set([verb, thirdPerson(verb), gerund(verb), past(verb), participle(verb)])];
}

/** The -ing form: "running", "making", "seeing", "generating". */
export function gerund(verb: string): string {
  const lower = verb.toLowerCase();
  if (lower === 'be') return 'being';
  if (/e$/i.test(verb) && !/(?:ee|oe|ye)$/i.test(verb)) return `${verb.slice(0, -1)}ing`;
  if (doublesFinal(verb)) return `${verb}${verb.at(-1)}ing`;
  return `${verb}ing`;
}

const AN_BY_SOUND = new Set(['hour', 'honest', 'honor', 'honour', 'heir', 'herb']);
const A_BY_SOUND = new Set([
  'one', 'once', 'user', 'users', 'unique', 'university', 'union', 'unit',
  'united', 'useful', 'usual', 'european', 'ubiquitous',
]);

/** The indefinite article for the next word, by sound: "a script", "an agent". */
export function article(noun: string): string {
  const first = noun.trim().split(/\s+/)[0] ?? '';
  if (!first) return 'a';
  const lower = first.toLowerCase();
  if (AN_BY_SOUND.has(lower)) return 'an';
  if (A_BY_SOUND.has(lower)) return 'a';
  // An acronym is read by letter name: an FAQ, an MDP, a URL.
  if (/^[A-Z]{2,}$/.test(first)) return /^[AEFHILMNORSX]/.test(first) ? 'an' : 'a';
  return /^[aeiou]/i.test(lower) ? 'an' : 'a';
}

// ---------------------------------------------------------------------------
// Agreement and clause realization
// ---------------------------------------------------------------------------

type GrammaticalNumber = 'first' | 'second' | 'third-singular' | 'third-plural';

const PLURAL_QUANTIFIERS = new Set([
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'many', 'several', 'all', 'both', 'few', 'some', 'most',
]);

function headOf(subject: string): string {
  const words = subject.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words[words.length - 1] ?? '';
}

function looksPlural(head: string): boolean {
  if (PLURAL_HEADS.has(head)) return true;
  if (SINGULAR_S.has(head)) return false;
  if (/(?:ss|us|is)$/.test(head)) return false;
  return head.endsWith('s');
}

function numberFor(subject: string, forced?: 'singular' | 'plural'): GrammaticalNumber {
  const words = subject.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const head = headOf(subject);
  if (head === 'i') return 'first';
  if (head === 'you') return 'second';
  if (forced === 'plural') return 'third-plural';
  if (forced === 'singular') return 'third-singular';
  if (words.some((word) => PLURAL_QUANTIFIERS.has(word))) return 'third-plural';
  if (/^\d+$/.test(head) && Number(head) !== 1) return 'third-plural';
  return looksPlural(head) ? 'third-plural' : 'third-singular';
}

function beForm(n: GrammaticalNumber, tense: 'present' | 'past'): string {
  if (tense === 'past') return n === 'first' || n === 'third-singular' ? 'was' : 'were';
  if (n === 'first') return 'am';
  if (n === 'second' || n === 'third-plural') return 'are';
  return 'is';
}

/** The verb phrase: agreement, tense, and negation with do-support. */
function verbPhrase(c: Clause): string {
  const n = numberFor(c.subject, c.number);
  const tense = c.tense ?? 'present';
  const verb = c.verb;
  const lower = verb.toLowerCase();
  if (lower === 'be') return `${beForm(n, tense)}${c.negated ? ' not' : ''}`;
  if (c.negated) {
    const aux = tense === 'past' ? 'did' : n === 'third-singular' ? 'does' : 'do';
    return `${aux} not ${verb}`;
  }
  if (tense === 'past') return past(verb);
  return n === 'third-singular' ? thirdPerson(verb) : verb;
}

/** One clause in words: "I do not sleep", "goal-loop generates a workspace". */
export function clause(c: Clause): string {
  const parts = [c.subject.trim(), verbPhrase(c)];
  if (c.object?.trim()) parts.push(c.object.trim());
  return parts.filter(Boolean).join(' ');
}

/** Capitalise a realised fragment and finish it with a period. */
export function finish(text: string): string {
  const out = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(out) ? out : `${out}.`;
}

/** A clause finished as a sentence, capitalised unless the caller says not. */
export function sentence(c: Clause, options: { capitalize?: boolean } = {}): string {
  return options.capitalize === false ? `${clause(c)}.` : finish(clause(c));
}

/** A list in English: "a", "a and b", "a, b, and c". */
export function conjoin(items: string[], connective: 'and' | 'or' = 'and'): string {
  const kept = items.filter(Boolean);
  if (kept.length <= 1) return kept[0] ?? '';
  if (kept.length === 2) return `${kept[0]} ${connective} ${kept[1]}`;
  return `${kept.slice(0, -1).join(', ')}, ${connective} ${kept.at(-1)}`;
}

/**
 * Several clauses under one subject, as one grammatical sentence piece.
 *
 * Same subject, same tense, all negated, no complements: one auxiliary
 * carries them all ("I do not sleep, eat, or dream."). Same subject, all
 * positive: each verb agrees on its own ("it runs, sleeps, and eats.").
 * Anything else keeps every clause whole, joined by "and".
 */
export function coordinated(clauses: Clause[]): string {
  const kept = clauses.filter((c) => c.verb);
  if (kept.length === 0) return '';
  if (kept.length === 1) return clause(kept[0]);
  const [first] = kept;
  const sameSubject = kept.every((c) => c.subject === first.subject);
  const sameTense = kept.every((c) => (c.tense ?? 'present') === (first.tense ?? 'present'));
  const allNegated = kept.every((c) => c.negated);
  const allPositive = kept.every((c) => !c.negated);
  const bare = kept.every((c) => !c.object);
  if (sameSubject && sameTense && bare && allNegated) {
    const n = numberFor(first.subject, first.number);
    const aux =
      (first.tense ?? 'present') === 'past' ? 'did' : n === 'third-singular' ? 'does' : 'do';
    const verbs = conjoin(kept.map((c) => c.verb), 'or');
    return `${first.subject} ${aux} not ${verbs}`;
  }
  if (sameSubject && sameTense && bare && allPositive) {
    const verbs = conjoin(kept.map((c) => verbPhrase(c)), 'and');
    return `${first.subject} ${verbs}`;
  }
  return kept.map((c) => clause(c)).join(', and ');
}

/**
 * A relative clause attached to a noun phrase: "a script that runs in your
 * browser", "Pau Kim, who builds workspaces".
 */
export function relative(
  noun: string,
  c: Omit<Clause, 'subject'>,
  pronoun: 'that' | 'who' | 'which' = 'that',
): string {
  const antecedent = noun.trim();
  const realized = clause({ ...c, subject: antecedent });
  return `${antecedent} ${pronoun}${realized.slice(antecedent.length)}`;
}
