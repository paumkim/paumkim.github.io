/**
 * Keeps a Prompt bar conversation alive while the reader moves around:
 * collapsed entries survive clicks and, through sessionStorage, page
 * navigations. Entries are plain data so restoring them needs no DOM.
 *
 * Nothing leaves the browser; storage is best-effort because private modes
 * can throw on access.
 */

export type PromptRole = 'prompt' | 'reply' | 'fallback' | 'mail';

export interface PromptEntry {
  role: PromptRole;
  text: string;
  /** Only for mail entries: the prefilled mailto URL. */
  href?: string;
}

export interface EntryStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SESSION_KEY = 'pau-prompt-session';

/** Oldest entries fall off once a conversation gets this long. */
export const MAX_ENTRIES = 20;

const roles = new Set<PromptRole>(['prompt', 'reply', 'fallback', 'mail']);

function isEntry(value: unknown): value is PromptEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  if (typeof entry.text !== 'string' || !roles.has(entry.role as PromptRole)) {
    return false;
  }
  if (entry.role === 'mail') {
    return typeof entry.href === 'string' && entry.href.startsWith('mailto:');
  }
  return true;
}

export function trimEntries(
  entries: PromptEntry[],
  limit: number = MAX_ENTRIES,
): PromptEntry[] {
  return entries.slice(-Math.max(1, limit));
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
