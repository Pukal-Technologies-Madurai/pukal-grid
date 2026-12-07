# Pukal Grid coverage and evidence

## Scope and target

The user requested an independently publishable React grid with the full AG Grid feature scope, large-data handling and visualization, then requested the repository be moved to `~/Documents/code/pukal-grid`. The repository was moved with its Git history. This release makes substantial progress but **does not complete that full scope**.

No AG Grid implementation code or assets were copied. The source uses an independent API. Observable structures and public documentation informed the feature inventory; original implementation choices are not claims about AG Grid internals.

## REA observations

- Homepage, https://www.ag-grid.com/: `ev_06249ed5e5ef499fa25d1b0f247d7d329a4ff7c3cd53f279080f3f191d011020`. Observed grid roles, financial cells, sparklines, theme/charting controls. Does not establish internal algorithms or performance claims.
- Row-model documentation, https://www.ag-grid.com/react-data-grid/row-models/: `ev_7ee248eab380d59266115c0dbe8a1f7bd07fc03507504c774aef01ecebf98e27`. Described client, infinite, server and viewport models and a broad feature comparison. Documentation is not runtime verification.
- Initial original grid smoke check: `ev_6faac34029360c3cb034c57ce0a26d8b75c3065a64350c94f57f9abcdcdccea1`. One million input rows; 18 initial accessible data rows; no captured page errors.
- Expanded original grid: `ev_3c51541c44dbdaeae532adc7e7e16e4d87e7a599e04beed67299588d05cc171e`. REA navigated a loopback fixture, waited, clicked the value sort header and captured sorted rows beginning with id 999999/value 1. Eighteen data rows were exposed and no page errors were captured.

Captures used owned temporary Chromium processes, cleaned up afterward. Observation windows are bounded, source artifact identity was unavailable, and no source/internal algorithm attribution is established. These captures do not establish complete reverse engineering, smooth scrolling, accessibility conformance or comparative speed.

## Coverage inventory, version 0.2.0-alpha.1

| Area | Implemented and checked | Still open for broader parity |
| --- | --- | --- |
| Packaging | ESM, React peer, declaration/CSS exports; npm tarball | publish permissions, React 18/version matrix, provenance/signing |
| Rows/rendering | fixed-height virtualization, compressed scroll extent, horizontal culling | variable heights, pinned/full-width rows, row/column spans, scroll-device stress |
| Columns | widths, hide/pin, pointer/keyboard resize, drag reorder, toolbar state | autosizing, column groups, rich menus, responsive pin overflow |
| Sort/filter | stable multi-sort, query, callbacks, typed text/number/date/set compound filters | floating/filter-builder UI, server contracts, comprehensive locale semantics |
| Selection | controlled rows, eligibility, rectangular cell range | multiple disjoint ranges, server-wide select-all, fill handle, chart range editor |
| Editing | inline parse/validation, commit/cancel, error handling, paste batch | custom editor lifecycle, full-row/batch editing, automatic undo/redo integration |
| Transactions | pure add/update/remove with ID checks | persistent indexed store, high-frequency async batching and delta indexes |
| History/state | bounded headless undo/redo, column state callbacks/helpers | complete grid state serialization/migration and editor history wiring |
| Group/aggregate | nested groups, scalar/Date keys, seven aggregate operations, expand/collapse UI | custom aggregation strategies, aggregate filters, grouping panels and totals layouts |
| Pivot | headless multi-operation pivot and PivotGrid adapter | interactive pivot panel, custom pivot comparators, server protocol and expansion/state options |
| Tree | validated parents/cycles/IDs, iterative deep trees, expansion, ancestor-preserving filtering | async tree loaders, unbalanced server trees, rich hierarchy controls |
| Formulas | safe numeric grammar, functions, dependency ordering, error identities | broader formula functions/types, formula editor and spreadsheet compatibility |
| Pagination | controlled/uncontrolled client pages | integrated remote page controls and unknown-count UX |
| Remote data | flat bounded LRU blocks, concurrency/queue cap, dedupe, retry, stale rejection, unknown extent, disposed safety | grouped server model, server pivots, push viewport model and backend adapters |
| Workers | lazy module worker, bounded queue, errors, timeout and cancellation; actual off-thread tests | persistent data/index transfer, parallel transforms, formulas/group/pivot worker requests |
| Charts | sparkline; line/bar/scatter/pie primitives; category aggregation; finite geometry | integrated editor, multiple series, axes/legends/zoom, complete AG Charts catalog |
| Export/clipboard | quoted/formula-protected CSV; plain TSV copy/paste proposals | Excel/PDF, styled exports, rich spreadsheet clipboard, imports |
| Master/detail | not implemented | detail row model, nested grids and lifecycle |
| Accessibility | semantic roles/counts, native buttons, roving focus/navigation, error announcements | assistive technology audit, virtual focus corner cases, full standards verification |
| Layout/themes | CSS variables, fixed viewport, forced-colors focus treatment | theme tooling, RTL, localization, print layout and advanced density options |
| Application integration | usage and external-consumer patterns | actual consuming application regression fixtures; no application supplied |

## Correctness and performance observations

The automated suite includes engine tests, React DOM interactions, real worker-thread execution, deep tree construction, formula injection/cycle checks, remote reset/abort/cache/disposal races and finite chart geometry. Check the latest `npm test` output for the definitive count. Tests exercise feature contracts, not AG Grid API equivalence.

An earlier single-run Node 26 benchmark over one million synthetic rows measured approximately 318 ms sorting, 13 ms filtering and 19 ms aggregation including value extraction. A 100k-row model observation measured grouping around 42 ms and pivoting around 48 ms; these are informational local samples, not statistical budgets.

A 20k-row worker observation measured ~5.27 ms direct sorting, ~32.74 ms cold worker roundtrip and ~18.82 ms warm roundtrip. It demonstrates the current structured-clone overhead and UI-isolation tradeoff; worker processing is not claimed to be faster overall. A process-RSS delta in that observation included retained main-thread copies and worker overhead and is not an isolated memory measurement.

Required next validation includes representative browser memory/frame profiles, p95/p99 updates, large column counts, repeated remote navigation, clone cost, real-cell renderer workloads, React/browser compatibility, screen readers and an equivalent AG Grid comparison harness before comparative claims.

## Release status

The canonical repository path is `/Users/balagopinaath/Documents/code/pukal-grid`. The workspace output folder is a deliverable snapshot. GitHub upload previously failed with 403 for `balagopinaath`, and npm reported ENEEDAUTH. These access conditions do not imply a code/test failure, and publication has not occurred. Full feature parity remains incomplete as shown above.
