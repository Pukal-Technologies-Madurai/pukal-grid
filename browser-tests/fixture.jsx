import React, {useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {DataGrid, useGridHistory} from '../src/index.js';
import '../src/style.css';

const rows = Array.from({length: 120}, (_, id) => ({id: id + 1, name: `Person ${String(id + 1).padStart(3, '0')}`, team: id % 2 ? 'Engineering' : 'Design', amount: (id + 1) * 10}));
const getRowId = row => row.id;
const columns = [
  {id: 'name', header: 'Name', width: 220, pinned: 'left'},
  {id: 'team', header: 'Team', width: 200, filterType: 'select', filterOptions: ['Design', 'Engineering'], editable: true, editor: 'select', editorOptions: ['Design', 'Engineering']},
  {id: 'amount', header: 'Amount', width: 180, filterType: 'number', editable: true, editor: 'number', validate: value => value == null || value < 0 ? 'Must be nonnegative' : null},
];
const detail = ({row}) => <div><h2>Profile {row.id}</h2><p>{row.name}, {row.team}</p><button onClick={event => {event.currentTarget.textContent = 'Action completed';}}>Detail action</button></div>;

const layoutRows = Array.from({length: 200}, (_, index) => ({id: index + 1, name: `Account ${index + 1}`, region: index % 2 ? 'North' : 'South', q1: index, q2: index * 2, q3: index * 3, total: index * 6}));
const layoutColumns = [
  {id: 'name', header: 'Account', width: 200, pinned: 'left', editable: true, validate: value => value ? null : 'Required',
    validateAsync: value => new Promise(resolve => setTimeout(() => resolve(value === 'taken' ? 'Already taken' : null), 250))},
  {id: 'region', header: 'Region', width: 260},
  ...['q1', 'q2', 'q3'].map(id => ({id, header: id.toUpperCase(), width: 200, groupShow: 'open'})),
  {id: 'total', header: 'Year', width: 260},
];
const layoutGroups = [{id: 'identity', header: 'Identity', children: ['name', 'region']}, {id: 'sales', header: 'Sales', children: ['q1', 'q2', 'q3', 'total']}];
const layoutTop = [{id: 'target', name: 'Target', region: '', q1: 1, q2: 2, q3: 3, total: 6}];
const layoutBottom = [{id: 'sum', name: 'Sum', region: '', q1: 10, q2: 20, q3: 30, total: 60}];

function LayoutGrid({theme}) {
  const history = useGridHistory(layoutRows, {getRowId, columns: layoutColumns});
  return <DataGrid rows={history.rows} columns={layoutColumns} getRowId={getRowId} height={480} ariaLabel="Layout grid" theme={theme}
    columnGroups={layoutGroups} pinnedTopRows={layoutTop} pinnedBottomRows={layoutBottom} onCellEdit={history.onCellEdit} showColumnFilters />;
}

const statusOptions = [{value: 0, label: 'Disabled'}, {value: 1, label: 'ERP'}, {value: 2, label: 'TaskApp'}];
const menuRows = Array.from({length: 24}, (_, index) => {
  const id = index + 1, depth = index % 4;
  return {id, parent: depth ? id - 1 : null, name: `Menu ${id}`, status: index % 3, due: '2026-01-01'};
});
// A custom editor whose popup lives outside the grid, like most date pickers.
function PopupEditor({value, onChange, onCommit}) {
  const [open, setOpen] = useState(false);
  return <><input aria-label="Due date" autoFocus value={value} onChange={event => onChange(event.target.value)} onFocus={() => setOpen(true)} />
    {open && createPortal(<div className="fixture-popup"><button onClick={() => {onChange('2026-02-02'); onCommit();}}>Pick 2 February</button></div>, document.body)}</>;
}
const menuColumns = [
  {id: 'name', header: 'Menu', width: 260, editable: true, validate: value => String(value).length < 3 ? 'Use at least 3 characters' : null},
  {id: 'status', header: 'Status', width: 160, editable: true, editor: 'select', editorOptions: statusOptions, filterType: 'select', filterOptions: statusOptions,
    format: value => statusOptions[value].label},
  {id: 'due', header: 'Due', width: 160, editable: true, renderEditor: props => <PopupEditor {...props} />},
];
const menuParent = row => row.parent;
function MenuGrid() {
  const history = useGridHistory(menuRows, {getRowId, columns: menuColumns});
  return <DataGrid rows={history.rows} columns={menuColumns} getRowId={getRowId} treeParentId={menuParent} height={320} ariaLabel="Menu grid"
    showToolbar showQuickFilter showColumnFilters onCellEdit={history.onCellEdit} />;
}

function App() {
  const history = useGridHistory(rows, {getRowId, columns});
  const api = useRef(null);
  const [snapshot, setSnapshot] = useState(null);
  const [theme, setTheme] = useState('light');
  const [mode, setMode] = useState('controls');
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const largeRows = useMemo(() => mode === 'scale' ? Array.from({length: 100000}, (_, id) => ({id: id + 1, name: `Record ${id + 1}`, team: 'Engineering', amount: 100000 - id})) : [], [mode]);
  return <main><h1>React Tablio release validation</h1>
    <nav aria-label="Fixture controls">
      <label>Example <select value={mode} onChange={event => {setMode(event.target.value); setQuery('');}}><option value="controls">Controls</option><option value="details">Details</option><option value="scale">100k rows</option><option value="layout">Layout</option><option value="menu">Menu</option></select></label>
      <button onClick={history.undo} disabled={!history.canUndo}>Undo</button><button onClick={history.redo} disabled={!history.canRedo}>Redo</button>
      <button onClick={() => setSnapshot(JSON.parse(JSON.stringify(api.current.getState())))}>Save view</button>
      <button disabled={!snapshot} onClick={() => api.current.restoreState(snapshot)}>Restore view</button>
      <button onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}>Toggle theme</button>
      <button onClick={() => api.current.autoSizeColumns()}>Auto size</button>
      <button onClick={() => api.current.scrollToRow(99999)}>Last record</button>
    </nav>
    {mode === 'layout' ? <LayoutGrid theme={theme} /> : mode === 'menu' ? <MenuGrid /> : <DataGrid key={mode} rows={mode === 'scale' ? largeRows : history.rows} columns={columns} getRowId={getRowId}
      apiRef={api} height={580} ariaLabel="Release grid" showToolbar showQuickFilter query={query} onQueryChange={setQuery}
      showColumnFilters={mode !== 'scale'} enableRowSelection showDensitySelector enableFullscreen theme={theme}
      pagination={mode !== 'scale'} pageSizeOptions={mode !== 'scale' ? [5, 10, 25] : undefined} initialState={{pageSize: 5}}
      onCellEdit={history.onCellEdit} onPasteCells={history.onPasteCells} cellSelection
      renderDetailPanel={mode === 'details' ? detail : undefined} detailRowHeight={160}
      renderRowActions={mode === 'details' ? ({row}) => <button onClick={() => setMessage(`Reviewed ${row.id}`)}>Review {row.id}</button> : undefined} />}
    <p role="status">{message}</p>
  </main>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
