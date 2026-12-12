import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {buildTree, compileFilter, createHistory, filterRows, groupRows, pivotRows} from '../src/models.js';
import {compileColumnGroups, resolveColumnGroups} from '../src/header-groups.js';
// Added after a mutation run showed these behaviours could break without any test failing.
const dom = new JSDOM('<div id="app"></div>', {url: 'http://localhost'});
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.navigator ??= dom.window.navigator;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {default: React, act} = await import('react');
const {createRoot} = await import('react-dom/client');
const {useGridHistory} = await import('../src/editing.js');

const column = [{id: 'v'}];
const matches = (values, filter) => filterRows(values.map(v => ({v})), column, {columnId: 'v', ...filter}).map(row => row.v);

test('every number operator respects its boundary', () => {
  const cases = {equals: [5], notEqual: [4, 6], lessThan: [4], lessThanOrEqual: [4, 5], greaterThan: [6], greaterThanOrEqual: [5, 6]};
  for (const [operator, expected] of Object.entries(cases)) {
    assert.deepEqual(matches([4, 5, 6, '5', null, NaN], {type: 'number', operator, value: 5}), expected, operator);
  }
  assert.deepEqual(matches([4, 5, 6, 7], {type: 'number', operator: 'between', value: 5, valueTo: 6}), [5, 6]);
  assert.deepEqual(matches([4, 5], {type: 'number', operator: 'between', value: 5, valueTo: 5}), [5]);
  assert.throws(() => matches([1], {type: 'number', operator: 'between', value: 6, valueTo: 5}), /ordered range/);
  assert.throws(() => matches([1], {type: 'number', operator: 'contains', value: 5}), /Unsupported number operator/);
});

test('every text operator gives its own answer and ignores case unless asked', () => {
  const values = ['Apple', 'apple pie', 'Pineapple', null];
  const cases = {contains: values.slice(0, 3), notContains: [], equals: ['Apple'], notEqual: ['apple pie', 'Pineapple'],
    startsWith: ['Apple', 'apple pie'], endsWith: ['Apple', 'Pineapple']};
  for (const [operator, expected] of Object.entries(cases)) assert.deepEqual(matches(values, {type: 'text', operator, value: 'APPLE'}), expected, operator);
  assert.deepEqual(matches(values, {type: 'text', operator: 'notContains', value: 'pie'}), ['Apple', 'Pineapple']);
  assert.deepEqual(matches(values, {type: 'text', operator: 'contains', value: 'Apple', caseSensitive: true}), ['Apple']);
  assert.throws(() => matches(values, {type: 'text', operator: 'contains', value: 5}), /must be a string/);
});

test('date filters accept dates, timestamps and ISO text, and ignore invalid ones', () => {
  const day = new Date('2026-03-04T00:00:00Z');
  const on = values => matches(values, {type: 'date', operator: 'equals', value: '2026-03-04'});
  assert.deepEqual(on([day, day.getTime(), '2026-03-04', '2026-03-04T00:00Z', '2026-03-04T00:00:00.000Z', '2026-03-05']).length, 5);
  for (const invalid of ['2026-02-30', '2026-03-04T24:00Z', '2026-03-04T10:60Z', '2026-03-04T10:00:60Z', 'x2026-03-04', '2026-03-04x', '04/03/2026', true, new Date(NaN)]) {
    assert.deepEqual(matches([invalid], {type: 'date', operator: 'greaterThan', value: '1900-01-01'}), [], String(invalid));
  }
  assert.equal(matches(['2026-03-04T23:59:59Z'], {type: 'date', operator: 'greaterThan', value: '2026-03-04'}).length, 1);
});

test('set filters keep value types apart, and NOT and empty filters work', () => {
  const day = new Date(0), values = [1, '1', true, null, undefined, 2n, day, -0];
  for (const value of values) {
    const expected = value === -0 ? [-0] : [value];
    assert.deepEqual(matches(values, {type: 'set', operator: 'in', values: [value]}), expected);
    assert.equal(matches(values, {type: 'set', operator: 'notIn', values: [value]}).length, values.length - 1);
  }
  assert.throws(() => matches([1], {type: 'set', operator: 'in', values: 1}), /requires values/);
  assert.throws(() => matches([1], {type: 'set', operator: 'equals', values: [1]}), /in or notIn/);
  assert.throws(() => matches([new Date(NaN)], {type: 'set', operator: 'in', values: [1]}), /Invalid Date/);
  assert.equal(compileFilter(null, column)({v: 1}), true);
  const not = compileFilter({type: 'not', condition: {type: 'number', columnId: 'v', operator: 'equals', value: 1}}, column);
  assert.deepEqual([not({v: 1}), not({v: 2})], [false, true]);
  assert.throws(() => compileFilter({type: 'not'}, column), /requires a condition/);
  assert.throws(() => compileFilter('v > 1', column), /must be an object/);
});

test('models reject unusable configuration', () => {
  const getRowId = row => row.id, rows = [{id: 1, v: 1}];
  for (const id of [null, undefined, NaN, Infinity, {}]) assert.throws(() => groupRows([{id, v: 1}], column, {groupBy: ['v'], getRowId}), /Row IDs/);
  assert.equal(groupRows([{id: 'a', v: 1}], column, {groupBy: ['v'], getRowId}).length, 1);
  assert.throws(() => groupRows(rows, column, {groupBy: ['v']}), /requires getRowId/);
  assert.throws(() => groupRows(rows, column, {groupBy: ['v', 'v'], getRowId}), /unique/);
  assert.throws(() => groupRows(rows, [{id: ''}], {getRowId}), /nonempty/);
  assert.throws(() => groupRows(rows, [{id: 'v'}, {id: 'v'}], {getRowId}), /Duplicate column/);
  const values = [{columnId: 'v', aggregation: 'sum'}];
  assert.throws(() => pivotRows(rows, column, {values}), /Pivot requires/);
  assert.throws(() => pivotRows(rows, column, {pivotBy: ['v']}), /Pivot requires/);
  assert.throws(() => pivotRows(rows, column, {pivotBy: ['v', 'v'], values}), /unique/);
  assert.throws(() => pivotRows(rows, column, {pivotBy: ['v'], values: [{columnId: 'v', aggregation: 'median'}]}), /Unsupported aggregation/);
  assert.throws(() => buildTree(rows, {getRowId}), /Tree requires/);
  assert.throws(() => buildTree(rows, {getParentId: () => null}), /Tree requires/);
  assert.throws(() => compileColumnGroups({}, column), /must be an array/);
  for (const id of [undefined, '', 5]) assert.throws(() => compileColumnGroups([{id, children: ['v']}], column), /nonempty strings/);
  assert.throws(() => compileColumnGroups([null], column), /nonempty strings/);
});

test('a nested group counts as visible while any of its columns is', () => {
  const columns = [{id: 'a', groupShow: 'open'}, {id: 'b', hidden: true}, {id: 'c'}];
  const compiled = compileColumnGroups([{id: 'outer', children: ['a', {id: 'inner', children: ['b', 'c']}]}], columns);
  assert.deepEqual([...resolveColumnGroups(compiled, columns, new Set()).expandable], ['outer']);
  const allHidden = [{id: 'a', groupShow: 'open'}, {id: 'b', hidden: true}, {id: 'c', hidden: true}];
  assert.deepEqual([...resolveColumnGroups(compiled, allHidden, new Set()).hidden], []);
});

test('createHistory starts empty and reports what can be undone', () => {
  const history = createHistory(0, {limit: 1});
  assert.deepEqual([history.canUndo, history.canRedo], [false, false]);
  for (const limit of [0, 1.5]) assert.throws(() => createHistory(0, {limit}), /limit/);
});

let root, history;
afterEach(async () => {if (root) await act(async () => root.unmount()); root = null;});
const mount = async (options = {}, rows = [{id: 1, v: 0, 'a.b': 1, nested: {x: 1}}, {id: 2, v: 9, locked: true}]) => {
  const props = {getRowId: row => row.id, columns: [{id: 'v', editable: row => !row.locked, validate: value => value < 0 ? 'negative' : null}], ...options};
  const Probe = () => {history = useGridHistory(rows, props); return null;};
  root ??= createRoot(document.getElementById('app'));
  await act(async () => root.render(React.createElement(Probe)));
};
const run = fn => act(async () => {fn();});
const edit = (value, id = 1, columnId = 'v') => history.onCellEdit({id, columnId, value});
const state = () => [history.rows[0].v, history.canUndo, history.canRedo];

test('undo and redo stop at each end, honour the limit and clear redo after an edit', async () => {
  await mount({limit: 2});
  assert.deepEqual(state(), [0, false, false]);
  await run(() => history.undo()); await run(() => history.redo());
  assert.deepEqual(state(), [0, false, false]);
  for (const value of [1, 2, 3]) await run(() => edit(value));
  assert.deepEqual(state(), [3, true, false]);
  await run(() => history.undo()); assert.deepEqual(state(), [2, true, true]);
  await run(() => history.undo()); assert.deepEqual(state(), [1, false, true]);
  await run(() => history.undo()); assert.deepEqual(state(), [1, false, true]);
  await run(() => history.redo()); await run(() => history.redo());
  assert.deepEqual(state(), [3, true, false]);
  await run(() => history.undo()); await run(() => edit(7));
  assert.deepEqual(state(), [7, true, false]);
  await run(() => history.reset([{id: 1, v: 50}]));
  assert.deepEqual(state(), [50, false, false]);
  await run(() => edit(50));
  assert.equal(history.canUndo, false, 'an unchanged value adds no undo step');
  const before = history.rows;
  await run(() => history.onPasteCells([]));
  assert.equal(history.rows, before);
});

test('history refuses edits it cannot apply safely', async () => {
  await mount({columns: [{id: 'v', editable: row => !row.locked, validate: value => value < 0 ? 'negative' : null}, {id: 'fixed'},
    {id: 'a.b', editable: true}, {id: 'nested.x', editable: true},
    {id: 'set', editable: true, valueSetter: ({row, value}) => ({...row, nested: {x: value}})}]});
  assert.throws(() => edit(1, 99), /unknown row/);
  assert.throws(() => edit(1, 1, 'none'), /unknown row or column/);
  assert.throws(() => edit(1, 2), /not editable/);
  assert.throws(() => edit(1, 1, 'fixed'), /not editable/);
  assert.throws(() => edit(-1), /negative/);
  assert.throws(() => edit(2, 1, 'nested.x'), /valueSetter/);
  assert.equal(history.canUndo, false);
  await run(() => edit(5, 1, 'a.b')); assert.equal(history.rows[0]['a.b'], 5);
  await run(() => edit(6, 1, 'set')); assert.deepEqual(history.rows[0].nested, {x: 6});
  await run(() => history.transaction({remove: [2]})); assert.equal(history.rows.length, 1);
  await run(() => history.undo()); assert.equal(history.rows.length, 2);
});

test('history rejects an invalid limit', async () => {
  const error = console.error; console.error = () => {};
  try {for (const limit of [0, 1.5]) {await assert.rejects(mount({limit}), /History limit/); root = null;}} finally {console.error = error;}
});

test('handlers follow changed columns and limits', async () => {
  await mount({columns: [{id: 'v'}]});
  assert.throws(() => edit(1), /not editable/);
  await mount({columns: [{id: 'v', editable: true}], limit: 1});
  await run(() => edit(1)); await run(() => edit(2)); await run(() => history.undo());
  assert.deepEqual(state(), [1, false, true]);
});
