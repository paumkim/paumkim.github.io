import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcAnswer,
  evaluate,
  explainText,
  formatValue,
  isStepsRequest,
  readExpression,
  stripStepsRequest,
} from '../src/shared/prompt/calc.ts';
import { converse } from '../src/shared/prompt/conversation.ts';

// The calculator is real arithmetic, parsed here and never eval()'d. These
// tests pin that both spellings work, that precedence follows math, and that
// a sentence with a number in it stays a sentence.

test('a prompt in words is arithmetic', () => {
  assert.equal(calcAnswer('what is one plus one')?.text, '1 + 1 = 2');
  assert.equal(calcAnswer('twenty minus five')?.text, '20 - 5 = 15');
  assert.equal(calcAnswer('one hundred twenty three plus 1')?.text, '123 + 1 = 124');
});

test('a bare expression is arithmetic', () => {
  assert.equal(calcAnswer('1+1')?.text, '1 + 1 = 2');
  // More than one operation shows the working by default.
  assert.equal(calcAnswer('2 * 3 + 4')?.text, '2 * 3 + 4\n= 6 + 4\n= 10');
  assert.equal(calcAnswer('100 / 4')?.value, 25);
});

test('precedence, parentheses, and powers follow math', () => {
  assert.equal(evaluate('2+3*4'), 14);
  assert.equal(evaluate('(2+3)*4'), 20);
  assert.equal(evaluate('2*(3+4)'), 14);
  assert.equal(evaluate('2^3^2'), 512);
  assert.equal(evaluate('-2^2'), -4);
  assert.equal(evaluate('2^-3'), 0.125);
});

test('roots, percents, and word operators', () => {
  assert.equal(calcAnswer('sqrt 16')?.value, 4);
  assert.equal(calcAnswer('square root of 81')?.value, 9);
  assert.equal(calcAnswer('15% of 80')?.value, 12);
  assert.equal(calcAnswer('10 % 3')?.value, 1);
  assert.equal(calcAnswer('two to the power of ten')?.value, 1024);
  assert.equal(calcAnswer('7 squared')?.value, 49);
});

test('a question frame does not hide the arithmetic', () => {
  // The same expression with a wrapper around it is still the same math.
  assert.equal(calcAnswer('what is the square root of 16')?.value, 4);
  assert.equal(calcAnswer('what is the sqrt of 16')?.value, 4);
  assert.equal(calcAnswer('the square root of 16')?.value, 4);
  assert.equal(calcAnswer('what is the value of 2 plus 2')?.value, 4);
  assert.equal(calcAnswer('what is the result of 2 plus 2')?.value, 4);
  // A trailing request for the answer is not part of the expression.
  assert.equal(calcAnswer('2 plus 2 equals')?.value, 4);
  assert.equal(calcAnswer('2 plus 2 equals?')?.value, 4);
  assert.equal(calcAnswer('2 plus 2 equals.')?.value, 4);
  assert.equal(calcAnswer('2 plus 2 is what')?.value, 4);
  assert.equal(calcAnswer('2 plus 2 is what?')?.value, 4);
  assert.equal(calcAnswer('2 plus 2 is what!')?.value, 4);
  assert.equal(calcAnswer('what is 2 plus 2 equal to')?.value, 4);
  assert.equal(calcAnswer('what is 2 plus 2 equal to?')?.value, 4);
  assert.equal(calcAnswer('what is 1+1!')?.value, 2);
  assert.equal(calcAnswer('what is 1+1.')?.value, 2);
  // "negative" is a sign, not a word to drop.
  assert.equal(calcAnswer('negative five plus three')?.value, -2);
  assert.equal(calcAnswer('5 plus negative 3')?.value, 2);
  // The wrapper alone is not a calculation.
  assert.equal(calcAnswer('what is'), null);
  assert.equal(calcAnswer('equals'), null);
  assert.equal(calcAnswer('what is equals'), null);
});

test('exact results are grouped and floats are trimmed', () => {
  assert.equal(formatValue(1000000), '1,000,000');
  assert.equal(formatValue(-1234.5), '-1,234.5');
  assert.equal(formatValue(0.1 + 0.2), '0.3');
  assert.equal(formatValue(1 / 3), '0.333333333333');
});

test('division by zero is reported, not a crash', () => {
  const result = calcAnswer('3 divided by 0');
  assert.match(result?.text ?? '', /undefined: division by zero/);
});

test('a zero divisor that yields NaN keeps its real cause', () => {
  // 0/0 and 1%0 are NaN, but the divisor was zero: say that, not "not a real number".
  assert.match(calcAnswer('0 / 0')?.text ?? '', /undefined: division by zero/);
  assert.match(calcAnswer('1 % 0')?.text ?? '', /undefined: division by zero/);
  // A root of a negative number is NaN for another reason and keeps its own line.
  assert.match(calcAnswer('sqrt -1')?.text ?? '', /not a real number/);
  assert.doesNotMatch(calcAnswer('sqrt -1')?.text ?? '', /division by zero/);
});

test('number words scale past a million', () => {
  assert.equal(calcAnswer('one billion plus 1')?.value, 1e9 + 1);
  assert.equal(calcAnswer('two trillion minus 1')?.value, 2e12 - 1);
  assert.equal(calcAnswer('one million two hundred thousand plus 1')?.value, 1200001);
  assert.equal(calcAnswer('one thousand and one plus 1')?.value, 1002);
});

test('a written number multiplies the scale word after it', () => {
  // The same sentence with digits instead of words reads the same way.
  assert.equal(calcAnswer('1 billion plus 2')?.value, 1e9 + 2);
  assert.equal(calcAnswer('100 thousand plus 1')?.value, 100001);
  assert.equal(calcAnswer('2 thousand times 2')?.value, 4000);
  assert.equal(calcAnswer('1.5 billion plus 1')?.value, 1.5e9 + 1);
  assert.equal(calcAnswer('1,000 thousand plus 1')?.value, 1000001);
  assert.equal(calcAnswer('1 million two hundred thousand plus 1')?.value, 1200001);
  // A written zero is a zero, not a bare scale's one.
  assert.equal(calcAnswer('0 million plus 1')?.value, 1);
  assert.equal(calcAnswer('zero million plus 1')?.value, 1);
  // Two numbers in a row still do not merge into one.
  assert.equal(calcAnswer('1 2 plus 3'), null);
});

test('a sentence with a number in it is not arithmetic', () => {
  assert.equal(calcAnswer('i have 3 apples'), null);
  assert.equal(calcAnswer('how are you'), null);
  assert.equal(calcAnswer('what is this page about'), null);
  assert.equal(calcAnswer('tell me about goal-loop'), null);
});

test('dates and the 24/7 idiom are not arithmetic', () => {
  assert.equal(readExpression('2024-2025'), null);
  assert.equal(readExpression('2/3/2024'), null);
  assert.equal(readExpression('2 / 3 / 2024'), null);
  assert.equal(readExpression('what is 2 / 3 / 2024'), null);
  assert.equal(readExpression('24/7'), null);
  // The question frame does not turn the idiom into a division.
  assert.equal(readExpression('what is 24/7'), null);
  assert.equal(calcAnswer("what's 24/7"), null);
  assert.equal(calcAnswer('calculate 24/7'), null);
  // A deliberate expression around it still calculates.
  assert.equal(calcAnswer('24/7 + 1')?.value, 31 / 7);
});

test('overflow is told apart from division by zero', () => {
  // 2 ^ 2000 outgrows a double: the cause is size, not a zero divisor.
  assert.match(calcAnswer('2 ^ 2000')?.text ?? '', /too large to represent/);
  assert.doesNotMatch(calcAnswer('2 ^ 2000')?.text ?? '', /division by zero/);
  // A real zero divisor keeps its own cause.
  assert.match(calcAnswer('1 / 0')?.text ?? '', /undefined: division by zero/);
  assert.match(calcAnswer('0 ^ -1')?.text ?? '', /undefined: division by zero/);
  // A product that outgrows a double is size too, not a zero divisor.
  assert.match(calcAnswer('10 ^ 308 * 10')?.text ?? '', /too large to represent/);
  // A NaN born from an infinite intermediate is still overflow, not a bad
  // number: Infinity - Infinity and 0 * Infinity inherit the real cause.
  assert.match(calcAnswer('2 ^ 1024 - 2 ^ 1024')?.text ?? '', /too large to represent/);
  assert.match(calcAnswer('0 * 2 ^ 1024')?.text ?? '', /too large to represent/);
  assert.match(calcAnswer('2 ^ 1024 % 2')?.text ?? '', /too large to represent/);
});

test('an overflowing exponent literal keeps its overflow cause', () => {
  for (const prompt of ['1e999 - 1e999', '0 * 1e999']) {
    const result = calcAnswer(prompt);
    assert.ok(result);
    assert.match(result.text, /too large to represent/);
    assert.doesNotMatch(result.text, /not a real number|division by zero/);
    assert.deepEqual(result.steps, []);
  }
});

test('a step never prints a value that is not a number', () => {
  // Once an intermediate overflows, the line would read "= 1 / undefined".
  // The overflow is reported instead, and no working line leaks a non-number.
  for (const prompt of ['1 / 2 ^ 1024', '1 / 10 ^ 400']) {
    const result = calcAnswer(prompt);
    assert.ok(result);
    assert.equal(result.value, 0);
    assert.equal(result.steps.length, 0);
    assert.doesNotMatch(result.text, /undefined|NaN|Infinity/);
  }
});

test('a lone number is not a calculation', () => {
  assert.equal(calcAnswer('42'), null);
  assert.equal(calcAnswer('what is 42'), null);
});

test('a printed exponent value reads back as arithmetic', () => {
  for (const [source, value] of [
    ['1e-20', 1e-20],
    ['1.18059162072e+21', 1.18059162072e21],
  ] as const) {
    assert.equal(readExpression(source), source);
    assert.equal(calcAnswer(source)?.value, value);
  }
  assert.equal(calcAnswer('-1e-20')?.value, -1e-20);
});

test('a malformed expression is not a calculation and does not throw', () => {
  // Unbalanced, misplaced-operator, and stray-exponent input all fail the
  // lexer or parser: the prompt is answered as before, never crashed.
  for (const prompt of ['(1+2', '* 2', '1 2', '2 ^', '1 + * 2', '1e + 2']) {
    assert.equal(calcAnswer(prompt), null, prompt);
  }
});

test('converse answers arithmetic with a real Trace step', () => {
  const result = converse('what is one plus one?', []);
  assert.equal(result.fallback, false);
  assert.equal(result.text, '1 + 1 = 2');
  const titles = result.steps.map((step) => step.title);
  assert.equal(titles[0], 'Read the prompt');
  assert.ok(titles.includes('Observed state s_t'));
  assert.ok(titles.includes('Chose action a_t (policy)'));
  assert.ok(titles.includes('Calculated the arithmetic'));
  assert.ok(titles.includes('Transition s_t, a_t -> s_{t+1}'));
  const calcStep = result.steps.find((step) => step.title === 'Calculated the arithmetic');
  assert.equal(calcStep?.detail, '1 + 1');
});

test('the steps are the real reductions, in operation order', () => {
  // Multiply before add, and the parentheses first inside them.
  assert.deepEqual(calcAnswer('2 * 3 + 4')?.steps, [{ expression: '6 + 4' }]);
  assert.deepEqual(calcAnswer('2*(3+4)')?.steps, [{ expression: '2 * 7' }]);
  assert.deepEqual(calcAnswer('(1+2)^2')?.steps, [{ expression: '3 ^ 2' }]);
  // Right-associative power reduces the exponent first.
  assert.deepEqual(calcAnswer('2^3^2')?.steps, [{ expression: '2 ^ 9' }]);
  // Percent-of is a division then a product.
  assert.deepEqual(calcAnswer('15% of 80')?.steps, [
    { expression: '0.15 * 80' },
  ]);
});

test('a printed step line reads back as arithmetic', () => {
  // Every printed line is pasted back exactly as shown: exponent notation
  // ("1e-20", "1.18059162072e+21") and grouped thousands ("1,710 - 2,592").
  // The calculator must read its own working back, or it cannot be checked.
  for (const prompt of [
    '0.1 ^ 20 + 1',
    '2 ^ 70 + 1',
    '2 ^ 70',
    '10 * 9 * 19 - 12 * 6 ^ 3',
    '1,000 - 2,000',
    // A short display that does not round-trip: 3 % 0.1 prints as "0.1" at
    // twelve digits, and 3 % 0.1 is nowhere near 3 % 0.0999…
    '3 % (3 % 0.1)',
    'sqrt(7) - 3 % (3 % 0.1)',
  ]) {
    const result = calcAnswer(prompt);
    assert.ok(result, prompt);
    const final = result.value;
    const lines = explainText(result).split('\n');
    // The first line is the prompt's own expression; the rest are reductions.
    for (const line of lines.slice(1, -1)) {
      assert.ok(line.startsWith('= '), `${prompt}: ${line}`);
      const read = readExpression(line.slice(2));
      assert.ok(read, `${prompt}: ${line} does not read back`);
      assert.ok(Math.abs(evaluate(read) - final) < Math.abs(final) * 1e-9 + 1e-9, `${prompt}: ${line}`);
    }
    // The answer line is a lone value; it reads back when it is an expression.
    const last = lines.at(-1)!.replace(/^= /, '');
    const readLast = readExpression(last);
    if (readLast) assert.ok(Math.abs(evaluate(readLast) - final) < Math.abs(final) * 1e-9 + 1e-9, `${prompt}: ${last}`);
  }
  assert.equal(calcAnswer('1e3 + 1')?.value, 1001);
  assert.equal(calcAnswer('1E3 + 1')?.value, 1001);
  assert.equal(calcAnswer('2e-3 + 1')?.value, 1.002);
});

test('a grouped number is not a year range', () => {
  // Stripping the grouping comma first turned "1,000 - 2,000" into
  // "1000 - 2000", which the date guard then threw away.
  assert.equal(calcAnswer('1,000 - 2,000')?.value, -1000);
  assert.equal(calcAnswer('1,710 - 2,592')?.value, -882);
  // A written year range is still a date, with or without a question frame.
  assert.equal(readExpression('2024-2025'), null);
  assert.equal(readExpression('what is 2024-2025'), null);
});

test('a single operation has no steps to explain', () => {
  assert.deepEqual(calcAnswer('1+1')?.steps, []);
  assert.equal(calcAnswer('1+1')?.text, '1 + 1 = 2');
  assert.equal(explainText(calcAnswer('1+1')!), '1 + 1\n= 2');
});

test('a steps request is recognized and stripped', () => {
  assert.equal(isStepsRequest('explain step by step'), true);
  assert.equal(isStepsRequest('show your work'), true);
  assert.equal(isStepsRequest('why?'), true);
  assert.equal(isStepsRequest('what is 2+2'), false);
  assert.equal(stripStepsRequest('what is 2 * 3 + 4 step by step'), 'what is 2 * 3 + 4');
});

test('a steps request in converse explains the arithmetic', () => {
  const asked = converse('what is 2 * 3 + 4 step by step', []);
  assert.equal(asked.text, '2 * 3 + 4\n= 6 + 4\n= 10');
  assert.ok(asked.steps.some((step) => step.title === 'Explained the steps'));

  // "why?" after a calculation redoes that calculation in the open.
  const history = [
    { index: 0, prompt: 'what is 12 * (3 + 4)', reply: '12 * (3 + 4)\n= 12 * 7\n= 84', fallback: false },
  ];
  const followed = converse('why?', history, {});
  assert.equal(followed.text, '12 * (3 + 4)\n= 12 * 7\n= 84');
});

test('a steps request with its own topic is not about the math', () => {
  const history = [
    { index: 0, prompt: '1+1', reply: '1 + 1 = 2', fallback: false },
  ];
  const result = converse('explain goal-loop', history, {});
  assert.doesNotMatch(result.text, /^1 \+ 1/);
});
