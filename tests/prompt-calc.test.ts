import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcAnswer, evaluate, formatValue, readExpression } from '../src/shared/prompt/calc.ts';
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
  assert.equal(calcAnswer('2 * 3 + 4')?.text, '2 * 3 + 4 = 10');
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

test('a sentence with a number in it is not arithmetic', () => {
  assert.equal(calcAnswer('i have 3 apples'), null);
  assert.equal(calcAnswer('how are you'), null);
  assert.equal(calcAnswer('what is this page about'), null);
  assert.equal(calcAnswer('tell me about goal-loop'), null);
});

test('dates and the 24/7 idiom are not arithmetic', () => {
  assert.equal(readExpression('2024-2025'), null);
  assert.equal(readExpression('2/3/2024'), null);
  assert.equal(readExpression('24/7'), null);
});

test('a lone number is not a calculation', () => {
  assert.equal(calcAnswer('42'), null);
  assert.equal(calcAnswer('what is 42'), null);
});

test('converse answers arithmetic with a real Thought step', () => {
  const result = converse('what is one plus one?', []);
  assert.equal(result.fallback, false);
  assert.equal(result.text, '1 + 1 = 2');
  assert.deepEqual(result.steps.map((step) => step.title), [
    'Read the prompt',
    'Calculated the arithmetic',
  ]);
  assert.equal(result.steps[1].detail, '1 + 1');
});
