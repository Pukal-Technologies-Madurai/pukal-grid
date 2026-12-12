import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom = new JSDOM('<div id="app"></div>', {url: 'http://localhost'});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.navigator ??= dom.window.navigator; // Node 20 has no global navigator, which react-dom reads.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const {default: React, act} = await import('react');
const {createRoot} = await import('react-dom/client');
const {DataGrid, RemoteDataGrid, PivotGrid} = await import('../src/index.js');
const {createBlockDatasource} = await import('../src/datasource.js');
const h = React.createElement;
const getRowId = row => row.id;
const columns = [{id: 'id'}, {id: 'value', editable: true, parse: text => {
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error('Enter a number');
  return value;
}}];
const rows = Array.from({length: 12}, (_, id) => ({id, value: id * 10}));
async function mount(props, Component = DataGrid) {
  const root = createRoot(document.getElementById('app'));
  await act(async () => root.render(h(Component, {rows, columns, getRowId, ...props})));
  return async () => {await act(async () => root.unmount());};
}
const rowElements = () => [...document.querySelectorAll('[role=rowgroup] [role=row]')];
const cell = (row, col) => rowElements()[row].querySelectorAll('[role=gridcell]')[col];
const key = (element, name, options = {}) => element.dispatchEvent(new window.KeyboardEvent('keydown', {key: name, bubbles: true, ...options}));

test('pagination changes displayed rows without mutating data', async () => {
  const unmount = await mount({pagination: true, pageSize: 2});
  assert.equal(rowElements().length, 2);
  assert.equal(cell(0, 0).textContent, '0');
  await act(async () => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'Next').click());
  assert.equal(cell(0, 0).textContent, '2');
  assert.ok(document.querySelector('nav').textContent.includes('Page 2 of 6'));
  assert.equal(rows[0].id, 0);
  await unmount();
});

test('inline edits parse and commit; invalid input stays in editor without a commit', async () => {
  const changes = [], errors = [];
  const unmount = await mount({onCellEdit: value => changes.push(value), onEditError: error => errors.push(error)});
  await act(async () => cell(1, 1).dispatchEvent(new window.MouseEvent('dblclick', {bubbles: true})));
  let input = document.querySelector('.pg-editor input');
  assert.ok(input);
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {setValue.call(input, 'bad'); input.dispatchEvent(new window.Event('input', {bubbles: true}));});
  await act(async () => key(input, 'Enter'));
  assert.equal(changes.length, 0);
  assert.equal(errors.length, 1);
  assert.ok(document.querySelector('[role=alert]').textContent.includes('Enter a number'));
  await act(async () => {setValue.call(input, '45'); input.dispatchEvent(new window.Event('input', {bubbles: true}));});
  await act(async () => key(input, 'Enter'));
  assert.equal(changes[0].value, 45);
  assert.equal(changes[0].id, 1);
  assert.equal(rows[1].value, 10);
  assert.equal(document.querySelector('.pg-editor'), null);
  await unmount();
});

test('roving keyboard focus, rectangular selection and clipboard copy', async () => {
  let text;
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {clipboard: {writeText: async value => {text = value;}}}});
  const unmount = await mount({cellSelection: true});
  await act(async () => cell(0, 0).focus());
  await act(async () => key(cell(0, 0), 'ArrowDown', {shiftKey: true}));
  assert.equal(document.activeElement, cell(1, 0));
  await act(async () => key(cell(1, 0), 'ArrowRight', {shiftKey: true}));
  await act(async () => key(cell(1, 1), 'c', {ctrlKey: true}));
  assert.equal(text, '0\t0\n1\t10');
  assert.equal(document.querySelectorAll('.pg-cell-selected').length, 4);
  await unmount();
});

test('column hide, pin state and keyboard resizing are controlled callbacks', async () => {
  const states = [];
  const unmount = await mount({showToolbar: true, onColumnStateChange: state => states.push(state)});
  await act(async () => key(document.querySelector('[role=separator]'), 'ArrowRight'));
  assert.equal(states.at(-1).find(c => c.id === 'id').width, 170);
  const select = document.querySelector('.pg-column-options select');
  await act(async () => {select.value = 'left'; select.dispatchEvent(new window.Event('change', {bubbles: true}));});
  assert.equal(states.at(-1).find(c => c.id === 'id').pinned, 'left');
  await act(async () => document.querySelector('.pg-column-options input').click());
  assert.equal(document.querySelectorAll('[role=columnheader]').length, 1);
  assert.equal(document.querySelector('[role=columnheader] button').textContent, 'value');
  await unmount();
});

test('group expansion renders aggregate and leaf rows', async () => {
  const unmount = await mount({rows: [{id: 1, group: 'a', value: 2}, {id: 2, group: 'a', value: 3}, {id: 3, group: 'b', value: 4}],
    columns: [{id: 'group'}, {id: 'value'}], groupBy: ['group'], aggregations: {value: 'sum'}});
  assert.equal(document.querySelector('[role=treegrid]').getAttribute('aria-rowcount'), '3');
  assert.equal(cell(0, 1).textContent, '5');
  await act(async () => document.querySelector('.pg-group-toggle').click());
  assert.equal(rowElements().length, 4);
  assert.equal(cell(1, 1).textContent, '2');
  assert.equal(rowElements()[0].getAttribute('aria-expanded'), 'true');
  await unmount();
});

test('tree nodes expand and pivot adapter creates virtualized result columns', async () => {
  let unmount = await mount({rows: [{id: 1, value: 'root', parent: null}, {id: 2, value: 'child', parent: 1}],
    columns: [{id: 'value'}], treeParentId: row => row.parent});
  assert.equal(rowElements().length, 1);
  await act(async () => document.querySelector('.pg-group-toggle').click());
  assert.equal(rowElements().length, 2);
  assert.equal(cell(1, 0).textContent, 'child');
  await unmount();
  unmount = await mount({rows: [{id: 1, region: 'east', year: 2025, value: 5}, {id: 2, region: 'east', year: 2025, value: 7}],
    columns: [{id: 'region'}, {id: 'year'}, {id: 'value'}], rowGroupBy: ['region'], pivotBy: ['year'], values: [{columnId: 'value', aggregation: 'sum'}]}, PivotGrid);
  assert.equal(cell(0, 0).textContent, 'east');
  assert.equal(cell(0, 1).textContent, '12');
  await unmount();
});

test('paste validates the entire batch before one application callback', async () => {
  const changes = [], errors = [];
  const unmount = await mount({onPasteCells: batch => changes.push(batch), onEditError: error => errors.push(error)});
  await act(async () => cell(0, 1).focus());
  const paste = text => {const event = new window.Event('paste', {bubbles: true, cancelable: true}); Object.defineProperty(event, 'clipboardData', {value: {getData: () => text}}); cell(0, 1).dispatchEvent(event);};
  await act(async () => paste('20\nbad'));
  assert.equal(changes.length, 0);
  assert.equal(errors.length, 1);
  await act(async () => paste('20\n30'));
  assert.deepEqual(changes[0].map(change => change.value), [20, 30]);
  assert.equal(rows[0].value, 0);
  await unmount();
});

test('remote grid requests only its window and reloads the same window after query reset', async () => {
  const calls = [];
  const datasource = createBlockDatasource({blockSize: 20, maxBlocks: 4, query: {offset: 0}, load: async ({startRow, endRow, query}) => {
    calls.push(startRow);
    return {rows: Array.from({length: Math.min(100000, endRow) - startRow}, (_, index) => ({id: startRow + index, value: query.offset + startRow + index})), rowCount: 100000};
  }});
  const unmount = await mount({datasource, totalRowCount: 100000}, RemoteDataGrid);
  await act(async () => {await new Promise(resolve => setTimeout(resolve, 0));});
  assert.ok(calls.length <= 2);
  assert.equal(cell(0, 1).textContent, '0');
  assert.ok(rowElements().length <= 25);
  await act(async () => datasource.reset({offset: 100}));
  await act(async () => {await new Promise(resolve => setTimeout(resolve, 0));});
  assert.equal(cell(0, 1).textContent, '100');
  await unmount();
  datasource.dispose();
});

test('remote window stays complete when LRU holds fewer blocks than the viewport', async () => {
  const datasource = createBlockDatasource({blockSize: 1, maxBlocks: 1, maxPending: 64,
    load: async ({startRow}) => ({rows: [{id: startRow, value: startRow}], rowCount: 100})});
  const unmount = await mount({datasource, totalRowCount: 100}, RemoteDataGrid);
  await act(async () => {await new Promise(resolve => setTimeout(resolve, 0));});
  assert.ok(rowElements().length > 10);
  assert.ok(rowElements().every(row => !row.textContent.includes('Loading')));
  await unmount(); datasource.dispose();
});

test('unknown remote extent grows after a full first block and can fetch subsequent blocks', async () => {
  const calls = [];
  const datasource = createBlockDatasource({blockSize: 20, load: async ({startRow, endRow}) => {
    calls.push(startRow);
    return {rows: Array.from({length: endRow - startRow}, (_, i) => ({id: startRow + i, value: startRow + i}))};
  }});
  const unmount = await mount({datasource}, RemoteDataGrid);
  await act(async () => {await new Promise(resolve => setTimeout(resolve, 0));});
  const viewport = document.querySelector('.sg-viewport');
  await act(async () => {viewport.scrollTop = 720; viewport.dispatchEvent(new window.Event('scroll', {bubbles: true}));});
  await act(async () => {await new Promise(resolve => setTimeout(resolve, 0));});
  assert.ok(calls.some(start => start >= 20));
  assert.ok(rowElements().every(row => !row.textContent.includes('Loading')));
  await unmount(); datasource.dispose();
});

test('tree filtering retains ancestors of matching descendants', async () => {
  const unmount = await mount({rows: [{id: 1, value: 'root', parent: null}, {id: 2, value: 'needle', parent: 1}, {id: 3, value: 'other', parent: null}],
    columns: [{id: 'value'}], query: 'needle', treeParentId: row => row.parent, expandedGroupIds: 'all'});
  assert.equal(rowElements().length, 2);
  assert.ok(cell(0, 0).textContent.includes('root'));
  assert.equal(cell(1, 0).textContent, 'needle');
  await unmount();
});

test('disposing a mounted datasource shows an error rather than crashing', async () => {
  const datasource = createBlockDatasource({blockSize: 20, load: async () => ({rows: [{id: 1, value: 3}], rowCount: 1})});
  const unmount = await mount({datasource, totalRowCount: 1}, RemoteDataGrid);
  await act(async () => datasource.dispose());
  assert.ok(document.querySelector('[role=alert]').textContent.includes('disposed'));
  await unmount();
});
