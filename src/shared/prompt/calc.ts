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
 * The same parse tree can also be reduced one operation at a time, which is
 * how the steps are explained: after each operation the whole expression is
 * printed with the finished parts replaced by their value ("2 * (3 + 4)" →
 * "2 * 7" → "14"). The order of those lines is the real order of operations,
 * not a script written after the fact.
 *
 * Recognition is deliberately narrow: the whole prompt must be arithmetic
 * (after an optional "what is" / "calculate" frame), so a sentence that merely
 * contains a number is answered as before. Dates (2024-2025, 2/3/2024) and
 * the 24/7 idiom are not math.
 */

export interface CalcStep {
  /** The whole expression after this step, like "6 + 4". */
  expression: string;
}

export interface CalcResult {
  /** The arithmetic as understood, like "1 + 1" or "sqrt 16". */
  expression: string;
  /** The numeric value. */
  value: number;
  /** The reply, like "1 + 1 = 2". */
  text: string;
  /** The intermediate lines, in the order the operations ran; empty when there is nothing to show. */
  steps: CalcStep[];
}

type BinaryOp = '+' | '-' | '*' | '/' | '%' | '^';
type UnaryOp = '+' | '-' | 'sqrt';

type Node =
  | { kind: 'number'; raw: string; value: number }
  | { kind: 'unary'; op: UnaryOp; child: Node }
  | { kind: 'binary'; op: BinaryOp; left: Node; right: Node };

interface Token {
  kind: 'number' | 'op' | 'open' | 'close' | 'sqrt';
  raw: string;
  value: number;
}

/**
 * Words that ask for the working, not just the answer: "step by step",
 * "explain", "why?" (after a calculation), "show your work".
 */
const STEPS =
  /\b(?:step by step|show (?:me )?(?:your |the )?steps?|steps?|show (?:me )?(?:your |the )?work|walk me through|break it down|explain|why|how did you (?:get|compute|calculate)(?: that| it| this)?)\b/;

/** True when the prompt asks how the answer was reached. */
export function isStepsRequest(prompt: string): boolean {
  return STEPS.test(prompt.toLowerCase());
}

/** The prompt with the steps request removed, so the arithmetic is still readable. */
export function stripStepsRequest(prompt: string): string {
  const rest = prompt
    .replace(new RegExp(STEPS.source, 'gi'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // "why?" leaves only the "?": that is still a bare request.
  return /^[\s?.!]*$/.test(rest) ? '' : rest;
}

/** A leading phrase that says "this is a calculation", stripped before reading. */
const FRAME =
  /^(?:what(?: s| is)?(?: the (?:answer|value|result)(?: to| of)?)?|whats|calculate|compute|how much is|evaluate|solve|calc|do the math)\s+/;

/** Word operators, longest phrase first so "percent of" beats "percent". */
const WORD_OPS: [RegExp, string][] = [
  [/\bto the power of\b|\braised to\b|\bpower\b/g, '^'],
  [/\bmultiplied by\b/g, '*'],
  [/\btimes\b/g, '*'],
  [/\bdivided by\b/g, '/'],
  [/\bplus\b/g, '+'],
  [/\bminus\b/g, '-'],
  [/\bmodulo\b|\bmod\b/g, '%'],
  [/(?:\bthe )?\bsquare root of\b|(?:\bthe )?\bsqrt(?: of)?\b/g, ' sqrt '],
  [/\bnegative\b/g, '-'],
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

/** Scales above a hundred, and what a bare unit before them is worth ("thousand" = 1000). */
const SCALES: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };

/** Every scale word, for the "and" between them ("one hundred and one"). */
const SCALE_WORDS = ['hundred', ...Object.keys(SCALES)];

/** A written number token: digits, grouped thousands, and a decimal part ("1", "1,000", "1.5"). */
const NUMBER_TOKEN = /^\d+(?:,\d{3})*(?:\.\d+)?$/;

/** Replace "one hundred twenty three" with "123", leaving other words alone. */
function wordsToNumbers(text: string): string {
  const tokens = text.split(/\s+/);
  const out: string[] = [];
  let current = 0;
  let total = 0;
  let inRun = false;
  let hasAmount = false;

  const flush = () => {
    if (!inRun) return;
    out.push(String(total + current));
    current = 0;
    total = 0;
    inRun = false;
    hasAmount = false;
  };

  for (const token of tokens) {
    if (token in UNITS) {
      current += UNITS[token];
      inRun = true;
      hasAmount = true;
    } else if (token in TENS) {
      current += TENS[token];
      inRun = true;
      hasAmount = true;
    } else if (token in SCALES || token === 'hundred') {
      // A number before a scale multiplies it, spelled out ("two hundred")
      // or written as digits ("1.5 billion"); a bare scale is one.
      const scale = token === 'hundred' ? 100 : SCALES[token];
      const last = !inRun ? out[out.length - 1] : undefined;
      const written = last !== undefined && NUMBER_TOKEN.test(last)
        ? Number(out.pop()!.replace(/,/g, ''))
        : null;
      // A bare scale is one, but an explicit word-form zero must stay zero.
      const amount = written ?? (hasAmount ? current : 1);
      if (scale === 100) {
        current = amount * scale;
        hasAmount = true;
      } else {
        total += amount * scale;
        current = 0;
        hasAmount = false;
      }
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
    .replace(new RegExp(`\\b(${SCALE_WORDS.join('|')})\\s+and\\b`, 'g'), '$1');
  for (const [pattern, symbol] of WORD_OPS) out = out.replace(pattern, symbol);
  return out;
}

/**
 * The arithmetic inside a prompt, cleaned to symbols, or null when the prompt
 * is not arithmetic. This only decides "is this math"; parse() checks that it
 * is well formed.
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

  if (FRAME.test(text)) text = text.replace(FRAME, '');
  // Remove terminal punctuation before recognizing a trailing request for the answer.
  text = text.replace(/[\s=?!.]+$/, '').trim();
  // A trailing request for the answer ("2 plus 2 equals", "2 plus 2 is what")
  // is not part of the expression.
  text = text.replace(/\s+is\s+what$/, '').replace(/\s+(?:equal(?:s| to)?|is)$/, '');
  text = text.replace(/^=\s*/, '').replace(/[\s=?!.]+$/, '').trim();

  // "20% of 50" is a share, not modulo; a lone "%" stays modulo.
  text = text.replace(/(\d+(?:\.\d+)?)\s*%\s*of\b/g, '$1/100*');

  // Dates and idioms are numbers in a row, not arithmetic. Checked before
  // grouping commas are stripped, so a written range ("2024-2025") is a date
  // while a grouped expression ("1,000 - 2,000") is arithmetic: a comma is
  // never part of a date, and the calculator's own step lines print grouped.
  if (/^\d{4}\s*-\s*\d{4}$/.test(text)) return null;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(text)) return null;
  if (/^\d{1,2}\s*\/\s*\d{1,2}\s*\/\s*\d{2,4}$/.test(text)) return null;

  // Grouping commas inside a number: 1,000 is a thousand.
  text = text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');

  text = wordsToNumbers(toSymbols(text)).replace(/\s+/g, ' ').trim();
  if (!text) return null;

  // "24/7" is the around-the-clock idiom, not a division: it stays one after
  // the question frame is stripped ("what is 24/7"), so the frame is not the
  // test. A deliberate expression around it ("24/7 + 1") still calculates.
  if (text === '24/7') return null;

  // Only arithmetic characters remain, once sqrt is set aside. "e" is kept
  // for exponent notation ("1e-20"), which is how a very small or very large
  // value is printed: the calculator must be able to read its own lines back.
  if (!/^[0-9.e+\-*/%^()\s]*$/.test(text.replace(/\bsqrt\b/g, ''))) return null;

  let tokens: Token[];
  try {
    tokens = tokenize(text);
  } catch {
    return null;
  }
  // A lone number (or a lone sign) is not a calculation. A printed exponent
  // value is the exception: it is complete arithmetic and must read back.
  const numbers = tokens.filter((token) => token.kind === 'number').length;
  const printedExponent = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)e[+-]\d+$/i.test(text);
  if (numbers < 2 && !tokens.some((token) => token.kind === 'sqrt') && !printedExponent) return null;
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
    // A number, optionally in exponent notation ("1e-20", "1.5E+21"): the
    // step lines print values that way, so they must parse back the same.
    const number = rest.match(/^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/i);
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

/**
 * Read tokens into a tree with math precedence: + - first, then * / %, then ^
 * (right to left), with a unary sign binding looser than ^ (-2^2 is -4).
 */
function parse(source: string): Node {
  const tokens = tokenize(source);
  let i = 0;
  const peek = () => tokens[i];

  function expression(): Node {
    let node = term();
    while (peek()?.kind === 'op' && (peek().raw === '+' || peek().raw === '-')) {
      const op = tokens[i++].raw as '+' | '-';
      node = { kind: 'binary', op, left: node, right: term() };
    }
    return node;
  }

  function term(): Node {
    let node = unary();
    while (peek()?.kind === 'op' && ['*', '/', '%'].includes(peek().raw)) {
      const op = tokens[i++].raw as '*' | '/' | '%';
      node = { kind: 'binary', op, left: node, right: unary() };
    }
    return node;
  }

  function unary(): Node {
    const token = peek();
    if (token?.kind === 'op' && (token.raw === '+' || token.raw === '-')) {
      i += 1;
      return { kind: 'unary', op: token.raw, child: unary() };
    }
    return power();
  }

  function power(): Node {
    const base = primary();
    if (peek()?.kind === 'op' && peek().raw === '^') {
      i += 1;
      return { kind: 'binary', op: '^', left: base, right: unary() };
    }
    return base;
  }

  function primary(): Node {
    const token = tokens[i++];
    if (!token) throw new Error('unexpected end');
    if (token.kind === 'number') return { kind: 'number', raw: token.raw, value: token.value };
    if (token.kind === 'sqrt') return { kind: 'unary', op: 'sqrt', child: unary() };
    if (token.kind === 'open') {
      const node = expression();
      if (tokens[i++]?.kind !== 'close') throw new Error('missing )');
      return node;
    }
    throw new Error(`unexpected “${token.raw}”`);
  }

  const node = expression();
  if (i !== tokens.length) throw new Error('leftover input');
  return node;
}

function apply(op: BinaryOp, left: number, right: number): number {
  switch (op) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return left / right;
    case '%':
      return left % right;
    case '^':
      return left ** right;
  }
}

function evalNode(node: Node): number {
  if (node.kind === 'number') return node.value;
  if (node.kind === 'unary') {
    const value = evalNode(node.child);
    return node.op === 'sqrt' ? Math.sqrt(value) : node.op === '-' ? -value : value;
  }
  return apply(node.op, evalNode(node.left), evalNode(node.right));
}

/** Evaluate an arithmetic expression, exactly as written. */
export function evaluate(source: string): number {
  return evalNode(parse(source));
}

const PRECEDENCE: Record<BinaryOp, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 4 };

/**
 * The expression as text: original numbers, minimal parentheses, and any
 * subtree in `values` printed as its result instead.
 */
function render(
  node: Node,
  values: Map<Node, number>,
  parentPrecedence = 0,
  side: 'left' | 'right' = 'left',
): string {
  const collapsed = values.get(node);
  if (collapsed !== undefined) {
    const text = formatStepValue(collapsed);
    return collapsed < 0 && parentPrecedence > 0 ? `(${text})` : text;
  }
  if (node.kind === 'number') return node.raw;
  if (node.kind === 'unary') {
    const child = render(node.child, values, 3);
    const text = node.op === 'sqrt' ? `sqrt ${child}` : `${node.op}${child}`;
    return parentPrecedence > 3 ? `(${text})` : text;
  }
  const precedence = PRECEDENCE[node.op];
  const left = render(node.left, values, precedence, 'left');
  const right = render(node.right, values, precedence, 'right');
  const text = `${left} ${node.op} ${right}`;
  const needParens =
    precedence < parentPrecedence ||
    (precedence === parentPrecedence && side === 'right' && node.op !== '^') ||
    (precedence === parentPrecedence && side === 'left' && node.op === '^');
  return needParens ? `(${text})` : text;
}

/**
 * Evaluate while recording the expression after each operation. A non-finite
 * result is flagged with its real cause: dividing by zero is not the same as
 * a number outgrowing what a double can hold (2 ^ 2000).
 */
function reduce(tree: Node): {
  value: number;
  steps: CalcStep[];
  zeroDivision: boolean;
  overflow: boolean;
} {
  const values = new Map<Node, number>();
  const steps: CalcStep[] = [];
  let zeroDivision = false;
  let overflow = false;
  // A step is only worth a line while every value in it is a real number: once
  // an intermediate is infinite or NaN, rendering it would print "undefined".
  let checkable = true;

  function recordStep(): void {
    if (checkable) steps.push({ expression: render(tree, values) });
  }

  function run(node: Node): number {
    if (node.kind === 'number') {
      // An exponent literal can overflow before any operation sees it.
      if (!Number.isFinite(node.value)) overflow = true;
      return node.value;
    }
    if (node.kind === 'unary') {
      const value = run(node.child);
      const result = node.op === 'sqrt' ? Math.sqrt(value) : node.op === '-' ? -value : value;
      values.set(node, result);
      if (!Number.isFinite(result)) checkable = false;
      // A sign flip is not worth a line; a root is.
      if (node.op === 'sqrt') recordStep();
      return result;
    }
    const left = run(node.left);
    const right = run(node.right);
    if ((node.op === '/' || node.op === '%') && right === 0) zeroDivision = true;
    if (node.op === '^' && left === 0 && right < 0) zeroDivision = true;
    const value = apply(node.op, left, right);
    // A value past what a double holds is overflow, not a bad number: a later
    // NaN (Infinity - Infinity, 0 * Infinity) inherits that cause.
    if (
      !Number.isFinite(value) &&
      !Number.isNaN(value) &&
      Number.isFinite(left) &&
      Number.isFinite(right)
    ) {
      overflow = true;
    }
    values.set(node, value);
    if (!Number.isFinite(value)) checkable = false;
    recordStep();
    return value;
  }

  const value = run(tree);
  return { value, steps, zeroDivision, overflow };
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

/**
 * A value inside a step line: twelve digits when they read back as the same
 * number, the shortest exact form otherwise. A rounded operand can change the
 * next operation completely ("3 % (3 % 0.1)": the inner 0.0999… prints as
 * 0.1, and 3 % 0.1 is not 3 % 0.0999…), and a step is pasted back to be checked.
 */
function formatStepValue(value: number): string {
  const short = String(Number(value.toPrecision(12)));
  return group(Number(short) === value ? short : String(value));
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
 * Division by zero and overflow are still answers: they are reported with
 * their real cause, not silently dropped.
 */
export function calcAnswer(prompt: string): CalcResult | null {
  const source = readExpression(prompt);
  if (!source) return null;

  let value: number;
  let steps: CalcStep[];
  let expression: string;
  let zeroDivision: boolean;
  let overflow: boolean;
  try {
    const tree = parse(source);
    expression = render(tree, new Map());
    ({ value, steps, zeroDivision, overflow } = reduce(tree));
  } catch {
    return null;
  }

  if (Number.isNaN(value)) {
    // A NaN from a zero divisor (0 / 0, 1 % 0) is still a zero divisor, and a
    // NaN that came from an infinite intermediate (2 ^ 1024 - 2 ^ 1024) is
    // still overflow: say which, instead of blaming the number.
    const cause = zeroDivision
      ? 'undefined: division by zero'
      : overflow
        ? 'too large to represent as a number'
        : 'not a real number';
    return { expression, value, text: `${expression} is ${cause}.`, steps: [] };
  }
  if (!Number.isFinite(value)) {
    const cause = zeroDivision
      ? 'undefined: division by zero'
      : 'too large to represent as a number';
    return { expression, value, text: `${expression} is ${cause}.`, steps: [] };
  }

  // The last operation always lands on the answer, and repeated renders say
  // nothing new: keep only the real intermediate lines.
  const final = formatValue(value);
  const exactFinal = formatStepValue(value);
  const kept: CalcStep[] = [];
  for (const step of steps) {
    // The last reduction is the answer itself, however it is spelled.
    if (step.expression === final || step.expression === exactFinal) continue;
    if (kept.at(-1)?.expression === step.expression) continue;
    kept.push(step);
  }

  const result: CalcResult = {
    expression,
    value,
    text: `${expression} = ${final}`,
    steps: kept,
  };
  // A multi-operation answer shows its working by default: the lines are the
  // real reductions, and they make the result checkable by eye.
  return kept.length > 0 ? { ...result, text: explainText(result) } : result;
}

/** The calculation written out line by line, ending on the answer. */
export function explainText(result: CalcResult): string {
  if (!Number.isFinite(result.value)) return result.text;
  return [
    result.expression,
    ...result.steps.map((step) => `= ${step.expression}`),
    `= ${formatValue(result.value)}`,
  ].join('\n');
}
