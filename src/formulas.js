import {valueOf} from './core.js';

/** Deliberately small numeric formula language, independent of Excel or JavaScript. */
export class FormulaError extends Error {
  constructor(message, {code = 'VALUE', columnId} = {}) {
    super(columnId ? `Formula ${columnId}: ${message}` : message);
    this.name = 'FormulaError';
    this.code = code;
    this.columnId = columnId;
  }
}

const maxTokens = 10000;
const maxDepth = 64;
const functions = new Set(['SUM', 'AVG', 'MIN', 'MAX', 'ABS', 'ROUND']);
const numberPattern = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const identifierPattern = /^[A-Za-z_][A-Za-z_0-9]*/;

function tokenize(source, columnId) {
  if (typeof source !== 'string' || source.length > 100000) throw new FormulaError('Formula must be a string of at most 100000 characters', {code: 'SYNTAX', columnId});
  const tokens = [];
  let offset = 0;
  while (offset < source.length) {
    if (/\s/.test(source[offset])) {offset++; continue;}
    const start = offset, character = source[offset];
    if ('+-*/%(),'.includes(character)) {
      tokens.push({type: character, position: offset++});
    } else if (character === '[') {
      const end = source.indexOf(']', offset + 1);
      if (end < 0) throw new FormulaError(`Unclosed column reference at character ${start}`, {code: 'SYNTAX', columnId});
      const id = source.slice(offset + 1, end).trim();
      if (!id || id.includes('[')) throw new FormulaError(`Invalid column reference at character ${start}`, {code: 'SYNTAX', columnId});
      tokens.push({type: 'reference', id, position: start}); offset = end + 1;
    } else {
      const rest = source.slice(offset), numeric = numberPattern.exec(rest);
      if (numeric) {
        const value = Number(numeric[0]);
        if (!Number.isFinite(value)) throw new FormulaError(`Nonfinite literal at character ${start}`, {code: 'SYNTAX', columnId});
        tokens.push({type: 'number', value, position: start}); offset += numeric[0].length;
      } else {
        const identifier = identifierPattern.exec(rest);
        if (!identifier) throw new FormulaError(`Unexpected character at position ${start}`, {code: 'SYNTAX', columnId});
        tokens.push({type: 'identifier', value: identifier[0].toUpperCase(), position: start}); offset += identifier[0].length;
      }
    }
    if (tokens.length > maxTokens) throw new FormulaError(`Formula exceeds ${maxTokens} tokens`, {code: 'SYNTAX', columnId});
  }
  tokens.push({type: 'end', position: source.length});
  return tokens;
}

function compile(source, columnId) {
  const tokens = tokenize(source, columnId), instructions = [], references = new Set();
  let cursor = 0;
  const peek = () => tokens[cursor];
  const fail = message => {throw new FormulaError(`${message} at character ${peek().position}`, {code: 'SYNTAX', columnId});};
  const take = type => {if (peek().type !== type) fail(`Expected ${type}`); return tokens[cursor++];};
  const primary = depth => {
    if (depth > maxDepth) fail(`Formula exceeds nesting depth ${maxDepth}`);
    const token = peek();
    if (token.type === 'number') {cursor++; instructions.push({kind: 'literal', value: token.value}); return;}
    if (token.type === 'reference') {cursor++; references.add(token.id); instructions.push({kind: 'reference', id: token.id}); return;}
    if (token.type === '(') {cursor++; expression(depth + 1); take(')'); return;}
    if (token.type === 'identifier') {
      cursor++;
      const name = token.value;
      if (!functions.has(name)) fail(`Unsupported function ${name}`);
      take('(');
      let count = 0;
      if (peek().type !== ')') {
        for (;;) {
          expression(depth + 1); count++;
          if (peek().type !== ',') break;
          cursor++;
        }
      }
      take(')');
      if ((name === 'ABS' && count !== 1) || (name === 'ROUND' && count !== 1 && count !== 2) || (!['ABS', 'ROUND'].includes(name) && count < 1)) fail(`Invalid argument count for ${name}`);
      instructions.push({kind: 'call', name, count}); return;
    }
    fail('Expected a number, column reference, function or parentheses');
  };
  const unary = depth => {
    let negative = false;
    while (peek().type === '+' || peek().type === '-') {if (peek().type === '-') negative = !negative; cursor++;}
    primary(depth);
    if (negative) instructions.push({kind: 'negate'});
  };
  const term = depth => {
    unary(depth);
    while (['*', '/', '%'].includes(peek().type)) {
      const operator = tokens[cursor++].type; unary(depth); instructions.push({kind: 'binary', operator});
    }
  };
  const expression = depth => {
    term(depth);
    while (peek().type === '+' || peek().type === '-') {
      const operator = tokens[cursor++].type; term(depth); instructions.push({kind: 'binary', operator});
    }
  };
  expression(0); take('end');
  return {instructions, references};
}

function finiteNumber(value, columnId, description) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new FormulaError(`${description} must be a finite number; null and strings are not coerced`, {code: 'VALUE', columnId});
  return value;
}
function checkedResult(value, columnId) {
  if (!Number.isFinite(value)) throw new FormulaError('Arithmetic result is not finite', {code: 'ARITHMETIC', columnId});
  return value;
}
function calculateFunction(name, args, columnId) {
  switch (name) {
    case 'SUM': {
      let total = 0, correction = 0;
      for (const value of args) {const adjusted = value - correction, next = total + adjusted; correction = (next - total) - adjusted; total = next;}
      return total;
    }
    case 'AVG': {
      // Divide before adding so a finite mean does not overflow just from its sum.
      let total = 0, correction = 0;
      for (const value of args) {const adjusted = value / args.length - correction, next = total + adjusted; correction = (next - total) - adjusted; total = next;}
      return total;
    }
    case 'MIN': return args.reduce((min, value) => Math.min(min, value), Infinity);
    case 'MAX': return args.reduce((max, value) => Math.max(max, value), -Infinity);
    case 'ABS': return Math.abs(args[0]);
    case 'ROUND': {
      const digits = args[1] ?? 0;
      if (!Number.isInteger(digits) || digits < -15 || digits > 15) throw new FormulaError('ROUND digits must be an integer between -15 and 15', {code: 'VALUE', columnId});
      const scale = 10 ** digits, scaled = args[0] * scale;
      // Rounding follows JavaScript Math.round: ties go toward positive infinity.
      if (!Number.isFinite(scaled)) throw new FormulaError('ROUND scaled value is not finite', {code: 'ARITHMETIC', columnId});
      return Math.round(scaled) / scale;
    }
    default: throw new FormulaError(`Unsupported function ${name}`, {code: 'SYNTAX', columnId});
  }
}
function execute(program, read, columnId) {
  const stack = [];
  for (const instruction of program.instructions) {
    switch (instruction.kind) {
      case 'literal': stack.push(instruction.value); break;
      case 'reference': stack.push(read(instruction.id)); break;
      case 'negate': stack.push(-stack.pop()); break;
      case 'binary': {
        const right = stack.pop(), left = stack.pop();
        if ((instruction.operator === '/' || instruction.operator === '%') && right === 0) throw new FormulaError('Division or remainder by zero', {code: 'ARITHMETIC', columnId});
        let result;
        switch (instruction.operator) {
          case '+': result = left + right; break;
          case '-': result = left - right; break;
          case '*': result = left * right; break;
          case '/': result = left / right; break;
          case '%': result = left % right; break;
        }
        stack.push(checkedResult(result, columnId)); break;
      }
      case 'call': stack.push(checkedResult(calculateFunction(instruction.name, stack.splice(stack.length - instruction.count, instruction.count), columnId), columnId)); break;
    }
  }
  return checkedResult(stack[0], columnId);
}

/**
 * Compiles before evaluating any row, rejects unknown references/cycles, and never executes code.
 * Formula IDs may add new columns or replace existing columns; a self-reference is a cycle.
 */
export function createFormulaEvaluator(columns, {formulas = {}} = {}) {
  if (formulas == null || typeof formulas !== 'object' || Array.isArray(formulas)) throw new TypeError('formulas must be a record of column IDs to formula strings');
  const byId = new Map();
  for (const column of columns) {
    if (typeof column.id !== 'string' || !column.id || byId.has(column.id)) throw new FormulaError(`Invalid or duplicate column ID: ${column.id}`, {code: 'REFERENCE'});
    byId.set(column.id, column);
  }
  const programs = new Map();
  for (const [id, source] of Object.entries(formulas)) {
    if (!id.trim()) throw new FormulaError('Calculated column IDs must be nonempty strings', {code: 'REFERENCE'});
    programs.set(id, compile(source, id));
  }
  const indegree = new Map(), dependents = new Map();
  for (const [id, program] of programs) {
    let dependencies = 0;
    for (const reference of program.references) {
      if (!programs.has(reference) && !byId.has(reference)) throw new FormulaError(`Unknown reference [${reference}]`, {code: 'REFERENCE', columnId: id});
      if (programs.has(reference)) {
        dependencies++;
        if (!dependents.has(reference)) dependents.set(reference, []);
        dependents.get(reference).push(id);
      }
    }
    indegree.set(id, dependencies);
  }
  const order = [...indegree].filter(([, count]) => count === 0).map(([id]) => id);
  for (let cursor = 0; cursor < order.length; cursor++) {
    for (const id of dependents.get(order[cursor]) ?? []) {
      indegree.set(id, indegree.get(id) - 1);
      if (indegree.get(id) === 0) order.push(id);
    }
  }
  if (order.length !== programs.size) throw new FormulaError(`Dependency cycle involving ${[...indegree].filter(([, count]) => count > 0).map(([id]) => id).join(', ')}`, {code: 'CYCLE'});

  const evaluate = (row, required) => {
    const computed = new Map(), sourceValues = new Map();
    for (const id of order) {
      if (required && !required.has(id)) continue;
      computed.set(id, execute(programs.get(id), reference => {
        if (computed.has(reference)) return computed.get(reference);
        if (!sourceValues.has(reference)) sourceValues.set(reference, finiteNumber(valueOf(row, byId.get(reference)), id, `Reference [${reference}]`));
        return sourceValues.get(reference);
      }, id));
    }
    return computed;
  };
  return {
    evaluate(row) {return Object.fromEntries(evaluate(row));},
    evaluateCell(row, columnId) {
      if (!programs.has(columnId)) {
        if (!byId.has(columnId)) throw new FormulaError(`Unknown column [${columnId}]`, {code: 'REFERENCE'});
        return finiteNumber(valueOf(row, byId.get(columnId)), columnId, `Reference [${columnId}]`);
      }
      const required = new Set(), pending = [columnId];
      while (pending.length) {
        const id = pending.pop();
        if (required.has(id)) continue;
        required.add(id);
        for (const reference of programs.get(id).references) if (programs.has(reference)) pending.push(reference);
      }
      return evaluate(row, required).get(columnId);
    },
    get calculatedColumnIds() {return [...programs.keys()];},
  };
}
