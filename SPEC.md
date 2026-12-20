# SPEC

## Purpose
Personal portfolio for **Pau Kim**, early-career automation engineer. Targets junior
automation roles, small pilot projects, and authorized early-access model testing.
Static site hosted on Cloudflare Workers, with GitHub Pages as the fallback. Quiet,
text-first, easy to update.

## Audience
A hiring manager or a potential client. They should understand who Pau is, what he does,
and how to reach him without scrolling or guessing.

## Content

### Identity
- Name: Pau Kim
- Role line: "Early-career automation engineer. I build model-agnostic agent systems:
  the workspace agents start in, the harness they run in, and the judgment to stop
  them when they get stuck."
- Email: paukim.portfolio@gmail.com (mailto link)
- GitHub: https://github.com/paumkim

### Projects (finished work, labeled practice, and named private work)
Unfinished public projects are excluded on purpose: they cost more to explain than they return.
A project marked `visibility: private` is the exception: it is named on `/work` with a Private
tag, without a detail page, repository link, or Prompt-bar entry, so readers know what Pau is
working on without guessing what can be shared. Self-directed practice is listed only when
labeled as practice, not client work or a product.

| Slug | Title | Status | One line |
| --- | --- | --- | --- |
| `goal-loop` | goal-loop | live | Generates a ready workspace for an agent in milliseconds. Open your CLI and everything is set up. |
| `model-lab` | Model Lab | live | Sustained multi-model testing and loop-breaking field notes. Self-directed practice, not client work or a software product. |
| `this-site` | This site | live | Static Astro portfolio whose Prompt bar answers locally, with no model and no backend. |

Each project is one markdown file in `content/projects/` with frontmatter:
`title, year, status, visibility (public by default), summary, link` and a body of a few
short paragraphs. Adding a project = adding a file. No layout edits.

### Pages
- `/` complete shell: hero block (display headline, action row, proof strip,
  lucid-loop field note, availability line — junior roles / pilot projects /
  authorized early-access model testing), selected work (first 3), a compact
  Model Lab pointer linking to `/work/model-lab/`, and starter-work offers
  with a single email CTA.
- `/work` all listed projects and practice notes, newest first. A private
  entry is tagged Private at its right edge and does not link to details.
- `/work/<slug>` project detail for public projects. `model-lab` is labeled
  self-directed practice.
- `/work/model-comparison/` Model selection comparison: a static, data-driven
  table and accessible radar/spider-web chart loaded from
  `content/model-comparison.json`. The initial dataset is empty and has a useful
  empty state. Each model has an id, name, and labeled numeric scores. Records
  may also carry optional provider, model, task, source, sourceUrl, and
  `YYYY-MM-DD` date metadata. Scores may carry a unit and a direction of
  `higher` or `lower`; omitted direction safely defaults to `higher`. The raw
  table shows supplied provenance, units, and directions. Each criterion is
  normalized independently for the chart: lower-is-better values are inverted so
  lower raw values plot farther out, while higher-is-better values keep the
  existing behavior. Raw values remain available in an accessible table. The
  comparison dataset ships empty. A separately credited third-party reference
  image is displayed with links to its creator and original post; it is not
  included in the dataset.
- `/about` early-career builder page: a Personal record (display name and residence
  published; birth date with the age derived at build time, birthplace, family,
  marriage, children, and an income ledger are supported but stay off the page while
  unpublished), then what Pau has actually done, how he chooses models, the lucid
  loop, current status, contact.
- `/faq` short answers: who/what, experience, open to work, model-testing
  access, cost and model choice, contact. Plus a prefilled email link.
- `/agents` how agents should read this site (plain HTML, sitemap, llms.txt),
  what local docs is and its limits, and the published GitHub Pages limits of
  the fallback host and what keeps the site within GitHub's terms. Linked from
  the footer.
- `/privacy` the footer's privacy and policy footnote. It states what is
  tracked (nothing beyond the hosts' server logs, the browser-local theme value,
  the local-only Prompt bar, and email), what is kept (the inbox only), the
  search practices the site refuses (cloaking, keyword stuffing, doorway pages,
  link schemes, scaled auto-generated pages), and the fact-checking rules
  (claims need evidence; project summaries share their source with project
  pages; corrections are named). The footer links it and adds the short line
  "No cookies, no analytics, no ads". `llms.txt` lists it, and
  `tests/privacy-policy.test.ts` keeps the promises from drifting. The Prompt
  bar answers privacy questions from the page's own text too: its sections
  become intents in the generated knowledge, with keywords only for words no
  other answer already routes on (a keyword, link name, or topic) and that can
  identify the page: a word ordinary prose uses anyway ("one", "like", "any",
  "value") is not a privacy keyword, while a word the page actually names its
  subject with ("cookies", "analytics", "evidence", "mailing list") stays.
- `/llms.txt` a plain-text map for language models, generated at build time
  from the site and the projects: pages, starter offers, availability, contact,
  and each project's page and repository. `robots.txt` points at it and at the
  sitemap.
- `/notes/rss.xml` the Notes feed (RSS 2.0): every published note, newest first,
  generated at build time from the same collection the pages read. The head
  links it as an alternate feed.
- The head carries one JSON-LD graph: Person (with seeks), WebSite, and the
  starter offers as a ProfessionalService OfferCatalog, so agentic search
  tools extract the profile without guessing.

Global footer: a Prompt bar, GitHub, email.

### Celebration

A quiet one-line ribbon on the home page on a celebration day (a birthday, an
anniversary), driven by `content/celebrations.json`: each entry is a month, a
day, a title, and an optional note, and repeats every year. The day is decided
in the reader's browser from the device clock (the site is static, so a
build-time date would be wrong the next day), and only that line is revealed:
no popup, no dismiss button, no call to action, no motion, nothing stored. No
year and no age is published; without JavaScript nothing shows and no other
content is hidden. Adding an event is one JSON entry.
  Colophon line optional ("Built with Astro").

## Design
- Direction A, The Document: one column, hairline rules, generous whitespace.
- Palette: light paper `#FAFAF7`, ink `#161616`, gray `#6F6F6F`; dark paper `#131312`,
  ink `#ECEaE4`, gray `#9C9A92`. No accent color. Links are ink with an underline.
- Light and dark themes: follows the system preference on first visit, a nav toggle
  overrides it, and the choice is remembered. Print output is always light.
- Type: one sans family. Hierarchy from size and weight only.
- No motion, no hero image, no modal, no screenshots required.
- The Prompt bar is progressive enhancement: without JavaScript it is a mailto form. With
  JavaScript it runs a small scripted session: the Responder answers from what this site says
  about Pau, the conversation is replayed turn by turn so it can recall what was asked before,
  repeat the last exchange, resolve "that link" to a real link, and expand a bare follow-up
  onto the previous subject (after a recall or a repeat, onto the question it recalled or
  repeated, never onto the request itself). Each reply is composed to the prompt: a greeting is greeted,
  a farewell is acknowledged, a thin keyword match keeps its answer but offers a rephrase,
  a follow-up names the topic it continues, a fallback names the subject it could not answer
  and lists the closest real subjects, and questions about the bar itself ("are you a
  person?") get an honest answer. Everyday moves have their own authored lines: meeting
  someone, laughter, a joke request, a question about the bar's body or languages, a
  complaint that the last answer missed ("that's not what i meant" is not answered with a
  random fact), and hobbies ("do you like music?") get a no-tastes line while a work
  question that mentions one keeps its own subject. The bar does not invent sentences:
  a move with no line still falls through to the content match or the fallback. Its
  speech is free where it makes no claim: a prompt about the bar itself that no
  grounded source answers (tastes, a body, learning, age, what it is doing, a social
  closing) gets an honest line for its whole class, checked late enough that a real
  site subject always wins. Those lines are realised, not quoted: a small English
  realizer (`src/shared/prompt/realize.ts`) owns plural and third-person forms, past
  tense, a/an, subject-verb agreement, negation with do-support, coordinated verbs,
  and relative clauses, so a compound ask ("do you sleep and eat?") becomes one
  grammatical sentence ("I do not sleep or eat.") by rule, and the same morphology
  renders counted trace text ("1 match", "2 matches"). The morphology also reads the
  prompt: every surface form of a verb the bar knows ("sleeping", "slept",
  "dreaming") reaches the class it belongs to, so a known fact is not lost to an
  inflected word, and the fallback is kept for what the bar truly has nothing on.
  A general language layer reads the prompt's form (Prompt shape: question word, yes/no,
  imperative, negation, subject phrase) and never decides a fact: a multi-part question is
  answered part by part when the parts land on different grounded sources or say
  different things, a part that asks for the theme or a page play is answered by that
  tool (one tool per reply; a second request is told how, and a clear part never clears
  mid-answer), and the same
  prompt asked twice is answered another way from the same intent when it can be. A
  one-letter typo is repaired against the words the matcher already knows, so “emain”
  still reaches email and a known word is never rewritten; a common English word is
  never rewritten either, so “status” is not read as “states” just because the
  record says United States. A match is hedged only when it
  is thin and not clearly ahead: a tie (“lab”) keeps the hedge, one specific keyword with
  no competitor does not. “clear” (and “start over”, “new conversation”) empties the
  transcript and its stored session, while “clear cookies” stays a privacy question. A
  theme word with on or off (“light off”, “light onn”) gets guidance instead of silence.
  Anything it does not know falls back to a
  prefilled email. It also knows the page it is rendered on: "what is this page
  about?" answers with that page's title, path, and description, and "what time
  is it?" answers from the device clock (nothing fetched or sent; a named city it
  cannot resolve is not passed off as local). The theme is the one prompt that
  changes the page: a clear request ("use dark mode", "switch to light theme",
  "toggle the theme") applies it through the header toggle, so the fade,
  storage, and aria state stay in one code path. The second tool is page play:
  "tilt" leans the page, "barrel roll" spins it once, and "reset" undoes it,
  as one attribute on the page with no popup, no sound, and nothing stored;
  a mention ("what is a barrel roll?") or a negation never acts, and
  reduced motion turns both off. Look-alikes never act:
  questions, opinions, negations, and color words about something else
  ("make the text light gray") get guidance or a normal answer instead. Every
  reply's decisions are recorded as real Trace steps (which checks ran, in
  order, and what they found) and shown in a collapsed "Trace · N steps"
  block above the reply: expandable, counted, kept out of the transcript text,
  and dropped from stored-turn replay like the mail link. Each reply runs
  through an Agent loop (state, action, reward, next state, policy) replayed
  from the transcript. The decision script says which grounded answers a
  prompt admits and which one is the default; the policy ranks that set by
  mean reward, so a longer transcript can move the pick to another answer
  the same prompt admits, and the reply always comes from the pick the Trace
  names. A stored turn keeps the action it took, so a recited fact is learned
  as a `script` instead of guessed as an `answer`; a turn's topic is the
  matched intent id rather than a raw prompt fragment, so rephrasing one
  subject does not count as a new topic. The Trace records retrieval before it
  scores the reply, the policy choice before it attaches a project page, and a
  project page is stored as its own link entry, so it survives a reload with
  the reply it belongs to. A transition's reward stays pending until the next
  prompt scores it; the delayed reward line names the previous action it
  scores, counts read as singular or plural, and the policy line shows the
  priors of unobserved answer and fallback actions. Asking for a link right
  after an answer counts as engagement, not as abandoning the topic, and a
  contact question that names one channel ("email please", "what is your
  github?") answers with that channel instead of the whole paragraph. The transcript keeps
  whole turns in a 240-entry window instead of freezing after ten. A reply the
  loop is not sure about is scored before it goes out: a fallback or a thin
  match is retried with a different grounded approach (the page index, then
  the runner-up intent), at most one retry per approach, and the better
  attempt wins. A sure reply is not retried, and a retry never invents a new
  source. A prompt is clipped to 4,000 characters when it is submitted and
  when a stored transcript is replayed, so a pasted document cannot make the
  bar slow, fill sessionStorage, or dominate the replay; the policy replay is
  one pass over the turns, not a re-walk per turn. Matching reuses structural
  work: an intent's normalized keywords and the typo vocabulary are built once
  per intent set, and typo candidates are indexed by first letter and length,
  so a prompt pays for its own words only. Enter
  sends, Shift+Enter adds a line, and the field grows with the text. The bar is
  two floating layers, not one stacked box: the transcript is its own rounded
  card above a one-row composer, and the status caption sits under the
  composer. The composer carries no glyph; its circular send button keeps an
  accessible "Send" label and the prefilled mail fallback.
- The Responder is deterministic and local: no network, no model, no API key, no backend.
  Intents cover identity, work, projects, availability, contact, skills, goal-loop, this
  site, model testing / early access, model choice and cost, and the lucid loop.
- The Prompt bar's knowledge is a generated dataset, not hand-edited copy: `script/generate-knowledge.mjs`
  reads `content/` and writes `src/shared/prompt/generated-knowledge.ts` (intents, links, topics)
  before every dev server and build. Adding a markdown file is the only edit. CI runs the test
  suite and fails when the committed dataset is stale (`npm run knowledge:check`).
- The email address is the only call to action. Starter-work offers on the home page each
  end in the same email link.
- Social card: `public/social-card.svg` (1200x630, paper/ink document style), referenced by
  `og:image` and `twitter:card` in the Base layout. JSON-LD Person carries `knowsAbout`
  (agent reproducibility and automation, model evaluation, model routing); `sameAs` is
  GitHub only.

## Structure
- Astro, static output, content collections.
- Deploy to Cloudflare Workers (primary) and GitHub Pages (fallback), each from a
  GitHub Actions workflow.
- Base-path aware, so both `pauk.github.io` and `pauk.github.io/<repo>` work.
- Semantic HTML, real metadata (title, description, Open Graph, JSON-LD Person).
- No JavaScript required to read any page.

## Acceptance criteria
- [x] Home page answers who / what / how to reach (single column, responsive), states
  early-career positioning and availability, and offers starter work via email.
- [x] Every internal link resolves (checked by the postbuild guard); the contact
  address is a `mailto:` link.
- [x] Adding a markdown file to `content/projects/` adds a build/practice page with no
  layout change (goal-loop, Model Lab, and this site are listed).
- [x] A `visibility: private` project is named on `/work` with a Private tag and has no
  detail page, repository link, homepage slot, llms.txt entry, or Prompt knowledge.
- [x] About, FAQ, and Responder copy match the early-career positioning; no placeholders,
  old jobs, education skeleton, or fake senior styling remain.
- [x] About shows the Personal record; age and income totals are derived from
  `content/record.json`, never typed into the page.

## Page script
- [x] Each page compiles a script for the Prompt bar from what it publishes,
  at build time: the About page from the Personal record, the FAQ page from
  its own markdown. Nothing is typed into a reply by hand; add a fact to the
  content and the assistant knows it on the next build.
- [x] The script is recited before generic keyword matching, and the Trace
  block records which line answered (`Read the page script: record · age`).
- [x] The age is computed in the browser from the birth date at the moment
  asked, so it stays right between deploys; when the record publishes no birth
  date, the assistant says so instead of guessing.
- [x] A field the record leaves out is never recited (ADR 0005): the script
  follows the page, not a private copy.
- [x] Zero blocking overlays; no content hidden behind interaction.
- [ ] Lighthouse: accessibility and SEO at 100 on the deployed site (not run yet).
- [x] Deployed and reachable on Cloudflare Workers
  (https://pau-portfolio.paumkim.workers.dev) and GitHub Pages
  (https://paumkim.github.io).

## Calculator
- [x] Arithmetic prompts are computed exactly in the browser: both spellings
  ("what is one plus one", "1+1"), + - * / % ^, parentheses, decimals, sqrt,
  percent-of, and number words ("one hundred twenty three"). The reply shows
  the expression, so the answer can be checked: "1 + 1 = 2".
- [x] Never eval(): the prompt is tokenized and parsed by a recursive descent
  parser with math precedence (-2^2 = -4, 2^3^2 = 512).
- [x] Recognition is narrow: the whole prompt must be arithmetic, so a sentence
  with a number ("i have 3 apples"), a date (2024-2025), or 24/7 is answered as
  before, even framed as a question ("what is 24/7"). Division by zero is
  reported, not crashed, and overflow is told apart from it: a result too large
  for a number says so instead of blaming a zero divisor, and a zero divisor
  that yields NaN (0/0, 1%0) is still named a zero divisor. Number words scale
  past a million (billion, trillion), and a written number before a scale word
  multiplies it the same way ("1 billion", "1.5 million", "100 thousand"). A
  question frame or a trailing "equals"
  does not hide the math ("what is the square root of 16", "2 plus 2 equals"),
  and "negative" reads as a sign.
- [x] Multi-operation answers show the working: the expression is reduced one
  real operation at a time ("2 * (3 + 4)" → "2 * 7" → "14"), in operation
  order, not a script written after the fact. A one-operation answer stays one
  line ("1 + 1 = 2"). A value printed in exponent notation ("1e-20",
  "1.18059162072e+21") or with grouped thousands ("1,710 - 2,592") reads back
  as arithmetic, so every printed line can be pasted in and checked; a written
  year range ("2024-2025") stays a date.
- [x] "step by step", "explain", "show your work", or "why?" forces the full
  working, even for one operation; "why?" after a calculation redoes that
  calculation. A steps request with its own topic ("explain goal-loop") is not
  about the math.

## Prompt language
- [x] Prompt shape is read from the prompt itself (`src/shared/prompt/shape.ts`): kind
  (greeting, thanks, yes/no, wh-question, imperative, statement), question word,
  negation, and the subject phrase. It reads form only and never decides a fact.
- [x] A prompt that is only a yes/no reply ("yes", "no", "ok", "sure", "maybe",
  "no thanks") is answered as the reply it is: "no" is not read as the privacy page
  and "yes" is not a cold fallback. It gets one short honest line, and a real
  question that follows the word keeps its own path ("no cookies" stays a privacy
  question). A short reply idiom keeps its meaning ("no way" is a no, "yes and no"
  holds both, "of course" is a yes), and a two-letter word is never a prefix hit
  for a longer keyword ("no" does not stand in for "nothing").
- [x] A multi-part prompt is answered part by part when the parts land on different
  grounded sources (page, clock, page script, calculator, site content) or say
  different things from the same source ("2+2 and 3+3", "2 plus 2 and 3 plus 3":
  "plus" is arithmetic before it is a conjunction, so it separates only when no
  stronger separator already did). A part that matches nothing
  is left out, never padded with a fallback, and each part stays whole, so nothing is
  invented to join them; when only one part matched, its answer (and its tool) stands
  instead of the whole prompt falling back or answering from a thinner reading (a thin
  keyword match, or a mere mention of the theme or a play); a steps request inside a part
  keeps its working. A part that
  asks for the theme or a page play is answered by that tool, not by a keyword
  coincidence: one tool per reply is applied, a second request gets guidance instead,
  and a clear part never clears the transcript mid-answer. A part that asks for a link
  is answered by link handling (named, or borrowed from the earlier topic) and a link
  that is not there keeps the honest missing-link reply instead of a keyword
  coincidence; one link per reply is shown, and a second is named in full.
- [x] The same prompt asked twice gets another reply from the same intent when one
  exists, prefixed "More on that:"; the variation stays as grounded as the first answer.
  The earlier answer is read for the fact it started from even when it was decorated,
  a variation already given as support is not new, and when nothing new is left the
  reply is not framed as "more" and the support is not repeated.
- [x] A repeat request ("say that again") with no earlier exchange says there is
  nothing to repeat instead of answering a word in it, and an ordinal recall
  ("the second question") with no such turn says how many earlier questions exist.
- [x] A fallback echoes the subject it could not answer (when the prompt has one) and
  offers the topics the prompt came closest to first, with email as the exit.
- [x] "Give me that link" resolves against the most recent topic even when an unrelated
  turn ("what time is it?") came after it. Only a request with no subject of its own
  borrows the earlier topic: a named request ("where is my data stored") keeps its own
  words, so a previous project turn cannot hijack it, however many turns precede it.
- [x] A named link request that finds no link is still a question: when the site
  content answers it confidently, that answer is given; otherwise the honest
  missing-link reply stands.
- [x] A complete question made only of question filler ("what do you do?",
  "who are you?") is answered directly instead of expanded as a bare follow-up,
  and it is not credited as engagement with the previous answer. "Show the
  steps" after a calculation explains that calculation.
- [x] A follow-up that asks for more ("tell me more") advances to another fact
  from the same intent; when no new fact is left, it says so instead of
  repeating the last answer verbatim. It continues the last subject: after a
  recall or a repeat it expands onto the question that was recalled or
  repeated, and after a link request onto the topic before it, so a request is
  never quoted back as the topic. A link request right after an answer is
  engagement (reward +1) and its state topic is the subject it continues.
- [x] A contact question that names one channel ("email please", "what is
  your github?") answers with that channel; naming no channel ("how do I
  reach you?") keeps the complete answer.
- [x] A bare link request ("give me that link", "where can I read more?")
  resolves from the latest project topic even when the prompt named the project
  only by topic words, and a direct project question answers with the project
  summary.
- [x] Typo repair (`src/shared/prompt/typo.ts`) corrects only an unknown lowercase token
  of four letters or more that is exactly one edit (a missing, extra, wrong, or swapped
  letter) from exactly one word the matcher already knows, and only when the first
  letter matches: a real word one edit from another ("where"/"here", "much"/"such") is
  not a typo. A known word is never rewritten, and the site's own prose counts as
  known, so a same-first-letter pair ("from"/"form") is not rewritten either. At
  exactly four letters a wrong letter is not trusted, only a missing, extra, or
  swapped one ("life"/"live", "love"/"live" stay; "waht" is read as "what"), and an
  ambiguous token with two equally close known words is left alone. A common English
  word is never rewritten into a site word, however close: the 50k most common English
  words (MIT-licensed FrequencyWords data, `script/data/english-words.txt`), plus a
  small technical supplement for what that list misses
  (`script/data/technical-words.txt`), are reduced to the words one edit from the
  vocabulary and generated into a shipped guard by
  `script/generate-typo-guard.mjs`, so “status” stays “status”, “county” stays
  “county”, and “modal” stays “modal”.
- [x] Hedging follows match confidence: a score under 3 is still answered directly when
  it leads the runner-up; a tie or a single prefix hit keeps the hedge.
- [x] The name is the reader's other voice for Pau: "who is Pau", "tell me about
  Pau", or just "Pau Kim" reaches the identity answer, while a named question
  another intent owns keeps its own answer ("how do I contact Pau" is contact,
  "is Pau available for hire" is availability), and a where-question that names
  Pau stays the residence, not identity.
- [x] "clear" ("start over", "new conversation", "clear the conversation") is a tool:
  the bar empties the transcript and the stored session. "clear cookies" is not the
  command and stays a privacy question.
- [x] A theme word with on or off, or a bare color word, gets the theme guidance (the
  current mode and the two ways to change it) instead of a fallback; a compound that
  merely contains the word ("speed of light") is unaffected.
- [x] Repeating an unknown prompt answers "Still nothing …" instead of the same
  paragraph again.

## Procedural reply
- [x] A confident reply is assembled in layers (`src/shared/prompt/procedural.ts`)
  from a seeded chooser: the matched fact, a frame that continues the transcript
  (after a fallback, or on the same subject), and at most one supporting sentence
  from the same intent's facts. The seed is the prompt, the fact, and the earlier
  prompts, so the same conversation assembles the same reply and a different one
  reshapes the wording.
- [x] Assembly is a placement check, not free generation: every word of the
  assembled reply must exist in its palette (the intent's facts, the surface
  templates, the prompt, real topic titles, the email). A line that fails the
  check is rejected, the plain fact is returned, and the rejection stays in the
  Trace.
- [x] Support is only added to a one-sentence fact, and only when the sentence adds
  at least three words the fact did not have: a reply grows by one sentence, never
  into a lecture. A thin match is never decorated; it keeps the fact and the hedge.

## Personal record
- [x] Structured facts live in `content/record.json` (the `record` collection, loaded
  with `file()`). Only the display name and residence are published; birth date,
  birthplace, family, marriage, children, and the income ledger are optional and stay
  unpublished when absent. The page is not edited to update them.
- [x] Age is derived from the birth date (`ageOn`) only when one is published; the
  public record omits both.
- [x] The income ledger holds salary entries (workplace, amount, cadence
  hour/day/week/month/year, paid hours per week for hourly pay) and project entries
  (a one-off total). `summarizeIncome` annualizes salaries and splits them into yearly
  and monthly figures per currency, and sums project income separately without
  annualizing it. Currencies are grouped, never converted. An empty ledger renders no
  income group.
- [x] `npm run income -- add|list|remove|clear` is the write path (the Income CLI), so
  the ledger is updated by command, not by hand-editing JSON. The CLI refuses what the
  content schema would refuse — a currency that is not a three-letter code, or hourly
  `hoursPerWeek` over 168 — and writes nothing when it refuses. When `--hours` is omitted
  for an hourly salary, the entry stores no override and uses the schema's 40 h/week
  default; supplied hours must be positive and at most 168.
- [x] A row with no fact renders "Not listed yet" inside a shown group; a group with
  no facts is not rendered. Nothing is inferred or invented.
- [x] A location question ("where do you live", "where are you based", "where are you
  from", or one naming the country) is answered with the published residence,
  generated from `content/record.json` into the Prompt bar's knowledge like the rest
  of it: the place's own words route there too. The same intent keeps the privacy
  page's incidental "the theme value lives in the browser" from answering it. A record
  without a residence produces no such intent.
- [x] The identity rows sit directly under the record heading; extra groups (Family,
  Work & income) get a heading and render only when they have facts. Salary and project
  income are separate rows, not one mixed list.
- [x] No client-side script: the age, when published, is as of the build, and the next
  deploy refreshes it.

## Verification
Counts (tests, files, pages) are computed at gate time by
`script/gate/spec-check.ts`; none is stored here, so this section cannot go stale:
- [x] `npm run check` passes with no errors or warnings. It is the merged-tree
  gate the coordinator runs before landing, so the chain carries every machine
  gate below in one command: `astro check`, boundaries, `knowledge:check`,
  typo-guard freshness, `npm test`, `check:spec`, then `npm run build` (whose
  postbuild is the sitemap guard). The read-only `--check` gates run before the
  build, so the build's prebuild regenerators cannot mask generated-file drift
  by rewriting it first. `tests/gate-check.test.ts` pins the chain.
- [x] `npm run build` succeeds, including `/about/` and `/faq/`.
- [x] `npm run build` ends in the sitemap guard (`postbuild`, `script/check-sitemap.mjs`):
  `check-sitemap: ok` — pages, sitemap, robots.txt, llms.txt and internal links agree.
  The guard also fails on a broken `href`/`src` in a built page, and on llms.txt
  disagreeing with the build in either direction, under a project-site base too.
- [x] `npm test` passes (the page script cases alongside
  the calculator steps, the Personal record age, salary, hourly, project, and
  Income CLI cases, conversation memory, generated knowledge, reply
  composition, links, and the Responder intents).
- [x] Built output spot-checked: `/about/` ships `data-prompt-script` with the
  record's facts (residence, name, and the age line saying no birth date is
  published), and `/faq/` ships one line per FAQ heading.
- [x] `npm run check:boundaries` exits 0 and enforces the slice rule: it reads the
  import graph of `src/` and fails on a `shared -> feature/app`, `feature -> app`,
  cross-feature-without-index, or `app -> feature internals` edge
  (`tests/boundaries.test.ts` pins the policy, the reader, and the real tree).
  The reader skips regex literals too, so a quote, backtick, or `//` inside a
  regex cannot swallow the imports after it; a `/` after an operand is division.
- [x] `npm run knowledge:check`: `generated-knowledge.ts is up to date`.
- [x] Built output spot-checked: `/about/` renders "Full name: Pau Kim" and
  "Lives in: United States of America" directly under the record heading, with no
  Identity subheading, birth date, age, birthplace, family, or income rows.
- [ ] Manual check at mobile and desktop widths (not run for this revision).
- [ ] Lighthouse run on the deployed site (not run for this revision).

## Open decisions
- About page is written (early-career builder page). A resume PDF link was not added:
  there is no resume history to put in one yet.
- Custom domain later? Not needed for v1.

## Notes
- Keep this file updated as the source of truth for scope and acceptance.
