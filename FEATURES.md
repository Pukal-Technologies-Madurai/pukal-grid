# Feature contracts and release readiness

This beta implements **47 of 64 tracked contracts (73.4%)** in [feature-coverage.json](feature-coverage.json). Four contracts are partial and 13 are missing. Partial features receive zero credit. The denominator is a provisional product checklist inspired by the public AG Grid and Material React Table documentation, not an exhaustive or weighted AG Grid comparison. Feature presence does not establish quality, compatibility or performance parity.

The package uses its own API and implementation. The inventory records evidence files and scope limits. [RESEARCH.md](RESEARCH.md) records checks executed on this checkout. The [docs/](docs/) app has 20 live examples and a feature coverage page; each View code tab imports the source used by the running demo.

## Built-in controls

```tsx
<DataGrid rows={rows} columns={columns} getRowId={row => row.id}
  height={560} showToolbar showQuickFilter showColumnFilters
  enableRowSelection selectionMode="multiple" selectAllMode="filtered"
  pagination pageSizeOptions={[10, 25, 50]}
  initialState={{pageSize: 10, density: 'comfortable'}}
  showDensitySelector enableFullscreen theme="dark"
  localeText={{search: 'Search invoices', noRows: 'No invoices'}}
/>
```

Use stable column definitions and callbacks in production. `showQuickFilter` requires the toolbar; `showColumnFilters` adds a filter row independently. Column options include `filterable`, `filterType` (`text`, `number`, `date`, `select`) and `filterOptions`. Number inputs match equal numeric values; date inputs match dates; select inputs use configured values; text inputs use contains. `filterOptions` and `editorOptions` accept plain values or `{value, label}`. Quick search matches those labels instead of the stored value; set `searchText: row => string` on a column to choose the searched text yourself. The headless compound filter API supports richer operators. Supplying `columnFilters` or `query` makes that state controlled: implement the corresponding change callback.

Selection defaults to multiple eligible rows. `selectAllMode` accepts `all`, `filtered` or `page`; mixed selections expose an indeterminate checkbox. Selection is stored by stable ID across pages. Remote mode does not offer select-all across unloaded rows. `selectedIds` makes selection controlled; use `onSelectionChange` to commit updates.

Density presets are compact (28px), comfortable (36px) and spacious (48px). An explicit `rowHeight` takes precedence. Full screen is CSS full-viewport mode with Escape exit. The host should avoid transformed/contained ancestors that establish fixed-position containing blocks. Interface string overrides are supported; bundled translations and right-to-left layout are not.

## Editing and history

```tsx
import {DataGrid, useGridHistory} from '@tablio/react';

const columns = [
  {id: 'name', editable: true},
  {id: 'amount', editable: true, editor: 'number',
    validate: value => Number(value) >= 0 ? null : 'Amount must be nonnegative'},
  {id: 'status', editable: true, editor: 'select', editorOptions: ['Open', 'Paid']},
];
const getRowId = row => row.id;

function Invoices({initialRows}) {
  const history = useGridHistory(initialRows, {columns, getRowId, limit: 50});
  return <DataGrid rows={history.rows} columns={columns} getRowId={getRowId}
    onCellEdit={history.onCellEdit} onPasteCells={history.onPasteCells}
    cellSelection showToolbar renderToolbar={() => <>
      <button onClick={history.undo} disabled={!history.canUndo}>Undo</button>
      <button onClick={history.redo} disabled={!history.canRedo}>Redo</button>
    </>} />;
}
```

Native editors support text, number, date, select and checkbox. `editable` may be a row predicate. `parse` overrides default parsing; `validate` is synchronous and `validateAsync` runs after it. Date editors return an ISO date string; use `parse` if your application stores another representation. Paste parses and validates the entire batch before its callback and is bounded to 10,000 lines and 10 MB of text. Server authorization/persistence remains application-owned.

`useGridHistory` retains immutable row-array snapshots up to `limit`, not a persistent indexed database. It provides `transaction({add, update, remove})`, `reset(rows)`, edit and paste handlers. New edits clear redo. `initialRows` is initial-only; call `reset` when replacing the dataset. Columns whose IDs differ from fields use `field`; nested writes require a pure immutable `valueSetter`, for example `({row, value}) => ({...row, customer: {...row.customer, name: value}})`. Setters must preserve row identity and must not mutate rows. History memory depends on retained rows and edits.

### Labelled options and custom editors

```tsx
const apps = [{value: 0, label: 'Disabled'}, {value: 1, label: 'ERP'}];

{id: 'app', editable: true, editor: 'select', editorOptions: apps, filterType: 'select', filterOptions: apps,
  format: value => apps.find(app => app.value === value)?.label}

{id: 'due', editable: true, renderEditor: ({value, onChange, onCommit}) =>
  <MyDatePicker value={value} onChange={onChange} onSelect={onCommit} />}
```

A select edit returns the option's own value, so numbers stay numbers. Paste accepts either the value or the label. Cells do not show labels automatically; use `format` or `render`.

`renderEditor` receives `row`, `value`, `error`, `validating`, `onChange`, `onCommit` and `onCancel`. `onChange` followed by `onCommit` in the same event saves the new value. Leaving the editor saves it, and popups rendered through a React portal count as part of the editor. Escape cancels, unless your editor calls `preventDefault` to use Escape for its own popup. Your editor decides what Enter does. An editor that adds its popup to the page without a React portal must call `onCommit` itself.

### Asynchronous validation

```tsx
{id: 'code', editable: true,
  validate: value => value ? null : 'Code is required',
  validateAsync: async (value, row, {signal}) => {
    const response = await fetch(`/codes/${encodeURIComponent(String(value))}`, {signal});
    return response.ok ? null : 'Code is already used';
  }}
```

Resolve to a message, or reject, to keep the editor open with an error. Changing the value, pressing Escape or unmounting aborts the signal, and late answers are ignored. While a check is pending, the grid does not open another editor, so the pending value is not lost. Paste runs asynchronous checks with at most eight in flight, stops at the first failure and commits all changes or none. `useGridHistory` repeats only the synchronous `validate` check, so calls made directly to its handlers skip `validateAsync`.

## Detail panels and actions

```tsx
<DataGrid {...props} showRowNumbers
  renderDetailPanel={({row}) => <OrderDetails order={row} />}
  detailRowHeight={180}
  renderRowActions={({row}) => <button onClick={() => review(row)}>Review</button>}
/>
```

Details are virtualized client panels with a fixed `detailRowHeight`. Expanded details do not consume pagination slots. Control expansion with `expandedDetailIds` and `onExpandedDetailIdsChange`. Large panel contents scroll within their region. This is not a remote nested-grid loading model or automatic variable-height measurement. Nested buttons handle their own keyboard events. `onRowClick`, `onCellClick` and `onCellContextMenu` expose row/column identity and the event.

## Column groups and pinned rows

```tsx
const columns = [
  {id: 'region', header: 'Region', pinned: 'left'},
  {id: 'q1', header: 'Q1', groupShow: 'open'},
  {id: 'q2', header: 'Q2', groupShow: 'open'},
  {id: 'year', header: 'Full year'},
];
const columnGroups = [{id: 'revenue', header: 'Revenue', children: ['q1', 'q2', 'year']}];

<DataGrid rows={rows} columns={columns} getRowId={getRowId} columnGroups={columnGroups}
  pinnedTopRows={targets} pinnedBottomRows={totals} />
```

`columnGroups` refers to column IDs, so `columns` stays flat. Groups can be nested, and a column can belong to one group. `groupShow` shows a column or nested group only while its parent is open or closed. A group gets a toggle only when both states leave a column visible. Pinning or moving a column away from its neighbors splits the group header. Set `openByDefault` for the initial state, or control it with `openColumnGroupIds` and `onOpenColumnGroupIdsChange`. Keep `columnGroups` stable between renders, as with `columns`. Columns hidden by a closed group are left out of CSV export. Group dragging, group resizing, locked-together children and group headers in CSV are not supported.

Pinned rows are supplied by your application and are read-only. They are excluded from sorting, filtering, grouping, paging, selection and export, and keyboard navigation can reach them. Row and cell events, and `render`, receive `rowPinned` (`'top'` or `'bottom'`) for these rows. IDs must be unique within each section. Pinned rows are not virtualized and reduce the body height, so use only a few.

## State and columns

`apiRef.current.getState()` returns version 2 state containing effective columns, sort, query, column filters, page, page size, density and selected IDs, plus open column groups, open tree or group rows and open detail panels when the grid has them. `restoreState(snapshot)` also accepts version 1 snapshots and leaves currently open rows alone for them. It validates the whole snapshot before applying it; unknown column IDs are ignored. Controlled values emit their change callbacks and must be committed by the parent. `initialState` seeds uncontrolled values only. Persistence/storage is application-owned; catch JSON parsing and restore errors when loading external data.

Snapshots exclude data, executable callbacks, typed external filter expressions, cell ranges and scroll position. `getColumnState()` includes resolved width/order/visibility/pinning defaults; `setColumnState` rejects malformed widths and duplicate IDs. `autoSizeColumns(ids?, sampleSize?)` measures text from up to 1,000 rows and respects min/max widths. It does not measure custom renderer geometry. `exportCsv({selectedOnly: true})` exports selected client rows; remote export must be implemented against the application's backend.

See [examples/advanced.tsx](examples/advanced.tsx) for a strictly typechecked composition of these APIs, and [src/index.d.ts](src/index.d.ts) for the full contract.

## Remaining work

Missing contracts are arbitrary variable row heights, row/column spans, disjoint ranges, fill handle, full-row/staged batch editing UI, server grouping/tree/pivot, live viewport push, remote master-detail, Excel import/export, PDF/print layout, integrated chart authoring, RTL and row drag ordering.

Partial contracts are spreadsheet formula workflows, comprehensive accessibility, representative performance budgets and touch-first interactions. These limitations must remain visible in release notes; they are not covered by the 73.4% score.

## Release gate

`npm run release:check` runs unit/integration tests, strict typechecking and the recorded readiness checks. It deliberately exits nonzero while [release-readiness.json](release-readiness.json) has blockers or lacks maintainer release approval. `prepublishOnly` invokes that command. This is a guardrail, not a security boundary: publish with scripts enabled and never treat edited checklist flags as evidence.

Before release, run the three-browser suite, fresh React consumer matrix and docs checks for the exact source being released. For a beta, state untested areas as known limitations in the README. Before a stable release, complete manual assistive-technology and device review, and agree and verify realistic frame/memory/update budgets. CI is configured but a local run does not establish that hosted CI has passed.
