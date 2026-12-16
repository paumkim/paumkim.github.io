/**
 * The import graph of src/, read from the source text.
 *
 * The boundary rule (ADR 0001) is about which layer may import which, so the
 * graph only needs the edges: a file, the module it imports, and the resolved
 * target file when that module is one of ours. Bare specifiers ("astro",
 * "astro:content") are kept as leaves so a report can name them, but they have
 * no source file and so no layer.
 *
 * Reading is a small scan, not a regex over raw text: comments, string
 * literals, and regex literals are skipped, so an "import" written inside a
 * string, a comment, or a regex is not an edge — and a quote, backtick, or
 * "//" inside a regex does not swallow the imports after it. Edges come out
 * in document order. Resolution is Node-style
 * for relative specifiers: an explicit extension wins, otherwise the usual
 * candidates are tried in order, directory imports fall back to index files,
 * and a ".js" specifier may mean a ".ts" file (TypeScript's rewrite). Nothing
 * here runs the code; it reads the text.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.astro'];

/**
 * Words, strings, regex literals, and single punctuation characters, with
 * comments dropped.
 *
 * Template literals need a stack, not a loop: `${...}` inside a template is
 * code that can itself hold strings, braces, and nested templates, and the
 * template resumes at the brace that closes its interpolation. Each frame is
 * 'code' (with its own brace depth) or 'template'; a code frame pushed by an
 * interpolation pops back to its template when its depth returns to zero.
 */
// Words after which an expression (and so a regex literal) may follow. After
// any other word, string, or closing bracket a "/" is division instead.
const REGEX_PREFIX_WORDS = new Set([
  'return', 'typeof', 'case', 'delete', 'void', 'in', 'of', 'instanceof',
  'new', 'do', 'else', 'yield', 'await', 'throw',
]);

function regexAllowedAfter(tokens) {
  const prev = tokens[tokens.length - 1];
  if (!prev) return true;
  if (prev.type === 'string' || prev.type === 'regex') return false;
  if (prev.type === 'word') return REGEX_PREFIX_WORDS.has(prev.value);
  if (prev.value === ')' || prev.value === ']' || prev.value === '}') return false;
  if (/[0-9]/.test(prev.value)) return false;
  // Postfix ++/--: the two punct tokens are the operator, so "/" divides.
  const before = tokens[tokens.length - 2];
  if ((prev.value === '+' || prev.value === '-') && before?.value === prev.value) return false;
  return true;
}

function tokenize(source) {
  const tokens = [];
  const stack = [{ mode: 'code', depth: 0 }];
  let i = 0;
  const top = () => stack[stack.length - 1];

  while (i < source.length) {
    const char = source[i];
    const state = top();

    if (state.mode === 'template') {
      if (char === '\\') {
        i += 2;
        continue;
      }
      if (char === '`') {
        stack.pop();
        tokens.push({ type: 'string', value: '' });
        i++;
        continue;
      }
      if (char === '$' && source[i + 1] === '{') {
        stack.push({ mode: 'code', depth: 0, interpolation: true });
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      i = end === -1 ? source.length : end + 3;
      continue;
    }
    if (char === '/' && regexAllowedAfter(tokens)) {
      // A regex literal: scan to the closing "/" honouring escapes and
      // character classes, then consume the flags. An unterminated scan
      // (newline first) falls through and the "/" stays punctuation.
      let j = i + 1;
      let inClass = false;
      let closed = false;
      while (j < source.length && source[j] !== '\n') {
        const c = source[j];
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) {
          closed = true;
          break;
        }
        j++;
      }
      if (closed) {
        j++;
        while (j < source.length && /[A-Za-z]/.test(source[j])) j++;
        tokens.push({ type: 'regex', value: '' });
        i = j;
        continue;
      }
    }
    if (char === '"' || char === "'") {
      let j = i + 1;
      let value = '';
      while (j < source.length && source[j] !== char) {
        if (source[j] === '\\') {
          value += source[j + 1] ?? '';
          j += 2;
          continue;
        }
        value += source[j];
        j++;
      }
      tokens.push({ type: 'string', value });
      i = j + 1;
      continue;
    }
    if (char === '`') {
      stack.push({ mode: 'template' });
      i++;
      continue;
    }
    if (char === '{') {
      state.depth += 1;
      tokens.push({ type: 'punct', value: char });
      i++;
      continue;
    }
    if (char === '}') {
      if (state.depth === 0 && state.interpolation) {
        stack.pop(); // back into the template literal
        i++;
        continue;
      }
      state.depth -= 1;
      tokens.push({ type: 'punct', value: char });
      i++;
      continue;
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(source.slice(i));
    if (word) {
      tokens.push({ type: 'word', value: word[0] });
      i += word[0].length;
      continue;
    }
    if (!/\s/.test(char)) tokens.push({ type: 'punct', value: char });
    i++;
  }
  return tokens;
}

/**
 * Every module specifier a file imports, in order: static imports and re-exports
 * (`import x from 'y'`, `import 'y'`, `export { z } from 'y'`) and dynamic
 * `import('y')`. Specifiers are the string after `from` or the dynamic argument.
 */
export function importSpecifiers(source) {
  const tokens = tokenize(source);
  const specifiers = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type !== 'word' || (token.value !== 'import' && token.value !== 'export')) continue;
    const next = tokens[i + 1];

    if (token.value === 'import' && next?.type === 'punct' && next.value === '(') {
      const argument = tokens[i + 2];
      if (argument?.type === 'string') specifiers.push(argument.value);
      continue;
    }
    if (token.value === 'import' && next?.type === 'string') {
      specifiers.push(next.value);
      continue;
    }

    // The from-clause, bounded to this statement.
    for (let j = i + 1; j < tokens.length; j++) {
      const inner = tokens[j];
      if (inner.type === 'punct' && (inner.value === ';' || inner.value === ')')) break;
      if (inner.type === 'word' && j > i + 1 && (inner.value === 'import' || inner.value === 'export')) break;
      if (inner.type === 'word' && inner.value === 'from' && tokens[j + 1]?.type === 'string') {
        specifiers.push(tokens[j + 1].value);
        break;
      }
    }
  }
  return specifiers;
}

/** The file a relative specifier resolves to, or null when nothing matches. */
export function resolveSpecifier(fromFile, specifier) {
  if (!specifier.startsWith('.')) return null;
  const base = join(dirname(fromFile), specifier);
  const candidates = [base];
  if (!SOURCE_EXTENSIONS.some((ext) => base.endsWith(ext))) {
    for (const ext of SOURCE_EXTENSIONS) candidates.push(base + ext);
  }
  // A ".js" specifier in TypeScript source means the sibling ".ts" file.
  const rewritten = base.replace(/\.(m|c)?js$/, (_all, kind) => `.${kind ?? ''}ts`);
  if (rewritten !== base) candidates.push(rewritten);
  for (const ext of SOURCE_EXTENSIONS) candidates.push(join(base, `index${ext}`));
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** Every source file under a root, recursively, sorted. */
export function sourceFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (SOURCE_EXTENSIONS.some((ext) => name.endsWith(ext))) files.push(path);
    }
  };
  walk(root);
  return files.sort();
}

/**
 * The graph as edges: { from, specifier, to } where `to` is the resolved file
 * or null for a bare, external, or unresolvable specifier. Paths are relative
 * to root, "/"-separated, so a report reads the same on every machine.
 */
export function importGraph(root) {
  const edges = [];
  for (const file of sourceFiles(root)) {
    const source = readFileSync(file, 'utf8');
    for (const specifier of importSpecifiers(source)) {
      const target = resolveSpecifier(file, specifier);
      edges.push({
        from: relative(root, file).split(sep).join('/'),
        specifier,
        to: target ? relative(root, target).split(sep).join('/') : null,
      });
    }
  }
  return edges;
}
