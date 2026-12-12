import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const dom = new JSDOM('<button id="outside">Outside</button><div id="app"></div><div id="portal"></div>', {url: 'http://localhost', pretendToBeVisual: true});
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.navigator ??= dom.window.navigator; // Node 20 has no global navigator, which react-dom reads.
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', {configurable: true, get: () => 1000});
const {default: React, act} = await import('react');
const {createPortal} = await import('react-dom');
const {createRoot} = await import('react-dom/client');
const {DataGrid} = await import('../src/index.js');
const {migrateGridState, parseEditorValue} = await import('../src/grid-options.js');
const h = React.createElement;
const getRowId = row => row.id;
const treeParentId = row => row.parent;
const menus = [
  {id: 1, parent: null, name: 'Sales', order: 2, status: 1}, {id: 2, parent: 1, name: 'Orders', order: 2, status: 1},
  {id: 3, parent: 1, name: 'Invoices', order: 1, status: 2}, {id: 4, parent: 3, name: 'Create', order: 1, status: 0},
  {id: 5, parent: null, name: 'Admin', order: 1, status: 1},
];
const statusOptions = [{value: 0, label: 'Disabled'}, {value: 1, label: 'ERP'}, {value: 2, label: 'TaskApp'}];
const menuColumns = [
  {id: 'name', header: 'Menu', editable: true},
  {id: 'order', header: 'Order', editable: true, editor: 'number'},
  {id: 'status', header: 'Status', editable: true, editor: 'select', editorOptions: statusOptions, filterType: 'select', filterOptions: statusOptions},
];
let root;
afterEach(async () => {if (root) await act(async () => root.unmount()); root = null;});
const mount = async props => {
  root ??= createRoot(document.getElementById('app'));
  await act(async () => root.render(h(DataGrid, {rows: menus, columns: menuColumns, getRowId, treeParentId, onCellEdit() {}, ...props})));
};
const all = selector => [...document.querySelectorAll(selector)];
const cell = (row, col = 0) => all('.sg-viewport .sg-row')[row].querySelectorAll('.sg-cell')[col];
const names = () => all('.sg-viewport .sg-row').map(row => row.querySelector('.sg-cell').textContent.replace(/[▸▾]/, '').trim());
const fire = (element, event) => act(async () => element.dispatchEvent(event));
const press = (element, key, init = {}) => fire(element, new window.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true, ...init}));
const focus = element => act(async () => element.focus());
const doubleClick = element => fire(element, new window.MouseEvent('dblclick', {bubbles: true}));
const setValue = (element, value) => act(async () => {
  const type = element.tagName === 'SELECT' ? window.HTMLSelectElement : window.HTMLInputElement;
  Object.getOwnPropertyDescriptor(type.prototype, 'value').set.call(element, value);
  element.dispatchEvent(new window.Event(element.tagName === 'SELECT' ? 'change' : 'input', {bubbles: true}));
});
const tick = () => act(async () => new Promise(resolve => setTimeout(resolve, 5)));

test('every tree level is indented and parents keep custom rendering', async () => {
  const columns = [{...menuColumns[0], render: ({value}) => h('strong', null, value)}, ...menuColumns.slice(1)];
  await mount({columns, expandedGroupIds: 'all'});
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Create', 'Admin']);
  const indent = row => parseInt(cell(row).querySelector('.pg-tree-cell').style.paddingLeft, 10);
  assert.ok(indent(1) > indent(0));
  assert.equal(indent(1), indent(2));
  assert.ok(indent(3) > indent(2));
  assert.equal(all('.sg-viewport strong').length, 5);
  assert.equal(all('.pg-group-toggle').length, 2);
  assert.equal(all('.pg-group-toggle')[0].getAttribute('aria-label'), 'Collapse row');
});

test('a parent name can be edited without losing its toggle', async () => {
  const edits = [];
  await mount({onCellEdit: edit => edits.push([edit.id, edit.value])});
  await doubleClick(cell(0).querySelector('.pg-tree-content'));
  const editor = document.querySelector('.pg-editor input');
  assert.equal(editor.value, 'Sales');
  assert.ok(cell(0).querySelector('.pg-group-toggle'));
  await setValue(editor, 'Selling'); await press(editor, 'Enter');
  assert.deepEqual(edits, [[1, 'Selling']]);
});

test('arrow keys open, close and climb the tree from the first column only', async () => {
  await mount();
  await focus(cell(0));
  await press(document.activeElement, 'ArrowRight');
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Admin']);
  assert.equal(document.activeElement, cell(0));
  await press(document.activeElement, 'ArrowDown');
  await press(document.activeElement, 'ArrowDown');
  await press(document.activeElement, 'ArrowRight');
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Create', 'Admin']);
  await press(document.activeElement, 'ArrowDown');
  await press(document.activeElement, 'ArrowLeft');
  assert.equal(document.activeElement, cell(2));
  await press(document.activeElement, 'ArrowRight');
  assert.equal(document.activeElement, cell(2, 1));
  await press(document.activeElement, 'ArrowLeft');
  await press(document.activeElement, 'ArrowLeft');
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Admin']);
  assert.ok(all('.pg-group-toggle').every(toggle => toggle.tabIndex === -1));
});

test('filtering a tree keeps siblings in sort order', async () => {
  await mount({sort: [{id: 'order', direction: 'asc'}], expandedGroupIds: 'all'});
  assert.deepEqual(names(), ['Admin', 'Sales', 'Invoices', 'Create', 'Orders']);
  await mount({sort: [{id: 'order', direction: 'asc'}], expandedGroupIds: 'all', query: 'r', columns: menuColumns.slice(0, 2)});
  assert.deepEqual(names(), ['Sales', 'Invoices', 'Create', 'Orders']);
});

test('searching a closed tree reveals matches and leaves the saved open rows alone', async () => {
  const changes = [], ref = React.createRef();
  const props = {apiRef: ref, showQuickFilter: true, onExpandedGroupIdsChange: ids => changes.push([...ids])};
  await mount(props);
  assert.deepEqual(names(), ['Sales', 'Admin']);
  await mount({...props, query: 'create'});
  assert.deepEqual(names(), ['Sales', 'Invoices', 'Create']);
  await act(async () => all('.pg-tree-toggle')[1].click());
  assert.deepEqual(names(), ['Sales', 'Invoices']);
  assert.deepEqual(ref.current.getState().expandedRowIds, []);
  await mount({...props, query: 'creat'});
  assert.deepEqual(names(), ['Sales', 'Invoices', 'Create']);
  await mount(props);
  assert.deepEqual(names(), ['Sales', 'Admin']);
  assert.deepEqual(changes, []);
  await mount({...props, expandedGroupIds: 'all', query: 'create'});
  assert.deepEqual(ref.current.getState().expandedRowIds.sort(), [1, 3]);
});

test('rows report a selection state only when they can be selected', async () => {
  const states = () => all('.sg-viewport .sg-row').map(row => row.getAttribute('aria-selected'));
  await mount();
  assert.deepEqual(states(), [null, null]);
  await mount({selectedIds: new Set([1])});
  assert.deepEqual(states(), ['true', 'false']);
  await mount({selectedIds: undefined, enableRowSelection: true});
  assert.deepEqual(states(), ['false', 'false']);
});

test('quick search matches the label on screen, not the stored value', async () => {
  await mount({query: 'taskapp'});
  assert.deepEqual(names(), ['Sales', 'Invoices']);
  await mount({query: '2', columns: menuColumns.filter(column => column.id !== 'order')});
  assert.deepEqual(names(), []);
  await mount({query: 'urgent', columns: [{id: 'name', searchText: row => row.id === 5 ? 'Urgent' : ''}]});
  assert.deepEqual(names(), ['Admin']);
});

test('labelled options show labels, keep numeric values, and accept labels on paste', async () => {
  const edits = [], pastes = [];
  await mount({treeParentId: undefined, showColumnFilters: true, onCellEdit: edit => edits.push(edit.value), onPasteCells: changes => pastes.push(changes.map(change => change.value))});
  await doubleClick(cell(0, 2));
  const editor = document.querySelector('.pg-editor select');
  assert.deepEqual([...editor.options].map(option => option.textContent), ['Disabled', 'ERP', 'TaskApp']);
  assert.equal(editor.value, '1');
  await setValue(editor, '0'); await press(editor, 'Enter');
  assert.deepEqual(edits, [0]);
  await focus(cell(0, 2));
  const event = new window.Event('paste', {bubbles: true, cancelable: true});
  event.clipboardData = {getData: () => 'TaskApp\n0'};
  await fire(cell(0, 2), event);
  assert.deepEqual(pastes, [[2, 0]]);
  const filter = document.querySelector('[aria-label="Filter Status"]');
  assert.deepEqual([...filter.options].map(option => option.textContent), ['All', 'Disabled', 'ERP', 'TaskApp']);
  await setValue(filter, '0');
  assert.deepEqual(names(), ['Create']);
  assert.throws(() => parseEditorValue({editor: 'select', editorOptions: statusOptions}, 'Nope', {}), /allowed/);
  assert.equal(parseEditorValue({editor: 'select', editorOptions: ['1', '2']}, '2', {}), '2');
});

test('open tree rows and details survive a saved view, and version-1 snapshots migrate', async () => {
  const apiRef = {current: null};
  await mount({apiRef, initialState: {expandedRowIds: [1, 3]}});
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Create', 'Admin']);
  const saved = JSON.parse(JSON.stringify(apiRef.current.getState()));
  assert.equal(saved.version, 2);
  assert.deepEqual(saved.expandedRowIds, [1, 3]);
  await press(cell(0), 'ArrowLeft');
  assert.deepEqual(names(), ['Sales', 'Admin']);
  await act(async () => apiRef.current.restoreState(saved));
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Create', 'Admin']);
  assert.throws(() => apiRef.current.restoreState({...saved, expandedRowIds: [{}]}), /expanded/);
  assert.throws(() => apiRef.current.restoreState({...saved, version: 3}), /version/);

  // Captured by running the grid at commit d9d0ec1.
  const v1 = JSON.parse(readFileSync(new URL('./fixtures/state-v1.json', import.meta.url), 'utf8'));
  const before = structuredClone(v1), migrated = migrateGridState(v1);
  assert.deepEqual(v1, before);
  assert.equal(migrated.version, 2);
  assert.equal('expandedRowIds' in migrated, false);
  await act(async () => root.unmount()); root = null;
  await mount({apiRef, treeParentId: undefined, enableRowSelection: true, rows: [{id: 1, name: 'Cora', team: 'A'}, {id: 2, name: 'Ada', team: 'B'}, {id: 3, name: 'Ben', team: 'A'}],
    columns: [{id: 'name'}, {id: 'team'}], columnGroups: [{id: 'g', children: ['name', 'team']}]});
  await act(async () => apiRef.current.restoreState(v1));
  const restored = apiRef.current.getState();
  for (const key of Object.keys(v1).filter(key => key !== 'version')) assert.deepEqual(restored[key], v1[key], key);
});

test('restoring a version-1 snapshot leaves open rows alone', async () => {
  const apiRef = {current: null};
  await mount({apiRef, initialState: {expandedRowIds: [1]}});
  const {expandedRowIds, expandedDetailIds, ...rest} = apiRef.current.getState();
  await act(async () => apiRef.current.restoreState({...rest, version: 1}));
  assert.deepEqual(names(), ['Sales', 'Orders', 'Invoices', 'Admin']);
});

// A popup editor: the field sits in the cell and its choices render in a portal.
function PopupEditor({value, onChange, onCommit}) {
  return h(React.Fragment, null,
    h('input', {'aria-label': 'Popup field', autoFocus: true, value, onChange: event => onChange(event.target.value)}),
    createPortal(h('div', {className: 'popup'}, h('button', {type: 'button', onClick: () => {onChange('Picked'); onCommit();}}, 'Pick'), h('div', {tabIndex: -1, className: 'day'}, 'Day')), document.getElementById('portal')));
}

test('custom editors commit when focus leaves them, but not when it enters their popup', async () => {
  const edits = [], rowClicks = [];
  const columns = [{id: 'name', editable: true, renderEditor: props => h(PopupEditor, props)}];
  await mount({columns, treeParentId: undefined, onCellEdit: edit => edits.push(edit.value), onRowClick: event => rowClicks.push(event.rowId)});
  await doubleClick(cell(0));
  const field = document.querySelector('[aria-label="Popup field"]');
  await setValue(field, 'Typed');
  await focus(document.querySelector('.day')); await tick();
  assert.deepEqual(edits, []);
  await press(document.querySelector('.day'), 'ArrowDown');
  assert.equal(document.activeElement, document.querySelector('.day'));
  await focus(document.getElementById('outside')); await tick();
  assert.deepEqual(edits, ['Typed']);
  assert.equal(document.activeElement, document.getElementById('outside'));
  await doubleClick(cell(1));
  await act(async () => document.querySelector('.popup button').click());
  assert.deepEqual(edits, ['Typed', 'Picked']);
  assert.deepEqual(rowClicks, []);
  await doubleClick(cell(2));
  await press(document.querySelector('.day'), 'Escape');
  assert.equal(document.querySelector('.popup'), null);
  assert.equal(document.activeElement, cell(2));
  assert.equal(edits.length, 2);
});

test('the column header is one Tab stop with arrow navigation, sorting and resizing', async () => {
  const states = [];
  const columns = [menuColumns[0], {...menuColumns[1], sortable: false}, menuColumns[2]];
  await mount({columns, treeParentId: undefined, onColumnStateChange: state => states.push(state)});
  const stops = () => all('.sg-header button, .sg-header [role=separator]').filter(element => element.tabIndex === 0);
  assert.deepEqual(stops().map(element => element.textContent), ['Menu']);
  await focus(stops()[0]);
  await press(document.activeElement, 'ArrowRight');
  assert.equal(document.activeElement.textContent, 'Order');
  assert.equal(document.activeElement.getAttribute('aria-disabled'), 'true');
  await act(async () => document.activeElement.click());
  assert.deepEqual(all('[aria-sort=ascending]').length, 0);
  await press(document.activeElement, 'End');
  assert.equal(document.activeElement.textContent, 'Status');
  assert.equal(stops().length, 1);
  await press(document.activeElement, 'ArrowRight', {shiftKey: true});
  assert.equal(states.at(-1).find(state => state.id === 'status').width, 170);
  assert.equal(document.activeElement.textContent, 'Status');
  await press(document.activeElement, 'ArrowDown');
  assert.equal(document.activeElement, cell(0, 2));
});

test('a body cell stays reachable with Tab after its focused row scrolls away', async () => {
  await mount({treeParentId: undefined, rows: Array.from({length: 500}, (_, id) => ({id, name: `Row ${id}`}))});
  await focus(cell(0));
  const viewport = document.querySelector('.sg-viewport');
  await act(async () => {viewport.scrollTop = 9000; viewport.dispatchEvent(new window.Event('scroll'));});
  assert.equal(all('.sg-viewport .sg-cell[tabindex="0"]').length, 1);
});

const pointer = (element, type, clientX, init = {}) => act(async () => {
  const event = new window.MouseEvent(type, {bubbles: true, cancelable: true, clientX, clientY: 5, button: 0, ...init});
  Object.defineProperty(event, 'pointerId', {value: 1});
  element.dispatchEvent(event);
});

test('pointer dragging reorders headers in both directions without sorting', async () => {
  const order = () => all('.sg-header [role=columnheader]').map(element => element.getAttribute('aria-label'));
  await mount({treeParentId: undefined});
  const header = label => all('.sg-header [role=columnheader]').find(element => element.getAttribute('aria-label') === label);
  const drag = async (source, target) => {
    const button = header(source).querySelector('button');
    document.elementFromPoint = () => header(target);
    await pointer(button, 'pointerdown', 10); await pointer(window, 'pointermove', 200);
    // Browsers dispatch the click in the same task as pointerup.
    await act(async () => {
      const up = new window.MouseEvent('pointerup', {clientX: 200});
      Object.defineProperty(up, 'pointerId', {value: 1});
      window.dispatchEvent(up); button.click();
    });
    await tick();
  };
  await drag('Menu', 'Order');
  assert.deepEqual(order(), ['Order', 'Menu', 'Status']);
  await drag('Status', 'Order');
  assert.deepEqual(order(), ['Status', 'Order', 'Menu']);
  assert.equal(all('[aria-sort=ascending]').length, 0);
  // A small movement is still a click, and a cancelled touch changes nothing.
  const button = header('Order').querySelector('button');
  await pointer(button, 'pointerdown', 10); await pointer(window, 'pointermove', 12); await pointer(window, 'pointerup', 12);
  await act(async () => button.click());
  assert.equal(all('[aria-sort=ascending]').length, 1);
  document.elementFromPoint = () => header('Menu');
  await pointer(button, 'pointerdown', 10); await pointer(window, 'pointermove', 200); await pointer(window, 'pointercancel', 200);
  assert.deepEqual(order(), ['Status', 'Order', 'Menu']);
  delete document.elementFromPoint;
});
