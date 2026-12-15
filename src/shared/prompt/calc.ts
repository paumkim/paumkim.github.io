/**
 * Arithmetic in the Prompt bar: a real calculator, parsed and evaluated here.
 *
 * "What is one plus one?" and "1+1" both read as arithmetic and get the
 * exact value back. Nothing is evaluated with eval(): the prompt is read into
 * tokens (numbers, + - * / % ^, parentheses, sqrt) and a small recursive
 * descent parser walks the usual precedence. Word forms are mapped before
 * that ("one" → 1, "plus" → +, "percent of" → / 100 *), so the same parser
 * handles both spellings.
 *
 * Recognition is deliberately narrow: the whole prompt must be arithmetic
 * (after an optional "what is" / "calculate" frame), so a sentence that merely
 * contains a number is answered as before. Dates (2024-2025, 2/3/2024) and
 * the 24/7 idiom are not math.
 */

export interface CalcResult {
  /** The arithmetic as understood, like "1 + 1" or "sqrt(16)". */
  expression: string;
  /** The numeric value. */
  value: number;
  /** The reply, like "1 + 1 = 2". */
  text: string;
}

interface Token {
  kind: 'number' | 'op' | 'open' | 'close' | 'sqrt';
  raw: string;
  value: number;
}

/** A leading phrase that says "this is a calculation", stripped before reading. */
const FRAME =
  /^(?:what(?: s| is)?(?: the answer to)?|whats|calculate|compute|how much is|evaluate|solve|calc|do the math)\s+/;

/** Word operators, longest phrase first so "percent of" beats "percent". */
const WORD_OPS: [RegExp, string][] = [
  [/\bto the power of\b|\braised to\b|\bpower\b/g, '^'],
  [/\bmultiplied by\b/g, '*'],
  [/\btimes\b/g, '*'],
  [/\bdivided by\b/g, '/'],
  [/\bplus\b/g, '+'],
  [/\bminus\b/g, '-'],
  [/\bmodulo\b|\bmod\b/g, '%'],
  [/\bsquare root of\b|\bsqrt\b/g, ' sqrt '],
  [/\bpercent of\b/g, '/100*'],
  [/\bpercent\b/g, '/100'],
  [/\bsquared\b/g, '^2'],
  [/\bcubed\b/g, '^3'],
];

const UNITS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

/** Scales, and how much a bare unit before them is worth ("hundred" = 100). */
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, million: 1e6 };

/** Replace "one hundred twenty three" with "123", leaving other words alone. */
function wordsToNumbers(text: string): string {
  const tokens = text.split(/\s+/);
  const out: string[] = [];
  let current = 0;
  let total = 0;
  let inRun = false;

  const flush = () => {
    if (!inRun) return;
    out.push(String(total + current));
    current = 0;
    total = 0;
    inRun = false;
  };

  for (const token of tokens) {
    if (token in UNITS) {
      current += UNITS[token];
      inRun = true;
    } else if (token in TENS) {
      current += TENS[token];
      inRun = true;
    } else if (token === 'hundred') {
      current = (current || 1) * 100;
      inRun = true;
    } else if (token === 'thousand' || token === 'million') {
      total += (current || 1) * SCALES[token];
      current = 0;
      inRun = true;
    } else {
      flush();
      out.push(token);
    }
  }
  flush();
  return out.join(' ');
}

/** Map the words an arithmetic prompt can use onto symbols. */
function toSymbols(text: string): string {
  let out = text
    .replace(/(\p{L})-(\p{L})/gu, '$1 $2')
    .replace(/\b(hundred|thousand|million)\s+and\b/g, '$1');
  for (const [pattern, symbol] of WORD_OPS) out = out.replace(pattern, symbol);
  return out;
}

/**
 * The arithmetic inside a prompt, cleaned to symbols, or null when the prompt
 * is not arithmetic. This only decides "is this math"; evaluate() checks that
 * it is well formed.
 */
export function readExpression(prompt: string): string | null {
  let text = prompt
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/\*\*/g, '^')
    .replace(/\s+/g, ' ')
    .trim();

  const framed = FRAME.test(text);
  if (framed) text = text.replace(FRAME, '');
  text = text.replace(/^=\s*/, '').replace(/[\s=?]+$/, '').trim();

  // "20% of 50" is a share, not modulo; a lone "%" stays modulo.
  text = text.replace(/(\d+(?:\.\d+)?)\s*%\s*of\b/g, '$1/100*');
  // Grouping commas inside a number: 1,000 is a thousand.
  text = text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');

  text = wordsToNumbers(toSymbols(text)).replace(/\s+/g, ' ').trim();
  if (!text) return null;

  // Dates and idioms are numbers in a row, not arithmetic.
  if (/^\d{4}\s*-\s*\d{4}$/.test(text)) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(text)) return null;
  if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(text)) return null;
  if (!framed && text === '24/7') return null;

  // Only arithmetic characters remain, once sqrt is set aside.
  if (!/^[0-9.+\-*/%^()\s]*$/.test(text.replace(/\bsqrt\b/g, ''))) return null;

  let tokens: Token[];
  try {
    tokens = tokenize(text);
  } catch {
    return null;
  }
  // A lone number (or a lone sign) is not a calculation.
  const numbers = tokens.filter((token) => token.kind === 'number').length;
  if (numbers < 2 && !tokens.some((token) => token.kind === 'sqrt')) return null;
  return text;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const space = rest.match(/^\s+/);
    if (space) {
      i += space[0].length;
      continue;
    }
    const number = rest.match(/^(?:\d+(?:\.\d+)?|\.\d+)/);
    if (number) {
      tokens.push({ kind: 'number', raw: number[0], value: Number(number[0]) });
      i += number[0].length;
      continue;
    }
    const char = source[i];
    if ('+-*/%^'.includes(char)) {
      tokens.push({ kind: 'op', raw: char, value: 0 });
    } else if (char === '(') {
      tokens.push({ kind: 'open', raw: char, value: 0 });
    } else if (char === ')') {
      tokens.push({ kind: 'close', raw: char, value: 0 });
    } else if (rest.startsWith('sqrt')) {
      tokens.push({ kind: 'sqrt', raw: 'sqrt', value: 0 });
      i += 4;
      continue;
    } else {
      throw new Error(`unexpected “${char}”`);
    }
    i += 1;
  }
  return tokens;
}

/** Evaluate an arithmetic expression: + - first, then * / %, then ^, right to left. */
export function evaluate(source: string): number {
  const tokens = tokenize(source);
  let i = 0;
  const peek = () => tokens[i];

  function expression(): number {
    let value = term();
    while (peek()?.kind === 'op' && (peek().raw === '+' || peek().raw === '-')) {
      const op = tokens[i++].raw;
      const right = term();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }

  function term(): number {
    let value = unary();
    while (peek()?.kind === 'op' && ['*', '/', '%'].includes(peek().raw)) {
      const op = tokens[i++].raw;
      const right = unary();
      value = op === '*' ? value * right : op === '/' ? value / right : value % right;
    }
    return value;
  }

  // Unary sign binds looser than ^, as in math: -2^2 is -4, and 2^-3 works.
  function unary(): number {
    const token = peek();
    if (token?.kind === 'op' && (token.raw === '+' || token.raw === '-')) {
      i += 1;
      const value = unary();
      return token.raw === '-' ? -value : value;
    }
    return power();
  }

  function power(): number {
    const base = primary();
    if (peek()?.kind === 'op' && peek().raw === '^') {
      i += 1;
      return base ** unary();
    }
    return base;
  }

  function primary(): number {
    const token = tokens[i++];
    if (!token) throw new Error('unexpected end');
    if (token.kind === 'number') return token.value;
    if (token.kind === 'sqrt') return Math.sqrt(unary());
    if (token.kind === 'open') {
      const value = expression();
      if (tokens[i++]?.kind !== 'close') throw new Error('missing )');
      return value;
    }
    throw new Error(`unexpected “${token.raw}”`);
  }

  const value = expression();
  if (i !== tokens.length) throw new Error('leftover input');
  return value;
}

/** The expression with readable spacing, like "12 * (3 + 4)". */
function pretty(source: string): string {
  const tokens = tokenize(source);
  let out = '';
  tokens.forEach((token, index) => {
    const previous = tokens[index - 1];
    if (token.kind === 'op') {
      const unary = !previous || previous.kind === 'op' || previous.kind === 'open';
      out += unary ? token.raw : ` ${token.raw} `;
    } else if (token.kind === 'sqrt') {
      out += `${previous ? ' ' : ''}sqrt `;
    } else {
      out += token.raw;
    }
  });
  return out.replace(/\s+/g, ' ').trim();
}

/** A value as a person reads it: exact integers grouped, the rest to 12 digits. */
export function formatValue(value: number): string {
  if (!Number.isFinite(value)) return 'undefined';
  const text =
    Number.isInteger(value) && Math.abs(value) < 1e21
      ? String(value)
      : String(Number(value.toPrecision(12)));
  return group(text);
}

/** Group the whole part of a number: 1000000 → 1,000,000. */
function group(text: string): string {
  const [whole, fraction] = text.split('.');
  const sign = whole.startsWith('-') ? '-' : '';
  const digits = sign ? whole.slice(1) : whole;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}${fraction ? `.${fraction}` : ''}`;
}

/**
 * The answer to an arithmetic prompt, or null when the prompt is not one.
 * Division by zero is still an answer: it is reported, not silently dropped.
 */
export function calcAnswer(prompt: string): CalcResult | null {
  const source = readExpression(prompt);
  if (!source) return null;

  let value: number;
  try {
    value = evaluate(source);
  } catch {
    return null;
  }

  const expression = pretty(source);
  if (Number.isNaN(value)) {
    return { expression, value, text: `${expression} is not a real number.` };
  }
  if (!Number.isFinite(value)) {
    return { expression, value, text: `${expression} is undefined: division by zero.` };
  }
  return { expression, value, text: `${expression} = ${formatValue(value)}` };
}
