import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom = new JSDOM('<button id="outside">Outside</button><div id="app"></div>', {url: 'http://localhost'});
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.navigator ??= dom.window.navigator; // Node 20 has no global navigator, which react-dom reads.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', {configurable: true, get: () => 1000});
const {default: React, act} = await import('react');
const {createRoot} = await import('react-dom/client');
const {DataGrid, useGridHistory} = await import('../src/index.js');
const {compileColumnGroups, headerGroupRows, resolveColumnGroups} = await import('../src/header-groups.js');
const {validateChangesAsync} = await import('../src/grid-options.js');
const h = React.createElement;
const getRowId = row => row.id;
const rows = [{id: 1, name: 'Cora', q1: 5, q2: 6, total: 11}, {id: 2, name: 'Ada', q1: 1, q2: 2, total: 3}, {id: 3, name: 'Ben', q1: 3, q2: 4, total: 7}];
const columns = [{id: 'name', header: 'Name'}, {id: 'q1', header: 'Q1', groupShow: 'open'}, {id: 'q2', header: 'Q2', groupShow: 'open'}, {id: 'total', header: 'Total'}];
const columnGroups = [{id: 'sales', header: 'Sales', children: ['q1', 'q2', 'total']}];
let root;
afterEach(async () => {if (root) await act(async () => root.unmount()); root = null;});
const render = async element => {
  root ??= createRoot(document.getElementById('app'));
  await act(async () => root.render(element));
};
const mount = props => render(h(DataGrid, {rows, columns, getRowId, ...props}));
const all = selector => [...document.querySelectorAll(selector)];
const texts = selector => all(selector).map(element => element.textContent);
const cell = text => all('.sg-cell').find(element => element.textContent === text);
const button = text => all('button').find(element => element.textContent.startsWith(text));
const click = element => act(async () => element.click());
const press = (element, key, init = {}) => act(async () => element.dispatchEvent(new window.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, ...init})));
const type = (element, value) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value);
  element.dispatchEvent(new window.Event('input', {bubbles: true}));
});
const paste = (element, text) => act(async () => {
  const event = new window.Event('paste', {bubbles: true, cancelable: true});
  event.clipboardData = {getData: () => text};
  element.dispatchEvent(event);
});
const deferred = () => {let resolve, reject; const promise = new Promise((a, b) => {resolve = a; reject = b;}); return {promise, resolve, reject};};

test('column groups reject duplicates, unknown columns and shared columns', () => {
  const compile = groups => compileColumnGroups(groups, columns);
  assert.equal(compile([{id: 'a', children: [{id: 'b', children: ['q1']}]}]).depth, 2);
  assert.throws(() => compile([{id: 'a', children: ['q1']}, {id: 'a', children: ['q2']}]), /Duplicate column group/);
  assert.throws(() => compile([{id: 'a', children: ['missing']}]), /unknown column/);
  assert.throws(() => compile([{id: 'a', children: ['q1']}, {id: 'b', children: ['q1']}]), /more than one/);
  assert.throws(() => compile([{id: 'a', children: []}]), /children/);
});

test('a group that would disappear in one state is not expandable', () => {
  const compiled = compileColumnGroups([{id: 'a', children: ['q1', 'q2']}], columns);
  const state = resolveColumnGroups(compiled, columns, new Set());
  assert.equal(state.expandable.size, 0);
  assert.equal(state.hidden.size, 0);
  // Hiding the always-visible column must not strand the remaining columns either.
  const sales = compileColumnGroups(columnGroups, columns);
  const hiddenTotal = columns.map(column => column.id === 'total' ? {...column, hidden: true} : column);
  assert.deepEqual([...resolveColumnGroups(sales, hiddenTotal, new Set()).hidden], []);
  assert.deepEqual([...resolveColumnGroups(sales, columns, new Set()).hidden], ['q1', 'q2']);
  assert.deepEqual([...resolveColumnGroups(sales, columns, new Set(['sales'])).hidden], []);
});

test('moved and pinned columns split a group into contiguous runs', () => {
  const compiled = compileColumnGroups([{id: 'g', children: ['a', 'b', 'c']}], [{id: 'a'}, {id: 'b'}, {id: 'c'}, {id: 'x'}]);
  const item = (id, pinned) => ({column: {id, pinned}, width: 100});
  assert.deepEqual(headerGroupRows([item('a', 'left'), item('b'), item('x'), item('c')], compiled)[0].map(run => [run.key, run.span, run.width]),
    [['g:0', 1, 100], ['g:1', 1, 100], ['g:2', 1, 100]]);
  assert.deepEqual(headerGroupRows([item('a'), item('b'), item('x'), item('c')], compiled)[0].map(run => run.span), [2, 1]);
});

test('group toggle shows child columns, exposes header semantics and keeps focus on the toggle', async () => {
  await mount({columnGroups, showColumnFilters: true});
  assert.deepEqual(texts('.sg-header:not(.pg-header-groups) [role=columnheader]'), ['Name', 'Total']);
  const toggle = button('Sales');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  toggle.focus(); await click(toggle);
  assert.deepEqual(texts('.sg-header:not(.pg-header-groups) [role=columnheader]'), ['Name', 'Q1', 'Q2', 'Total']);
  assert.equal(document.activeElement, button('Sales'));
  const header = button('Sales').closest('[role=columnheader]');
  assert.equal(header.getAttribute('aria-colspan'), '3');
  assert.equal(header.getAttribute('aria-colindex'), '2');
  const rowIndexes = all('[role=row]').map(row => Number(row.getAttribute('aria-rowindex')));
  assert.deepEqual(rowIndexes, [1, 2, 3, 4, 5, 6]);
  assert.equal(document.querySelector('[role=grid]').getAttribute('aria-rowcount'), '6');
});

test('open groups support initial, controlled and saved state', async () => {
  const apiRef = {current: null};
  await mount({columnGroups: [{...columnGroups[0], openByDefault: true}], apiRef});
  const saved = JSON.parse(JSON.stringify(apiRef.current.getState()));
  assert.deepEqual(saved.openColumnGroups, ['sales']);
  await click(button('Sales'));
  assert.equal(button('Sales').getAttribute('aria-expanded'), 'false');
  await act(async () => apiRef.current.restoreState(saved));
  assert.equal(button('Sales').getAttribute('aria-expanded'), 'true');
  assert.throws(() => apiRef.current.restoreState({...saved, openColumnGroups: [1]}), /column groups/);
  await act(async () => root.unmount()); root = null;
  const changes = [];
  await mount({columnGroups, openColumnGroupIds: new Set(), onOpenColumnGroupIdsChange: ids => changes.push([...ids])});
  await click(button('Sales'));
  assert.deepEqual(changes, [['sales']]);
  assert.equal(button('Sales').getAttribute('aria-expanded'), 'false');
});

test('grids without groups keep the version-1 state shape', async () => {
  const apiRef = {current: null};
  await mount({apiRef});
  assert.equal('openColumnGroups' in apiRef.current.getState(), false);
  assert.equal(all('.pg-header-groups').length, 0);
});

test('pinned rows ignore sorting, filtering, paging, selection and export', async () => {
  const apiRef = {current: null};
  const flat = columns.map(column => ({...column, groupShow: undefined}));
  await mount({columns: flat, apiRef, enableRowSelection: true, selectAllMode: 'all', pagination: true, pageSize: 2, showRowNumbers: true,
    sort: [{id: 'name', direction: 'asc'}], query: 'a', renderRowActions: () => h('button', null, 'Act'),
    pinnedTopRows: [{id: 'goal', name: 'Goal', total: 50}], pinnedBottomRows: [{id: 1, name: 'Sum', total: 21}]});
  assert.equal(all('.pg-pinned-top .sg-row').length, 1);
  assert.match(texts('.pg-pinned-bottom .sg-row')[0], /Sum/);
  assert.equal(all('.pg-pinned-rows input, .pg-pinned-rows button').length, 0);
  assert.deepEqual(texts('.sg-viewport .sg-row').map(text => /Ada|Cora/.exec(text)[0]), ['Ada', 'Cora']);
  await click(document.querySelector('.pg-select-all'));
  assert.deepEqual(apiRef.current.getState().selectedIds.sort(), [1, 2, 3]);
  assert.equal(apiRef.current.getDisplayedRowCount(), 2);
  assert.doesNotMatch(apiRef.current.exportCsv(), /Goal|Sum/);
  const indexes = all('.sg-row').map(row => Number(row.getAttribute('aria-rowindex')));
  assert.deepEqual(indexes, [2, 3, 4, 5]);
  assert.equal(document.querySelector('[role=grid]').getAttribute('aria-rowcount'), '5');
});

test('keyboard reaches pinned rows while ranges, paste and edits stay in the body', async () => {
  const ranges = [], pastes = [], clicks = [];
  const editable = [{id: 'name', editable: true}, {id: 'total', editable: true}];
  await mount({columns: editable, cellSelection: true, onCellRangeChange: range => ranges.push(range), onPasteCells: changes => pastes.push(changes), onCellEdit() {},
    onCellClick: event => clicks.push([event.rowId, event.rowPinned]),
    pinnedTopRows: [{id: 'top', name: 'Top', total: 0}], pinnedBottomRows: [{id: 'bottom', name: 'Bottom', total: 0}]});
  assert.equal(all('.sg-cell[tabindex="0"]').length, 1);
  await act(async () => cell('Cora').focus());
  await press(document.activeElement, 'ArrowUp');
  assert.equal(document.activeElement.textContent, 'Top');
  await press(document.activeElement, 'F2');
  assert.equal(all('.pg-editor').length, 0);
  await paste(document.activeElement, 'x\ny');
  assert.equal(pastes.length, 0);
  await press(document.activeElement, 'ArrowDown');
  assert.equal(document.activeElement.textContent, 'Cora');
  await press(document.activeElement, 'ArrowUp', {shiftKey: true});
  assert.equal(document.activeElement.textContent, 'Cora');
  await press(document.activeElement, 'PageDown');
  assert.equal(document.activeElement.textContent, 'Ben');
  await press(document.activeElement, 'PageDown');
  assert.equal(document.activeElement.textContent, 'Bottom');
  await press(document.activeElement, 'Tab');
  await press(document.activeElement, 'Tab', {shiftKey: true});
  assert.equal(document.activeElement.textContent, 'Bottom');
  assert.ok(ranges.every(range => [range.anchor.row, range.focus.row].every(row => row >= 0 && row < 3)));
  await click(cell('Top')); await click(cell('Ada'));
  assert.deepEqual(clicks, [['top', 'top'], [2, undefined]]);
});

test('focus follows a bottom pinned row when the body length changes; empty bodies stay reachable', async () => {
  const pinnedBottomRows = [{id: 'sum', name: 'Sum'}];
  await mount({pinnedBottomRows});
  await act(async () => cell('Sum').focus());
  await mount({pinnedBottomRows, rows: rows.slice(0, 1)});
  assert.equal(document.querySelector('.sg-cell[tabindex="0"]').textContent, 'Sum');
  await mount({pinnedBottomRows, rows});
  assert.equal(document.querySelector('.sg-cell[tabindex="0"]').textContent, 'Sum');
  await mount({pinnedBottomRows, rows: []});
  assert.equal(document.querySelector('.sg-cell[tabindex="0"]').textContent, 'Sum');
});

test('pinned IDs are validated per section', async () => {
  const original = console.error; console.error = () => {};
  try {await assert.rejects(async () => mount({pinnedTopRows: [{id: 1}, {id: 1}]}), /Duplicate row ID/);} finally {console.error = original;}
});

const asyncColumns = validateAsync => [{id: 'name', header: 'Name', editable: true, validate: value => value ? null : 'Required', validateAsync}, {id: 'total', header: 'Total'}];
const openEditor = async text => {
  const target = cell(text);
  await act(async () => target.dispatchEvent(new window.MouseEvent('dblclick', {bubbles: true})));
  return document.querySelector('.pg-editor input');
};

test('async validation shows progress, rejects, then commits once after the local check', async () => {
  const requests = [], edits = [];
  await mount({columns: asyncColumns(value => {const request = deferred(); requests.push({value, ...request}); return request.promise;}), onCellEdit: edit => edits.push(edit.value)});
  const editor = await openEditor('Cora');
  await type(editor, ''); await press(editor, 'Enter');
  assert.equal(requests.length, 0);
  assert.match(document.querySelector('[role=alert]').textContent, /Required/);
  await type(editor, 'Taken'); await press(editor, 'Enter'); await press(editor, 'Enter');
  assert.equal(requests.length, 1);
  assert.equal(document.querySelector('.pg-edit-status').textContent, 'Validating…');
  assert.equal(editor.getAttribute('aria-busy'), 'true');
  await act(async () => requests[0].resolve('Name is taken'));
  assert.match(document.querySelector('[role=alert]').textContent, /taken/);
  await type(editor, 'Free'); await press(editor, 'Enter');
  await act(async () => requests[1].resolve(null));
  assert.deepEqual(edits, ['Free']);
  assert.equal(document.querySelector('.pg-editor'), null);
});

test('changing, cancelling or unmounting aborts async validation and ignores late answers', async () => {
  const requests = [], edits = [];
  const props = {columns: asyncColumns((value, row, {signal}) => {const request = deferred(); requests.push({value, signal, ...request}); return request.promise;}), onCellEdit: edit => edits.push(edit.value)};
  await mount(props);
  let editor = await openEditor('Cora');
  await type(editor, 'One'); await press(editor, 'Enter');
  await type(editor, 'Two');
  assert.equal(requests[0].signal.aborted, true);
  await act(async () => requests[0].resolve(null));
  assert.deepEqual(edits, []);
  await press(editor, 'Enter'); await press(editor, 'Escape');
  assert.equal(requests[1].signal.aborted, true);
  await act(async () => requests[1].resolve(null));
  assert.deepEqual(edits, []);
  editor = await openEditor('Ada');
  await type(editor, 'Three'); await press(editor, 'Enter');
  await act(async () => root.unmount()); root = null;
  assert.equal(requests[2].signal.aborted, true);
});

test('a pending edit is not discarded by opening another cell, and completion does not steal focus', async () => {
  const request = deferred(), edits = [];
  await mount({columns: asyncColumns(() => request.promise), onCellEdit: edit => edits.push(edit.value)});
  const editor = await openEditor('Cora');
  await type(editor, 'Changed');
  const outside = document.getElementById('outside');
  await act(async () => outside.focus());
  await openEditor('Ada');
  assert.equal(all('.pg-editor input').length, 1);
  assert.equal(document.querySelector('.pg-editor input').value, 'Changed');
  await act(async () => outside.focus());
  await act(async () => request.resolve(undefined));
  assert.deepEqual(edits, ['Changed']);
  assert.equal(document.activeElement, outside);
  assert.notEqual(await openEditor('Ada'), null);
});

test('async paste commits atomically, reports failure, and works with history', async () => {
  const errors = [], calls = [];
  const pasteColumns = asyncColumns(async value => {calls.push(value); return value === 'bad' ? 'Rejected by server' : null;});
  let history;
  function App() {
    history = useGridHistory(rows, {columns: pasteColumns, getRowId});
    return h(DataGrid, {rows: history.rows, columns: pasteColumns, getRowId, onPasteCells: history.onPasteCells, onCellEdit: history.onCellEdit, onEditError: error => errors.push(error.message)});
  }
  await render(h(App));
  await act(async () => cell('Cora').focus());
  await paste(document.activeElement, 'good\nbad');
  assert.deepEqual(errors, ['Rejected by server']);
  assert.deepEqual(history.rows.map(row => row.name), ['Cora', 'Ada', 'Ben']);
  await paste(document.activeElement, 'x\ny');
  assert.deepEqual(history.rows.map(row => row.name), ['x', 'y', 'Ben']);
  assert.equal(document.querySelector('[role=grid]').getAttribute('aria-busy'), 'false');
  assert.deepEqual(calls, ['good', 'bad', 'x', 'y']);
  await act(async () => history.undo());
  assert.deepEqual(history.rows.map(row => row.name), ['Cora', 'Ada', 'Ben']);
});

test('async batch checks are bounded and stop after a failure', async () => {
  let active = 0, peak = 0, started = 0;
  const check = async () => {started++; peak = Math.max(peak, ++active); await new Promise(resolve => setTimeout(resolve, 1)); active--; return null;};
  await validateChangesAsync(Array(40).fill(check), new AbortController().signal);
  assert.equal(started, 40); assert.equal(peak, 8);
  started = 0;
  await assert.rejects(validateChangesAsync([async () => 'No', ...Array(40).fill(check)], new AbortController().signal), /No/);
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.ok(started < 10);
});
