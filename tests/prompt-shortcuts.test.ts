import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isFocusShortcut,
  parseShortcut,
  shortcutHref,
  shortcutText,
  unknownShortcutText,
} from '../src/shared/prompt/shortcuts.ts';

// A prompt shortcut is a single `/...` token that acts immediately.
// Anything with more words is a normal prompt for the conversation.

test('each known shortcut parses exactly', () => {
  assert.deepEqual(parseShortcut('/help'), { name: 'help' });
  assert.deepEqual(parseShortcut('/contact'), { name: 'contact' });
  assert.deepEqual(parseShortcut('/copy-email'), { name: 'copy-email' });
  assert.deepEqual(parseShortcut('/loop'), { name: 'loop' });
  assert.deepEqual(parseShortcut('/stack'), { name: 'stack' });
  assert.deepEqual(parseShortcut('/clear'), { name: 'clear' });
  assert.deepEqual(parseShortcut('/export'), { name: 'export' });
});

test('parsing tolerates case and surrounding space', () => {
  assert.deepEqual(parseShortcut('  /HELP '), { name: 'help' });
  assert.deepEqual(parseShortcut('/Copy-Email'), { name: 'copy-email' });
});

test('an unknown slash token is an unknown shortcut', () => {
  assert.deepEqual(parseShortcut('/foo'), { name: 'unknown', raw: '/foo' });
});

test('non-slash and multi-word prompts are not shortcuts', () => {
  assert.equal(parseShortcut('hello'), null);
  assert.equal(parseShortcut(''), null);
  assert.equal(parseShortcut('/help me'), null);
});

test('shortcut texts name the email and the help list', () => {
  const email = 'paukim.portfolio@gmail.com';
  assert.match(shortcutText('help', email), /\/loop/);
  assert.match(shortcutText('help', email), /\/export/);
  assert.match(shortcutText('contact', email), new RegExp(email));
  assert.equal(shortcutText('copy-email', email), email);
  assert.match(shortcutText('export', email), /transcript/i);
  assert.match(unknownShortcutText('/foo'), /\/help/);
  assert.equal(shortcutHref('loop'), '/work/goal-loop/');
  assert.equal(shortcutHref('stack'), '/work/this-site/');
  assert.equal(shortcutHref('help'), undefined);
  assert.equal(shortcutHref('export'), undefined);
});

test('the focus shortcut is ⌘K/Ctrl+K anywhere, or a bare / outside a field', () => {
  const key = (overrides: Partial<Parameters<typeof isFocusShortcut>[0]>) => ({
    key: 'k',
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    ...overrides,
  });
  assert.equal(isFocusShortcut(key({ metaKey: true }), true), true);
  assert.equal(isFocusShortcut(key({ ctrlKey: true }), false), true);
  assert.equal(isFocusShortcut(key({ key: '/', metaKey: false }), false), true);
  assert.equal(isFocusShortcut(key({ key: '/', metaKey: false }), true), false);
  assert.equal(isFocusShortcut(key({ key: '/', metaKey: true }), false), false);
  assert.equal(isFocusShortcut(key({ metaKey: true, altKey: true }), false), false);
  assert.equal(isFocusShortcut(key({ key: 'x' }), false), false);
});
