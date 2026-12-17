/**
 * Prompt shortcuts: a `/...` prompt that acts immediately instead of being
 * answered from the conversation. Pure and node-testable — no browser APIs;
 * the Prompt bar does the clipboard, links, and transcript work.
 */

export type PromptShortcutName =
  | 'help'
  | 'contact'
  | 'copy-email'
  | 'loop'
  | 'stack'
  | 'clear'
  | 'export';

export type PromptShortcut =
  | { name: PromptShortcutName }
  | { name: 'unknown'; raw: string };

const SHORTCUT_NAMES: readonly PromptShortcutName[] = [
  'help',
  'contact',
  'copy-email',
  'loop',
  'stack',
  'clear',
  'export',
];

/**
 * Parse a prompt as a shortcut. Only a single `/token` counts: `/help me`
 * is a normal prompt and returns null, `/foo` is an unknown shortcut.
 */
export function parseShortcut(input: string): PromptShortcut | null {
  const token = input.trim().toLowerCase();
  if (!/^\/\S+$/.test(token)) return null;
  const name = token.slice(1);
  if ((SHORTCUT_NAMES as readonly string[]).includes(name)) {
    return { name: name as PromptShortcutName };
  }
  return { name: 'unknown', raw: token };
}

/** The reply text for a known shortcut. */
export function shortcutText(name: PromptShortcutName, email: string): string {
  switch (name) {
    case 'help':
      return SHORTCUT_HELP;
    case 'contact':
      return `Email Pau at ${email} — he replies personally. A pilot or eval brief helps: use Copy Pilot Brief on the home page.`;
    case 'copy-email':
      return email;
    case 'loop':
      return 'A lucid loop is when an agent knows it is stuck, can describe the fix, and repeats the failed action anyway. The guard here: cap attempts, then stop and report instead of retrying forever.';
    case 'stack':
      return "This site: static Astro HTML, TypeScript, zero backend, no API calls. The Prompt bar is a local script compiled from the page content.";
    case 'clear':
      return 'Starting over.';
    case 'export':
      return 'Exported the transcript as a JSON file.';
  }
}

/** Where a shortcut's reply points, when it points anywhere. */
export function shortcutHref(name: PromptShortcutName): string | undefined {
  switch (name) {
    case 'loop':
      return '/work/goal-loop/';
    case 'stack':
      return '/work/this-site/';
    default:
      return undefined;
  }
}

export const SHORTCUT_HELP =
  'Shortcuts: /loop explains loop-breakers, /stack lists this site\'s stack, /contact gives my email, /copy-email copies it, /export downloads the transcript, /clear starts over.';

/** The reply text for an unknown `/...` shortcut. */
export function unknownShortcutText(raw: string): string {
  return `${raw} is not a shortcut I know. Try /help.`;
}

/** The key that focuses the Prompt bar from anywhere on the page. */
export function isFocusShortcut(
  event: { key: string; metaKey: boolean; ctrlKey: boolean; altKey?: boolean },
  inField: boolean,
): boolean {
  if (event.altKey) return false;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') return true;
  if (event.key === '/' && !event.metaKey && !event.ctrlKey && !inField) return true;
  return false;
}
