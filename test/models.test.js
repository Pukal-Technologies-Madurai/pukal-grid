import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileFilter, filterRows, groupRows, flattenGroups, pivotRows, buildTree, flattenTree, paginateRows, applyColumnState, getColumnState, createHistory} from '../src/models.js';

const columns = ['id', 'team', 'region', 'amount', 'date', 'name'].map(id => ({id}));
const rows = [
  {id: 1, team: 'A', region: 'East', amount: 10, date: '2026-12-01', name: 'Alice'},
  {id: 2, team: 'A', region: 'West', amount: 20, date: '2026-12-02', name: 'Adam'},
  {id: 3, team: 'B', region: 'East', amount: 30, date: '2026-12-03', name: 'Bea'},
  {id: 4, team: 'B', region: 'East', amount: null, date: null, name: ''},
];
const getRowId = row => row.id;

test('compiled typed filters combine and/or/not without coercing numeric strings', () => {
  const expression = {type: 'and', conditions: [
    {type: 'text', columnId: 'name', operator: 'startsWith', value: 'a'},
    {type: 'or', conditions: [
      {type: 'number', columnId: 'amount', operator: 'between', value: 15, valueTo: 25},
      {type: 'not', condition: {type: 'set', columnId: 'team', operator: 'in', values: ['A']}},
    ]},
  ]};
  assert.deepEqual(filterRows(rows, columns, expression).map(row => row.id), [2]);
  const numeric = compileFilter({type: 'number', columnId: 'amount', operator: 'greaterThan', value: 2}, columns);
  assert.equal(numeric({amount: '10'}), false);
  assert.equal(numeric({amount: NaN}), false);
  assert.equal(filterRows(rows, columns, null), rows);
});

test('filter configuration errors fail before rows are processed', () => {
  assert.throws(() => compileFilter({type: 'text', columnId: 'missing', operator: 'contains', value: 'a'}, columns), /Unknown column/);
  assert.throws(() => compileFilter({type: 'text', columnId: 'name', operator: 'mystery', value: 'a'}, columns), /Unsupported text/);
  assert.throws(() => compileFilter({type: 'number', columnId: 'amount', operator: 'between', value: 4, valueTo: 2}, columns), /ordered range/);
  assert.throws(() => compileFilter({type: 'set', columnId: 'team', operator: 'in', values: [{}]}, columns), /scalar/);
  assert.throws(() => compileFilter({type: 'and'}, columns), /conditions/);
});

test('date filters use ISO/timestamps and reject invalid calendar dates', () => {
  assert.deepEqual(filterRows(rows, columns, {type: 'date', columnId: 'date', operator: 'between', value: '2026-12-02', valueTo: '2026-12-03'}).map(row => row.id), [2, 3]);
  assert.throws(() => compileFilter({type: 'date', columnId: 'date', operator: 'equals', value: '2026-02-30'}, columns), /valid ordered/);
  assert.throws(() => compileFilter({type: 'date', columnId: 'date', operator: 'equals', value: '12/01/2026'}, columns), /valid ordered/);
  assert.throws(() => compileFilter({type: 'date', columnId: 'date', operator: 'equals', value: '2026-02-30T00:00:00Z'}, columns), /valid ordered/);
  assert.throws(() => compileFilter({type: 'date', columnId: 'date', operator: 'equals', value: '2026-12-01T00:00:00'}, columns), /valid ordered/);
  assert.equal(compileFilter({type: 'date', columnId: 'date', operator: 'equals', value: '2026-12-01T01:00:00+01:00'}, columns)({date: '2026-12-01'}), true);
  assert.deepEqual(filterRows(rows, columns, {type: 'date', columnId: 'date', operator: 'blank'}).map(row => row.id), [4]);
});

test('set filters distinguish numeric/string keys and blank predicates stay explicit', () => {
  const input = [{id: 1}, {id: '1'}, {id: null}, {id: undefined}];
  assert.deepEqual(filterRows(input, columns, {type: 'set', columnId: 'id', operator: 'in', values: [1, null]}), [input[0], input[2]]);
  assert.equal(filterRows(rows, columns, {type: 'text', columnId: 'name', operator: 'notBlank'}).length, 3);
  assert.equal(compileFilter({type: 'or', conditions: []}, columns)(rows[0]), false);
  assert.equal(compileFilter({type: 'and', conditions: []}, columns)(rows[0]), true);
});

test('nested groups compute descendant aggregates once and flatten only expanded paths', () => {
  const grouped = groupRows(rows, columns, {groupBy: ['team', 'region'], aggregations: {amount: 'sum'}, getRowId});
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].rowCount, 2);
  assert.equal(grouped[0].aggregates.amount, 30);
  assert.equal(grouped[1].aggregates.amount, 30);
  assert.equal(flattenGroups(grouped).length, 2);
  assert.equal(flattenGroups(grouped, new Set([grouped[0].id])).length, 4);
  assert.equal(flattenGroups(grouped, 'all').filter(node => node.type === 'row').length, 4);
  assert.equal(grouped[0].children[0].children[0].row, rows[0]);
  assert.equal(grouped[0].depth, 0);
  assert.equal(grouped[0].children[0].depth, 1);
});

test('group identifiers preserve scalar types and delimiter-containing paths', () => {
  const input = [{id: 1, team: 1}, {id: 2, team: '1'}, {id: 3, team: 'a/b'}, {id: 4, team: null}, {id: 5, team: undefined}];
  const grouped = groupRows(input, columns, {groupBy: ['team'], getRowId});
  assert.equal(new Set(grouped.map(node => node.id)).size, 5);
  const reversed = groupRows([...input].reverse(), columns, {groupBy: ['team'], getRowId});
  assert.deepEqual(new Set(grouped.map(node => node.id)), new Set(reversed.map(node => node.id)));
  assert.throws(() => groupRows([rows[0], rows[0]], columns, {groupBy: ['team'], getRowId}), /Duplicate row/);
  assert.throws(() => groupRows(rows, columns, {groupBy: ['unknown'], getRowId}), /Unknown column/);
  assert.throws(() => groupRows(rows, columns, {groupBy: ['team'], aggregations: {amount: 'median'}, getRowId}), /Unsupported aggregation/);
});

test('group aggregation count includes non-null values while average only uses finite numbers', () => {
  const input = [{id: 1, team: 'A', amount: 2}, {id: 2, team: 'A', amount: null}, {id: 3, team: 'A', amount: 4}, {id: 4, team: 'A', amount: 'bad'}];
  for (const [operation, expected] of Object.entries({count: 3, sum: 6, avg: 3, min: 2, max: 4, first: 2, last: 'bad'})) {
    const [group] = groupRows(input, columns, {groupBy: ['team'], aggregations: {amount: operation}, getRowId});
    assert.equal(group.aggregates.amount, expected);
  }
});

test('pivot supports multiple operations per source column and missing buckets', () => {
  const pivot = pivotRows(rows, columns, {rowGroupBy: ['team'], pivotBy: ['region'], values: [{columnId: 'amount', aggregation: 'sum'}, {columnId: 'amount', aggregation: 'avg'}]});
  assert.equal(pivot.rows.length, 2);
  assert.equal(pivot.columns.length, 4);
  const eastSum = pivot.columns.find(column => column.pivotValues[0] === 'East' && column.aggregation === 'sum');
  const eastAvg = pivot.columns.find(column => column.pivotValues[0] === 'East' && column.aggregation === 'avg');
  const westSum = pivot.columns.find(column => column.pivotValues[0] === 'West' && column.aggregation === 'sum');
  assert.equal(pivot.rows[0].values[eastSum.id], 10);
  assert.equal(pivot.rows[1].values[eastSum.id], 30);
  assert.equal(pivot.rows[1].values[eastAvg.id], 30);
  assert.equal(pivot.rows[1].values[westSum.id], null);
  assert.deepEqual(pivot.rows[1].groupValues, {team: 'B'});
  assert.throws(() => pivotRows(rows, columns, {pivotBy: ['region'], values: [{columnId: 'amount'}, {columnId: 'amount'}]}), /Duplicate pivot/);
});

test('tree supports unsorted input and validates orphans, duplicate IDs and disconnected cycles', () => {
  const input = [{id: 3, parent: 2}, {id: 1, parent: null}, {id: 2, parent: 1}];
  const options = {getRowId, getParentId: row => row.parent};
  const tree = buildTree(input, options);
  assert.deepEqual(flattenTree(tree, 'all').map(node => [node.id, node.depth]), [[1, 0], [2, 1], [3, 2]]);
  assert.equal(flattenTree(tree).length, 1);
  assert.equal(flattenTree(tree, new Set([1])).length, 2);
  assert.throws(() => buildTree([{id: 1, parent: 9}], options), /Unknown parent/);
  assert.throws(() => buildTree([{id: 1, parent: 2}, {id: 2, parent: 1}], options), /cycle/);
  assert.throws(() => buildTree([{id: 1}, {id: 1}], options), /Duplicate row/);
});

test('deep tree construction and flattening do not use the JavaScript call stack', () => {
  const input = Array.from({length: 20000}, (_, id) => ({id, parent: id ? id - 1 : null}));
  const tree = buildTree(input.reverse(), {getRowId, getParentId: row => row.parent});
  const flattened = flattenTree(tree, 'all');
  assert.equal(flattened.length, 20000);
  assert.equal(flattened.at(-1).depth, 19999);
});

test('pagination clamps stale page numbers and handles empty rows', () => {
  assert.deepEqual(paginateRows(rows, {page: 99, pageSize: 3}), {rows: [rows[3]], page: 1, pageSize: 3, pageCount: 2, totalRows: 4, start: 3});
  assert.deepEqual(paginateRows([], {page: 99, pageSize: 3}), {rows: [], page: 0, pageSize: 3, pageCount: 0, totalRows: 0, start: 0});
  assert.throws(() => paginateRows(rows, {pageSize: 0}), RangeError);
  assert.throws(() => paginateRows(rows, {page: 1.2}), RangeError);
});

test('persisted column state preserves executable callbacks and validates input', () => {
  const getter = row => row.id;
  const input = [{id: 'id', valueGetter: getter, width: 80}, {id: 'name'}, {id: 'team'}];
  const output = applyColumnState(input, [{id: 'name', hidden: true, pinned: 'left'}, {id: 'id', width: 200}]);
  assert.deepEqual(output.map(column => column.id), ['name', 'id', 'team']);
  assert.equal(output[1].valueGetter, getter);
  assert.equal(input[0].width, 80);
  assert.deepEqual(getColumnState(output)[0], {id: 'name', hidden: true, pinned: 'left'});
  assert.throws(() => applyColumnState(input, [{id: 'id', width: 2}]), RangeError);
  assert.throws(() => applyColumnState(input, [{id: 'id'}, {id: 'id'}]), /Duplicate/);
  assert.throws(() => applyColumnState(input, [{id: 'missing'}]), /Unknown/);
  assert.throws(() => applyColumnState(input, [{id: 'id', pinned: 'up'}]), /pin/);
});

test('history bounds retention and invalidates redo after a new commit', () => {
  const history = createHistory('a', {limit: 2});
  history.commit('b'); history.commit('c'); history.commit('d');
  assert.equal(history.undo(), 'c');
  assert.equal(history.undo(), 'b');
  assert.equal(history.undo(), 'b');
  assert.equal(history.canUndo, false);
  assert.equal(history.redo(), 'c');
  history.commit('x');
  assert.equal(history.canRedo, false);
  assert.equal(history.redo(), 'x');
  history.clear('new');
  assert.equal(history.value, 'new');
  assert.equal(history.canUndo, false);
  assert.throws(() => createHistory(1, {limit: 0}), RangeError);
});
