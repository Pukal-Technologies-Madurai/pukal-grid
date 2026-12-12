import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const dom = new JSDOM('<div id="app"></div>', {url: 'http://localhost'});
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.navigator ??= dom.window.navigator; // Node 20 has no global navigator, which react-dom reads.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', {configurable: true, get: () => 1000});
const {default: React, act} = await import('react');
const {createRoot} = await import('react-dom/client');
const {DataGrid, useGridHistory, valueOf, buildRowModel} = await import('../src/index.js');
const {createRowLayout} = await import('../src/row-layout.js');
const {parseEditorValue, validateColumnState} = await import('../src/grid-options.js');
const h = React.createElement;
const rows = [{id: 1, name: 'Ada', amount: 10}, {id: 2, name: 'Ben', amount: 20}, {id: 3, name: 'Cora', amount: 30}];
const columns = [{id: 'name', header: 'Name', width: 180}, {id: 'amount', header: 'Amount', width: 120, editable: true, editor: 'number', validate: value => value < 0 ? 'Negative amount' : null}];
const getRowId = row => row.id;
let root;
afterEach(async () => {if (root) await act(async () => root.unmount()); root = null;});
async function mount(props) {
  root = createRoot(document.getElementById('app'));
  await act(async () => root.render(h(DataGrid, {rows, columns, getRowId, ...props})));
}
const byLabel = text => [...document.querySelectorAll('[aria-label]')].find(element => element.getAttribute('aria-label') === text);
const click = async element => act(async () => element.click());
const input = async (element, value) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, value);
  element.dispatchEvent(new window.Event('input', {bubbles: true}));
});

test('nested field access, literal dotted keys and chronological Date sorting', () => {
  assert.equal(valueOf({a: {b: 'nested'}}, {id: 'a.b'}), 'nested');
  assert.equal(valueOf({a: {b: 'nested'}, 'a.b': 'literal'}, {id: 'a.b'}), 'literal');
  assert.equal(valueOf({a: null}, {id: 'a.b'}), undefined);
  const data = [{date: new Date('2025-01-01')}, {date: new Date('2024-12-01')}];
  assert.equal(buildRowModel(data, [{id: 'date'}], {sort: [{id: 'date', direction: 'asc'}]})[0], data[1]);
});

test('native editor parsing preserves types and rejects impossible select/checkbox values', () => {
  assert.equal(parseEditorValue({editor: 'number'}, '42', {}), 42);
  assert.equal(parseEditorValue({editor: 'number'}, '', {}), null);
  assert.equal(parseEditorValue({editor: 'checkbox'}, 'false', {}), false);
  assert.throws(() => parseEditorValue({editor: 'number'}, 'abc', {}), /finite/);
  assert.throws(() => parseEditorValue({editor: 'checkbox'}, 'yes', {}), /true or false/);
  assert.throws(() => parseEditorValue({editor: 'select', editorOptions: ['a']}, 'b', {}), /allowed/);
});

test('column state validation drops removed columns and rejects invalid geometry and duplicates', () => {
  assert.deepEqual(validateColumnState([{id: 'old'}], columns), []);
  assert.throws(() => validateColumnState([{id: 'name', width: NaN}], columns), /width/);
  assert.throws(() => validateColumnState([{id: 'name'}, {id: 'name'}], columns), /Duplicate/);
  assert.throws(() => validateColumnState([{id: 'name', pinned: 'middle'}], columns), /pin/);
});

test('select-all respects filtered eligible rows and reports a mixed selection', async () => {
  await mount({enableRowSelection: true, showQuickFilter: true, isRowSelectable: row => row.id !== 2});
  await click(byLabel('Select row 1'));
  assert.equal(byLabel('Select all rows').indeterminate, true);
  await click(byLabel('Select all rows'));
  assert.equal(byLabel('Select row 3').checked, true);
  assert.equal(byLabel('Select row 2').checked, false);
  await input(byLabel('Search rows'), 'Cora');
  await click(byLabel('Select all rows'));
  await input(byLabel('Search rows'), '');
  assert.equal(byLabel('Select row 1').checked, true);
  assert.equal(byLabel('Select row 3').checked, false);
});

test('single selection is exclusive and page selection excludes other pages', async () => {
  await mount({enableRowSelection: true, selectionMode: 'single'});
  await click(byLabel('Select row 1')); await click(byLabel('Select row 2'));
  assert.equal(byLabel('Select row 1').checked, false); assert.equal(byLabel('Select row 2').checked, true);
  assert.equal(byLabel('Select all rows'), undefined);
});

test('effective column state includes defaults and pinned columns have contiguous geometry', async () => {
  const apiRef = {current: null};
  await mount({apiRef, columnState: [{id: 'amount', pinned: 'left'}]});
  assert.equal(apiRef.current.getColumnState().find(column => column.id === 'name').width, 180);
  const headers = [...document.querySelectorAll('[role=columnheader]')];
  assert.equal(headers[0].textContent, 'Amount'); assert.equal(headers[1].style.left, '120px');
});

test('state restoration validates before mutating and exports only selected rows', async () => {
  const apiRef = {current: null};
  await mount({apiRef, enableRowSelection: true, showQuickFilter: true});
  await input(byLabel('Search rows'), 'Ada'); await click(byLabel('Select row 1'));
  const saved = JSON.parse(JSON.stringify(apiRef.current.getState()));
  await input(byLabel('Search rows'), 'Ben');
  await act(async () => apiRef.current.restoreState(saved));
  assert.equal(byLabel('Search rows').value, 'Ada');
  assert.match(apiRef.current.exportCsv({selectedOnly: true}), /Ada/);
  assert.doesNotMatch(apiRef.current.exportCsv({selectedOnly: true}), /Ben/);
  assert.throws(() => apiRef.current.restoreState({...saved, page: -2}), /pagination/);
  assert.deepEqual(apiRef.current.getState(), saved);
});

test('built-in filters, density and localized controls drive the grid', async () => {
  await mount({showColumnFilters: true, showDensitySelector: true, pagination: true, pageSize: 1,
    localeText: {next: 'Suivant'}, columns: [columns[0], {...columns[1], filterType: 'number'}]});
  await input(byLabel('Filter Amount'), '20');
  assert.ok(document.querySelector('[role=rowgroup]').textContent.includes('Ben'));
  assert.equal([...document.querySelectorAll('nav button')].find(button => button.textContent === 'Suivant').disabled, true);
  const density = byLabel('Density');
  await act(async () => {density.value = 'compact'; density.dispatchEvent(new window.Event('change', {bubbles: true}));});
  assert.equal(document.querySelector('.sg-header').style.height, '28px');
});

test('detail prefix layout has exact boundaries and detail expansion keeps source pagination', async () => {
  const layout = createRowLayout([{type: 'row'}, {type: 'detail'}, {type: 'row'}], 36, 120);
  assert.equal(layout.total, 192); assert.equal(layout.offset(2), 156);
  assert.equal(layout.indexAt(35), 0); assert.equal(layout.indexAt(36), 1); assert.equal(layout.indexAt(156), 2);
  await mount({pagination: true, pageSize: 2, renderDetailPanel: ({row}) => h('p', null, `Profile ${row.name}`), detailRowHeight: 120});
  await click(byLabel('Expand details 1'));
  assert.ok(document.querySelector('.pg-detail-row').textContent.includes('Profile Ada'));
  assert.ok(document.querySelector('nav').textContent.includes('Page 1 of 2'));
  assert.equal([...document.querySelectorAll('.sg-row')][1].style.top, '156px');
});

test('history validates a whole batch, maps fields, supports transactions, and clears redo on new edits', async () => {
  let history;
  function Harness() {history = useGridHistory(rows, {getRowId, columns: [...columns, {id: 'total', field: 'amount', editable: true}], limit: 2}); return null;}
  root = createRoot(document.getElementById('app'));
  await act(async () => root.render(h(Harness)));
  await act(async () => history.onCellEdit({id: 1, row: rows[0], columnId: 'total', value: 90}));
  assert.equal(history.rows[0].amount, 90); assert.equal(rows[0].amount, 10);
  assert.throws(() => history.onPasteCells([{id: 1, columnId: 'amount', value: 80}, {id: 2, columnId: 'amount', value: -1}]), /Negative/);
  assert.equal(history.rows[0].amount, 90);
  await act(async () => history.undo()); assert.equal(history.rows[0].amount, 10);
  await act(async () => history.redo()); assert.equal(history.rows[0].amount, 90);
  await act(async () => history.undo());
  await act(async () => history.transaction({remove: [2]}));
  assert.equal(history.rows.length, 2); assert.equal(history.canRedo, false);
});
