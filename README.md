# Pukal Grid

An independent React data grid package with virtualized rendering, client data engines, remote block loading, worker processing and opt-in SVG charts. Current version: **0.2.0-alpha.1**.

This package is original code. It is not an AG Grid fork, drop-in API replacement, or a complete implementation of the AG Grid feature catalog. See [RESEARCH.md](RESEARCH.md) for observed behavior, supported features, limits and outstanding work.

## Develop

```sh
npm install
npm test
npm run typecheck
npm run benchmark
npm pack
```

React 18 and 19 are declared peer versions; automated React integration checks currently run on React 19. The library ships native ESM, TypeScript declarations and a CSS entry. React is not bundled. Library source requires no build step. The project repository is https://github.com/Pukal-Technologies-Madurai/pukal-grid.

## Use in React

Install the generated `.tgz` into your application with `npm install /absolute/path/to/pukal-grid-0.2.0-alpha.1.tgz`. Registry installation becomes available after publication.

```tsx
import {useState} from 'react';
import {DataGrid, type GridColumn} from 'pukal-grid';
import {Sparkline} from 'pukal-grid/charts';
import 'pukal-grid/style.css';

type Trade = {id: number; symbol: string; price: number; history: number[]};
const columns: GridColumn<Trade>[] = [
  {id: 'symbol', header: 'Symbol', width: 180, pinned: 'left'},
  {id: 'price', header: 'Price', editable: true,
    parse: text => {
      const value = Number(text);
      if (!Number.isFinite(value)) throw new Error('Enter a finite price');
      return value;
    },
    validate: value => Number(value) >= 0 ? null : 'Price must be nonnegative'},
  {id: 'history', sortable: false, render: ({row}) =>
    <Sparkline values={row.history} label={`${row.symbol} price history`} />},
];
const getRowId = (row: Trade) => row.id;

export function Trades({initialRows}: {initialRows: Trade[]}) {
  const [rows, setRows] = useState(initialRows);
  return <DataGrid rows={rows} columns={columns} getRowId={getRowId}
    height={560} showToolbar pagination pageSize={100} cellSelection
    onCellEdit={({id, columnId, value}) => setRows(previous =>
      previous.map(row => row.id === id ? {...row, [columnId]: value} : row))}
    onEditError={error => console.error(error)}
  />;
}
```

Keep `rows`, columns, filter/sort objects, callbacks and grouping arrays stable between actual changes. Row IDs and column IDs must be unique and stable. Update rows immutably. Callbacks propose changes; application code validates, authorizes and commits its business data. No source rows are mutated by the grid. `onPasteCells(changes)` receives a complete parsed/validated paste batch once, so the application can commit atomically. Copy uses the Clipboard API where available; paste accepts tab/newline-separated text, not the complete Excel clipboard format.

## Interactive grid

`DataGrid` supports:

- Row virtualization with overscan, horizontal column culling, fixed row height and compressed physical scrolling for large logical datasets.
- Controlled/uncontrolled multi-sort. Click cycles ascending/descending/none; Shift adds columns.
- Predicate `filters`, quick text `query`, and a typed `filterExpression`.
- Inline editors with `parse`, `validate`, Enter commit, Escape cancel and error callbacks.
- Controlled row selection, `isRowSelectable`, rectangular cell selection, copy and atomic paste proposals.
- Arrow, Home/End and Page Up/Down navigation; Space toggles an eligible row selection.
- Widths, mouse/keyboard resizing, header drag reorder, hidden columns, pinning and a column toolbar.
- Controlled `columnState`/`onColumnStateChange`; state items can include `{id,width,hidden,pinned,order}`. The toolbar includes keyboard-accessible move-left controls.
- Pagination (`pagination`, `pageSize`, `page`, `onPageChange`). Pages are zero based.
- Loading, empty and error overlays; optional retry callback.
- `apiRef` with scroll, column state, displayed count, CSV and copy methods.

Grid height includes its toolbar/header/pagination. Fixed row height must be at least 20 CSS pixels. Pinning more columns than fit in the viewport can obscure unpinned columns; size your layout accordingly. Accessibility roles and keyboard behavior are tested, but comprehensive screen-reader/browser conformance remains a release gate.

## Typed filters

```tsx
<DataGrid {...props} filterExpression={{type: 'and', conditions: [
  {type: 'text', columnId: 'symbol', operator: 'startsWith', value: 'A'},
  {type: 'number', columnId: 'price', operator: 'between', value: 10, valueTo: 200},
]}} />
```

The headless `/models` module provides `compileFilter` and `filterRows`; text, number, date, set, AND, OR and NOT expressions are supported. Invalid expressions fail during compilation. Numeric strings are not silently coerced to numbers. Check the declarations for exact operators.

## Grouping, tree data and pivoting

```tsx
<DataGrid {...props} groupBy={['sector', 'country']}
  aggregations={{price: 'avg', quantity: 'sum'}} />

<DataGrid {...props} treeParentId={row => row.parentId}
  expandedGroupIds="all" />

<PivotGrid rows={rows} columns={columns} rowGroupBy={['region']}
  pivotBy={['year']} values={[{columnId: 'sales', aggregation: 'sum'}]} />
```

Groups expand on demand; use `expandedGroupIds` and `onExpandedGroupIdsChange` for controlled expansion. Group aggregation supports `sum`, `count`, `avg`, `min`, `max`, `first` and `last`. Grouping and aggregation are memoized independently of expansion. Tree data validates missing parents, duplicate IDs and cycles and preserves ancestors of matching filtered descendants. Group and pivot keys support scalar values and Dates, not arbitrary object identity.

The `/models` entry also exports `groupRows`, `flattenGroups`, `pivotRows`, `buildTree`, `flattenTree`, `paginateRows`, column-state helpers and a bounded immutable-snapshot `createHistory`. Undo/redo is application-owned through that history helper; it is not an automatic editor transaction history.

## Remote data

```tsx
import {useMemo} from 'react';
import {RemoteDataGrid} from 'pukal-grid';
import {createBlockDatasource} from 'pukal-grid/datasource';

const datasource = createBlockDatasource({
  blockSize: 200, maxBlocks: 30, maxConcurrent: 4, maxPending: 64,
  query: {sort: [], filters: {}},
  load: async ({startRow, endRow, query, signal}) => {
    const response = await fetch('/api/trades', {
      method: 'POST', signal,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({startRow, endRow, ...query}),
    });
    if (!response.ok) throw new Error(`Load failed: ${response.status}`);
    return response.json(); // {rows: Trade[], rowCount?: number}
  },
});
// Keep the datasource stable; examples/remote.tsx creates and disposes it in an effect, including Strict Mode setup/cleanup.
<RemoteDataGrid datasource={datasource} columns={columns} getRowId={getRowId}
  totalRowCount={1_000_000} />;
```

The remote grid requests visible windows and retains the current window even when the LRU is smaller than that window. Unknown totals grow an estimated extent until the loader declares/inferably reaches the end. Return a consistent `rowCount` where available. A declared block must provide all expected rows within the count; partial blocks fail rather than shifting row identities.

Loading has bounded cache, concurrency and pending requests, deduplication, retry and stale-generation rejection. A caller signal cancels that caller's wait; `reset`/`dispose` abort shared transport. Transports must settle after abort before their concurrency slots are reused. `getRows` is for bounded windows, not fetching an entire remote dataset at once.

Remote sorting/filtering must be implemented by your server. Use controlled sort/filter state and call `datasource.reset({sort,filters})` when it changes; the grid cannot infer your backend query contract. Remote grouping/pivoting protocols, live viewport push updates and global server-side selection are not implemented. Client pagination/grouping props cannot be combined with remote virtual rows.

## Workers

```js
import {createGridWorker} from 'pukal-grid/worker';
const processor = createGridWorker({maxPending: 8});
const controller = new AbortController();
const result = await processor.run({
  rows, columns: [{id: 'price'}], sort: [{id: 'price', direction: 'asc'}],
  filterModel: {type: 'number', columnId: 'price', operator: 'greaterThan', value: 10},
}, {signal: controller.signal, timeoutMs: 10000});
processor.dispose();
```

Workers are created lazily using a module-worker URL. A running cancellation terminates the worker, then restarts queued work in another instance. A bounded queue protects against unbounded submitted operations. Use only structured-cloneable rows and field-access columns; renderers, getters, comparators and predicate functions do not cross this boundary. Supply custom `createWorker` if your bundler needs a different worker loader.

Workers currently copy full inputs/results and may take longer overall than direct processing. They isolate CPU work from the UI thread; this is not a speedup guarantee. Persistent worker datasets and index-only transfers remain future optimization work.

## Calculated columns

```js
import {createFormulaEvaluator} from 'pukal-grid/formulas';
const evaluator = createFormulaEvaluator(columns, {formulas: {
  subtotal: '[price] * [quantity]',
  total: 'ROUND([subtotal] * 1.18, 2)',
}});
const totals = evaluator.evaluate(row);
// Add {id:'total', valueGetter: row => evaluator.evaluateCell(row, 'total')} to grid columns.
```

The numeric language supports literals/scientific notation, references, arithmetic, parentheses and SUM/AVG/MIN/MAX/ABS/ROUND. Compilation validates unknown references and dependency cycles. It never evaluates JavaScript. Null, nonnumeric and nonfinite references, division by zero and overflow fail explicitly. This is not Excel formula compatibility or an integrated formula editor.

## Visualization and export

`pukal-grid/charts` exports bounded sparklines, single-series line/bar/scatter/pie `Chart` primitives and `aggregateChartData`. Charts support native SVG titles, labels and optional keyboard-accessible datum callbacks. Sampling preserves gaps/extrema, but it still scans and allocates from its input. Pie charts reject negative values and category counts above their bound rather than silently altering proportions.

The `/core` module includes CSV export with formula protection on by default. Integrated chart authoring, zoom, legends, multiple series, Excel/PDF export and rich clipboard formats are not included.

## Performance and validation

The no-op client model preserves input identity. Filtering is linear in rows × active conditions, sorting is O(n log n), and flat transactions rebuild an O(n) map. Virtual row rendering scales with the visible window; column layout/culling scans column definitions. Grouping/pivoting, formulas and tree construction remain synchronous unless the application delegates suitable transforms. Oversized client processing can block the main thread.

The test suite covers model correctness, remote request lifecycle, actual worker execution, numeric formulas, SVG geometry and React interactions. A Chromium REA scenario sorted one million synthetic rows and observed 18 exposed data rows with no captured page errors. This is a smoke observation, not an FPS/memory or AG Grid comparison benchmark. `RESEARCH.md` records evidence and limits.

## Publication

Publication has not occurred. The last attempts found no npm login and GitHub write access denied for the provided organization repository. After access is resolved and the promised feature scope is approved for the release:

```sh
npm test
npm run typecheck
npm pack --dry-run
npm login
npm publish --access public --tag alpha
```

Review package metadata, MIT licensing and the remaining coverage gaps before publishing. Do not label this alpha as full AG Grid parity.
