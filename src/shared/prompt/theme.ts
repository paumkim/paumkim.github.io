/**
 * Theme requests from the Prompt bar: the one place where a prompt changes
 * something instead of only answering.
 *
 * The bar cannot repaint the page from a pure function, so this module only
 * decides: themeRequest() reads a prompt and returns the theme to set (or a
 * flip), and resolveTheme() settles a flip against the theme already on. The
 * Prompt bar script applies the result through the header toggle, which owns
 * the fade, the storage, and the aria state.
 *
 * A false request is worse than a missed one, so a request needs an explicit
 * shape: the words "mode" or "theme", or a phrase that only means the theme
 * ("go dark", "please make it dark", "dark mode"). Questions ("what is dark
 * mode?"), opinions ("I like dark mode"), and negations ("don't make it
 * dark") never act; they get a short guidance answer instead. "light" and
 * "dark" alone are not enough: "make the text light gray" is not a request.
 */

import { normalize } from './memory.ts';

export type Theme = 'dark' | 'light';

/** A theme to set, or "flip whatever is on". */
export type ThemeRequest = Theme | 'toggle';

/** What the bar carries back to the page for a tool request. */
export interface PromptTool {
  name: 'theme';
  /** The theme the page should end in, never a flip. */
  theme: Theme;
}

const MODE = /\b(?:mode|theme)\b/;
const ACTION =
  /\b(?:make|switch|set|change|use|apply|enable|disable|turn|go|toggle|flip|give|put|try|choose|pick)\b/;
const POLITE = /\b(?:please|pls|for me)\b|\b(?:can|could|would|will) you\b/;
const NEGATION = /\b(?:don t|do not|never|stop|not|cannot)\b|^(?:no|nope)\b/;
// A yes/no auxiliary opens a question too ("should I use dark mode?"), except
// when it is the polite request form ("can you …"), which the caller rescues.
const QUESTION =
  /^(?:what|why|how|where|when|which|who|is|are|was|were|does|do|did|has|have|am|can|could|would|will|should|shall|may|might|must)\b/;
const OFF = /\b(?:turn off|switch off|disable|remove)\b/;
const ON_OFF = /\b(?:dark|light) (?:mode|theme) (on|off)\b/;
/** "go dark", "switch it to light": a verb aimed at a color, no mode word needed. */
const AIMED = /\b(?:go|turn|switch|toggle|flip|set|make|use|put)\b[^.]*\b(?:dark|light)\b/;
/** "light gray", "dark background": the color word is describing something else. */
const ADJECTIVE =
  /\b(?:dark|light)\s+(?:gray|grey|blue|red|green|yellow|pink|purple|orange|brown|beige|text|background|border|shadow|colou?r|font|image|photo|line|accent|hair|room|skin)\b/;

function color(text: string): Theme | null {
  if (/\bdark\b/.test(text)) return 'dark';
  if (/\blight\b/.test(text)) return 'light';
  return null;
}

/**
 * The theme a prompt asks for, or null when it asks nothing. "toggle the
 * theme" is a flip, settled later by resolveTheme().
 */
export function themeRequest(prompt: string): ThemeRequest | null {
  const text = normalize(prompt);
  if (!text) return null;

  const wants = color(text);
  const mode = MODE.test(text);
  if (!wants && !mode) return null;
  if (NEGATION.test(text)) return null;

  if (mode) {
    // A question is not a request, unless it is "can/could/would/will you …".
    if (QUESTION.test(text) && !POLITE.test(text)) return null;
    if (/\b(?:toggle|flip)\b/.test(text)) return 'toggle';

    // "dark mode on" / "light theme off": on means that color, off the other.
    const onOff = text.match(ON_OFF);
    if (onOff && wants) {
      if (onOff[1] === 'on') return wants;
      return wants === 'dark' ? 'light' : 'dark';
    }

    if (!wants) return ACTION.test(text) || POLITE.test(text) ? 'toggle' : null;

    // "turn off dark mode" means light.
    if (OFF.test(text)) return wants === 'dark' ? 'light' : 'dark';

    // The phrase alone ("dark mode", "light theme please") is a request too.
    const bare = new RegExp(`^(?:the )?${wants}(?: (?:mode|theme))?(?: please)?$`).test(text);
    if (!ACTION.test(text) && !POLITE.test(text) && !bare) return null;
    return wants;
  }

  // No "mode"/"theme": only an aimed verb or a polite ask counts, and never
  // when the color word describes something else ("make the text light gray").
  if ((QUESTION.test(text) && !POLITE.test(text)) || ADJECTIVE.test(text)) return null;
  if (AIMED.test(text) || (POLITE.test(text) && wants)) {
    if (OFF.test(text) && wants) return wants === 'dark' ? 'light' : 'dark';
    return wants;
  }
  return null;
}

/** Settle a flip against the theme already on; with none known, a flip turns dark on. */
export function resolveTheme(request: ThemeRequest, current?: Theme): Theme {
  if (request !== 'toggle') return request;
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * A short answer for a prompt that is about the theme without asking for one:
 * the current theme when known, and the two ways to change it. Null when the
 * prompt is not about the theme at all.
 */
export function themeGuidance(prompt: string, current?: Theme): string | null {
  const text = normalize(prompt);
  // Anything that mentions the theme's vocabulary without a clear request is
  // guidance: "light off" and "light onn" are not requests, but falling back
  // to "I know nothing" would be a worse answer than naming the real ways.
  const mentions = color(text) !== null;
  const onOff = /\b(?:on|off)\w?\b/.test(text);
  const exact = /^(?:the )?(?:dark|light)(?: (?:mode|theme))?$/.test(text);
  const themeish =
    MODE.test(text) ||
    (mentions && ADJECTIVE.test(text)) ||
    (mentions && (exact || onOff) && !ADJECTIVE.test(text) && !QUESTION.test(text)) ||
    (NEGATION.test(text) && mentions && ACTION.test(text));
  if (!themeish) return null;

  const now = current ? `This page is in ${current} mode right now.` : '';
  const how = `You can switch it with the toggle in the header, or just say “use dark mode” or “use light mode”.`;

  // "don't make it dark": confirm nothing changes.
  if (NEGATION.test(text)) {
    return `Okay, I will leave the theme as it is${current ? ` (${current} mode)` : ''}.`;
  }
  // "what is dark mode?", "how do I change the theme?": the state and the ways.
  return [now, how].filter(Boolean).join(' ');
}
