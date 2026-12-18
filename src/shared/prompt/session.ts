/**
 * Keeps a Prompt bar conversation alive while the reader moves around:
 * collapsed entries survive clicks and, through sessionStorage, page
 * navigations. Entries are plain data so restoring them needs no DOM.
 *
 * Every entry also carries the turn it belongs to, so the conversation can be
 * replayed as back-to-back exchanges: a prompt and its reply are one turn, and
 * the responder reads the earlier turns to recall what was already asked.
 *
 * Nothing leaves the browser; storage is best-effort because private modes
 * can throw on access.
 */

export type PromptRole = 'prompt' | 'reply' | 'fallback' | 'link' | 'mail' | 'trace';

export interface PromptEntry {
  role: PromptRole;
  text: string;
  /** For mail and link entries: the URL the entry points at. */
  href?: string;
  /** Only for trace entries: the decision steps, one line each. */
  steps?: string[];
  /** The exchange this entry belongs to; a prompt and its answer share one. */
  turn?: number;
  /**
   * The loop action this reply took ("script", "here", "link", "answer", …).
   * Stored with the answer so the policy can learn from what actually
   * happened instead of guessing the action from the reply's wording.
   */
  action?: string;
}

export interface EntryStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SESSION_KEY = 'pau-prompt-session';

/**
 * Oldest entries fall off once a conversation gets this long. The transcript
 * is the assistant's only memory, so the window is sized in turns, not
 * replies: a turn is a prompt, its trace, and its answer (three or four
 * entries), and a 40-entry window held barely ten turns. The bounded window
 * keeps the policy's experience from freezing after the first screenful.
 */
export const MAX_ENTRIES = 240;
/**
 * The longest text one entry keeps. A pasted document is not an answer the
 * bar can use, and replaying it on every prompt (normalize, topic, intent
 * match) is what makes a long conversation slow. Clipping at the boundary
 * bounds the work per turn and keeps the stored session under the
 * sessionStorage quota.
 */
export const MAX_ENTRY_TEXT = 4000;
/** Clip one entry's text to the replayable window, ending on a word. */
export function clipText(text: string, limit: number = MAX_ENTRY_TEXT): string {
  if (text.length <= limit) return text;
  if (limit <= 0) return '';
  const prefix = text.slice(0, limit - 1);
  const endsMidWord = /\S$/.test(prefix) && /\S/.test(text[prefix.length] ?? '');
  const clipped = endsMidWord ? prefix.replace(/\s+\S*$/, '') : prefix.replace(/\s+$/, '');
  return `${clipped}…`;
}

const roles = new Set<PromptRole>(['prompt', 'reply', 'fallback', 'link', 'mail', 'trace']);

function isEntry(value: unknown): value is PromptEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  if (typeof entry.text !== 'string' || !roles.has(entry.role as PromptRole)) {
    return false;
  }
  if (entry.turn !== undefined && (typeof entry.turn !== 'number' || !Number.isInteger(entry.turn))) {
    return false;
  }
  if (entry.action !== undefined && typeof entry.action !== 'string') {
    return false;
  }
  if (entry.role === 'mail') {
    return typeof entry.href === 'string' && entry.href.startsWith('mailto:');
  }
  if (entry.role === 'link') {
    return typeof entry.href === 'string' && entry.href.length > 0;
  }
  if (entry.role === 'trace') {
    return (
      Array.isArray(entry.steps) &&
      entry.steps.length > 0 &&
      entry.steps.every((step) => typeof step === 'string')
    );
  }
  return true;
}

export function trimEntries(
  entries: PromptEntry[],
  limit: number = MAX_ENTRIES,
): PromptEntry[] {
  // Clip first, so a single huge paste is bounded even before the window
  // fills; then keep the newest window, whole turns only.
  const clipped = entries.map((entry) =>
    entry.text.length > MAX_ENTRY_TEXT ? { ...entry, text: clipText(entry.text) } : entry,
  );
  if (clipped.length <= limit) return clipped;
  const cut = clipped.slice(-Math.max(1, limit));
  // Never start mid-turn: a reply without its prompt would replay as a turn
  // the reader never asked. Drop leading side notes until a prompt begins the
  // kept window.
  let start = 0;
  while (start < cut.length && cut[start].role !== 'prompt') start += 1;
  return start < cut.length ? cut.slice(start) : cut;
}

export function parseEntries(raw: string | null): PromptEntry[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return trimEntries(data.filter(isEntry));
  } catch {
    return [];
  }
}

function browserStore(): EntryStore | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function loadEntries(store: EntryStore | null = browserStore()): PromptEntry[] {
  if (!store) return [];
  try {
    return parseEntries(store.getItem(SESSION_KEY));
  } catch {
    return [];
  }
}

export function saveEntries(
  entries: PromptEntry[],
  store: EntryStore | null = browserStore(),
): void {
  if (!store) return;
  try {
    store.setItem(SESSION_KEY, JSON.stringify(trimEntries(entries)));
  } catch {
    // Storage can be full or blocked; the conversation still lives on the page.
  }
}

/** One exchange: what the reader asked, and what came back. */
export interface Turn {
  index: number;
  prompt: string;
  reply: string;
  /** True when the reply was a fallback rather than an answer from the site. */
  fallback: boolean;
  /** The loop action the reply took, when the transcript recorded it. */
  action?: string;
}

/** Group a transcript into turns, oldest first. Prompts without a reply yet are kept with an empty reply. */
export function toTurns(entries: PromptEntry[]): Turn[] {
  const turns = new Map<number, Turn>();
  let pending: Turn | null = null;

  for (const entry of entries) {
    if (entry.role === 'prompt') {
      pending = {
        index: entry.turn ?? (turns.size > 0 ? Math.max(...turns.keys()) + 1 : 0),
        prompt: clipText(entry.text),
        reply: '',
        fallback: false,
      };
      turns.set(pending.index, pending);
      continue;
    }
    // The trace, the mail link, and an attached page link are side notes, not
    // the reply.
    if (
      !pending ||
      entry.role === 'mail' ||
      entry.role === 'trace' ||
      entry.role === 'link'
    ) {
      continue;
    }
    pending.reply = clipText(entry.text);
    pending.fallback = entry.role === 'fallback';
    if (entry.action) pending.action = entry.action;
    pending = null;
  }

  return [...turns.values()].sort((a, b) => a.index - b.index);
}

/** The next turn number for an existing transcript. */
export function nextTurn(entries: PromptEntry[]): number {
  let last = -1;
  for (const entry of entries) {
    if (typeof entry.turn === 'number' && entry.turn > last) last = entry.turn;
  }
  for (const turn of toTurns(entries)) {
    if (turn.index > last) last = turn.index;
  }
  return last + 1;
}

export interface TranscriptExportMeta {
  exportedAt: string;
  /** The page URL the transcript was exported from. */
  url?: string;
}

export interface TranscriptExport {
  exportedAt: string;
  url?: string;
  entryCount: number;
  entries: PromptEntry[];
}

/** Format the full session transcript as JSON for download/review. */
export function formatTranscriptExport(
  entries: PromptEntry[],
  meta: TranscriptExportMeta,
): string {
  const payload: TranscriptExport = {
    exportedAt: meta.exportedAt,
    ...(meta.url ? { url: meta.url } : {}),
    entryCount: entries.length,
    entries,
  };
  return JSON.stringify(payload, null, 2);
}
