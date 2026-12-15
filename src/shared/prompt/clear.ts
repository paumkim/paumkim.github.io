/**
 * Clearing the conversation from the Prompt bar: "clear", "start over",
 * "new conversation".
 *
 * Like the theme and the page play, the bar cannot empty its own transcript
 * from a pure function, so this module only decides: clearRequest() reads a
 * prompt, and the bar applies { name: 'clear' } by dropping the entries and
 * the stored session. The prompt must be the whole command: "clear cookies"
 * is a privacy question, not a command.
 */

import { normalize } from './memory.ts';

/** What the bar carries back to the page for a clear request. */
export interface ClearTool {
  name: 'clear';
}

export const CLEAR_REPLY = 'Cleared. Ask me anything about my work.';

const CLEAR =
  /^(?:please |can you |could you )?(?:clear(?: (?:the |this |our )?(?:conversation|chat|transcript|session))?|start (?:over|again|fresh)|new (?:conversation|chat|session)|forget (?:this|the|our) conversation)(?: please)?$/;

/** True when the prompt asks to empty the conversation, not about a word in it. */
export function clearRequest(prompt: string): boolean {
  return CLEAR.test(normalize(prompt));
}
