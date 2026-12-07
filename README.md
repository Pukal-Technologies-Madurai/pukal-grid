# Pukal Grid React — experimental alpha

An original React grid package inspired by observable grid behavior. This is an early implementation, **not a complete AG Grid replacement** and not API compatible with it. No AG Grid source code, assets, or dependencies are included.

## Install locally

From this folder, run `npm pack --cache /tmp/pukal-grid-npm-cache` and install the generated `.tgz` in your React app with `npm install /absolute/path/to/the.tgz`. React 18 or 19 must be installed by the application. The package ships native ESM, declaration files, and CSS; no build step is needed for the library.

```tsx
import {useState} from 'react';
import {DataGrid, type GridColumn} from 'pukal-grid';
import {Sparkline} from 'pukal-grid/charts';
import 'pukal-grid/style.css';

type Trade = {id: number; symbol: string; price: number; history: number[]};
const columns: GridColumn<Trade>[] = [
  {id: 'symbol', header: 'Symbol', width: 180},
  {id: 'price', header: 'Price', editable: true, parse: text => {
    const value = Number(text);
    if (!Number.isFinite(value)) throw new Error('Invalid price');
    return value;
  }},
  {id: 'history', sortable: false, render: ({row}) =>
    <Sparkline values={row.history} label={`${row.symbol} price history`} />},
];
export function Trades({initialRows}: {initialRows: Trade[]}) {
  const [rows, setRows] = useState(initialRows);
  return <DataGrid rows={rows} columns={columns} getRowId={r => r.id}
    onCellEdit={({id, columnId, value}) => setRows(previous =>
      previous.map(row => row.id === id ? {...row, [columnId]: value} : row))}
  />;
}
```

Keep `columns`, `rows`, sort and filter references stable between changes. Update rows immutably. `getRowId` and column IDs must be unique and stable. Editing emits proposed values; the application validates and commits them. Default editing currently uses a browser prompt. If a parser throws, the application must handle it; production inline editing and error UI are pending.

## Implemented API

- `DataGrid`: fixed-height rows, row virtualization with overscan, horizontal column culling, compressed physical scroll extent for large row counts, accessible row/column counts, resize observation.
- `sort` / `onSortChange`: controlled multi-sort; click cycles ascending, descending, none; Shift adds a column. Uncontrolled sort is also available.
- `filters`: column ID to predicate; `query`: case-insensitive search of column values.
- `selectedIds` / `onSelectionChange`: controlled row selection. Selection uses row IDs; hidden selected rows are retained.
- `onCellEdit`: application-owned update callback. No mutation of input data.
- `manual`: bypass client filtering and sorting when the application supplies preprocessed rows. This is not an integrated remote row model. `totalRowCount` supplies accessibility metadata only, not a remote scroll extent.
- `/core`: pure row model, explicit transactions, numeric summary aggregation, CSV export with formula protection enabled by default, window calculation.
- `/charts`: a sparkline and extrema-preserving bucket sampling. Charts are opt-in and excluded from the main entry point.

## Performance and limits

The no-op row model preserves the input array. Filters are O(rows × active filters); text search is O(rows × columns); sorting is O(rows log rows); transactions are O(rows + transaction size); aggregation is O(values). Rendering is proportional to visible rows × visible columns, although column layout/culling still scans column definitions. Sparkline SVG output is bounded by `maxPoints`; sampling still scans its input and allocates a finite-value copy.

Local single-run Node 26 measurements on one million synthetic rows: sort 318 ms, filter 13 ms, aggregate including input extraction 19 ms. These numbers are observations from one run, not a guarantee or a comparative benchmark. Run `npm run benchmark` on your hardware. React DOM integration tests checked bounded mounted rows, sorting, deep scrolling and bounded chart geometry in jsdom; A REA Chromium smoke capture also confirmed initial mounting with no captured page errors and 18 data rows exposed. Real-browser frame-rate, memory and comparative performance measurements remain pending.

Client-side processing is synchronous and can block the UI while sorting very large datasets. Worker processing, cancellation, indexed incremental transactions, request deduplication and bounded remote caching remain pending. Use application-side server processing with `manual` until a full datasource adapter is implemented. Fixed row height is required; extremely wide column layouts and variable-height rows are not supported. Physical scrolling is capped at 8 million CSS pixels and mapped onto logical row offsets; test precision and accessibility with your target browsers and devices.

Keyboard support currently consists of native focus and button activation. Arrow-key grid navigation, focus retention across virtualization, range selection and screen-reader compatibility audits are pending. The alpha is not ready for production workloads requiring full feature parity.

## Validate and publish

`npm test` runs core correctness tests. `npm run benchmark` runs an informational benchmark. The React integration validation was run separately in the workspace validation harness.

Before publishing, verify npm name ownership, review the MIT license and author metadata, and complete the outstanding release gates in RESEARCH.md. Then:

```sh
npm test
npm pack --dry-run --cache /tmp/pukal-grid-npm-cache
npm login
npm publish --access public --tag alpha
```

Publication has not been performed. npm authentication and package-name availability are required. Publishing an alpha does not establish AG Grid parity.
