import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FormulaError, createFormulaEvaluator} from '../src/formulas.js';

const columns = ['price', 'quantity', 'discount', 'optional'].map(id => ({id}));

test('formula precedence, parentheses, unary signs, remainder and scientific notation', () => {
  const evaluator = createFormulaEvaluator(columns, {formulas: {
    total: '[price] * [quantity] - [discount]',
    parentheses: '([price] + 2) * 3',
    unary: '--[price] + -(-2)',
    modulo: '17 % 5 * 2',
    exponent: '1.5e2 + .5E+1 - 2e-1',
    leftAssociative: '20 / 2 / 5 - 1 - 1',
  }});
  const row = {price: 10, quantity: 3, discount: 2};
  assert.deepEqual(evaluator.evaluate(row), {total: 28, parentheses: 36, unary: 12, modulo: 4, exponent: 154.8, leftAssociative: 0});
  assert.deepEqual(row, {price: 10, quantity: 3, discount: 2});
});

test('functions accept nested scalar expressions and function names are case insensitive', () => {
  const evaluator = createFormulaEvaluator(columns, {formulas: {
    sum: 'sum(1, 2, [price], ABS(-3))',
    average: 'AVG(2,4,6)',
    bounds: 'MAX(MIN(1,2,3), -4)',
    round: 'ROUND(123.456, 2)',
    negativeRound: 'ROUND(1234, -2)',
    defaultRound: 'ROUND(3.5)',
    stableAverage: 'AVG(1e308, 1e308)',
  }});
  assert.deepEqual(evaluator.evaluate({price: 5}), {sum: 11, average: 4, bounds: 1, round: 123.46, negativeRound: 1200, defaultRound: 4, stableAverage: 1e308});
});

test('dependency order is topological regardless of formula declaration order', () => {
  const evaluator = createFormulaEvaluator(columns, {formulas: {tax: '[subtotal] * .2', grandTotal: '[subtotal] + [tax]', subtotal: '[price] * [quantity]'}});
  assert.deepEqual(evaluator.evaluate({price: 20, quantity: 3}), {subtotal: 60, tax: 12, grandTotal: 72});
  assert.equal(evaluator.evaluateCell({price: 20, quantity: 3}, 'grandTotal'), 72);
  assert.deepEqual(evaluator.calculatedColumnIds, ['tax', 'grandTotal', 'subtotal']);
});

test('source value getters are read once per row evaluation and input callbacks are preserved', () => {
  let reads = 0;
  const evaluator = createFormulaEvaluator([{id: 'input', valueGetter: row => {reads++; return row.source;}}], {formulas: {double: '[input] + [input]', triple: '[double] + [input]'}});
  assert.equal(evaluator.evaluate({source: 3}).triple, 9);
  assert.equal(reads, 1);
});

test('unknown references and cycles fail before evaluating any row', () => {
  assert.throws(() => createFormulaEvaluator(columns, {formulas: {a: '[missing] + 1'}}), error => error instanceof FormulaError && error.code === 'REFERENCE');
  assert.throws(() => createFormulaEvaluator(columns, {formulas: {a: '[b]', b: '[c]', c: '[a]'}}), error => error.code === 'CYCLE');
  assert.throws(() => createFormulaEvaluator(columns, {formulas: {price: '[price] + 1'}}), error => error.code === 'CYCLE');
  assert.throws(() => createFormulaEvaluator([{id: 'x'}, {id: 'x'}]), error => error.code === 'REFERENCE');
});

test('JavaScript, strings, member access and unsupported functions are rejected', () => {
  for (const source of ['globalThis.process.exit()', 'Function("return 1")()', '1; process.exit()', 'Math.random()', '"hello"', '[price].constructor', 'IF(1,2,3)', '1 ** 2', 'SUM(...[price])', '=1+2']) {
    assert.throws(() => createFormulaEvaluator(columns, {formulas: {bad: source}}), error => error.code === 'SYNTAX', source);
  }
});

test('syntax errors and function arity fail during compilation', () => {
  for (const source of ['', '()', '1 +', '(1+2', '1 2', '[]', '[price', 'ABS(1,2)', 'ROUND()', 'ROUND(1,2,3)', 'SUM()', 'SUM(1,)', '1e999', '1e']) {
    assert.throws(() => createFormulaEvaluator(columns, {formulas: {bad: source}}), error => error.code === 'SYNTAX', source);
  }
});

test('null, undefined, numeric strings, booleans and nonfinite inputs are never coerced', () => {
  const evaluator = createFormulaEvaluator(columns, {formulas: {output: '[price] + 1'}});
  for (const price of [null, undefined, '10', true, NaN, Infinity, -Infinity]) assert.throws(() => evaluator.evaluate({price}), error => error.code === 'VALUE');
  assert.equal(evaluator.evaluate({price: 0}).output, 1);
});

test('arithmetic errors carry the calculated column identity', () => {
  for (const source of ['1/0', '1/-0', '1%0', '1e308 * 10', 'ROUND(1e308, 2)']) {
    assert.throws(() => createFormulaEvaluator(columns, {formulas: {broken: source}}).evaluate({}), error => error.code === 'ARITHMETIC' && error.columnId === 'broken');
  }
  assert.throws(() => createFormulaEvaluator(columns, {formulas: {broken: 'ROUND(3, 1.5)'}}).evaluate({}), error => error.code === 'VALUE');
});

test('evaluateCell avoids unrelated formula errors and handles original column cells', () => {
  const evaluator = createFormulaEvaluator(columns, {formulas: {good: '[price] * 2', bad: '[optional] + 1'}});
  assert.equal(evaluator.evaluateCell({price: 3}, 'good'), 6);
  assert.equal(evaluator.evaluateCell({price: 3}, 'price'), 3);
  assert.throws(() => evaluator.evaluateCell({price: 3}, 'missing'), error => error.code === 'REFERENCE');
  assert.throws(() => evaluator.evaluate({price: 3}), error => error.code === 'VALUE');
});

test('deep dependency chains and long arithmetic expressions evaluate without recursive evaluation', () => {
  const formulas = {c0: '1'};
  for (let i = 1; i < 2000; i++) formulas[`c${i}`] = `[c${i - 1}] + 1`;
  const evaluator = createFormulaEvaluator([], {formulas});
  assert.equal(evaluator.evaluateCell({}, 'c1999'), 2000);
  assert.equal(createFormulaEvaluator([], {formulas: {long: Array(2000).fill('1').join('+')}}).evaluate({}).long, 2000);
  assert.throws(() => createFormulaEvaluator([], {formulas: {tooDeep: '('.repeat(70) + '1' + ')'.repeat(70)}}), error => error.code === 'SYNTAX');
});

test('column IDs are data, including names that resemble object prototype properties', () => {
  const evaluator = createFormulaEvaluator([{id: 'constructor'}, {id: 'a.b'}], {formulas: JSON.parse('{"__proto__":"[constructor] + [a.b]"}')});
  const result = evaluator.evaluate({constructor: 2, 'a.b': 3});
  assert.equal(Object.hasOwn(result, '__proto__'), true);
  assert.equal(result.__proto__, 5);
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
});
