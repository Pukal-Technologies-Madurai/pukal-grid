# Investigation and release coverage

## Evidence

REA MCP performed controlled Chromium navigation to https://www.ag-grid.com/ and https://www.ag-grid.com/react-data-grid/row-models/ on 2026-12-07. It waited for the page to settle and captured accessibility/DOM as requested. No product bundles were decompiled or copied. These captures cover two pages, not the entire library.

- Homepage: `ev_06249ed5e5ef499fa25d1b0f247d7d329a4ff7c3cd53f279080f3f191d011020`. Observed accessible grid headers/cells, financial values, sparkline descriptions, theme and integrated-chart controls. This confirms exposed structure, not the algorithms behind it or correctness of marketing performance claims.
- Row models: `ev_7ee248eab380d59266115c0dbe8a1f7bd07fc03507504c774aef01ecebf98e27`. Observed documentation describing client, infinite, server and viewport strategies and a broad feature matrix. Descriptions are documentation evidence, not runtime verification of those features.

REA's browser processes were terminated after each capture. Source artifact identity was unavailable, network observation was bounded, and no internal algorithm attribution or complete behavior reconstruction is established. Original implementation choices include pure row transforms, application-controlled state, virtual windows and optional SVG sparklines.

## Feature checklist

| Area | Status | Release work |
| --- | --- | --- |
| React package and ESM/types/CSS exports | Implemented alpha | clean external consumer checks and metadata |
| Client sorting/filtering/search | Implemented; correctness tested | differential/randomized semantics, locale/date options |
| Fixed-row virtualization | Implemented; DOM integration tested | browser frame timing, memory, scroll limits, focus |
| Horizontal column culling | Implemented | variable viewport and thousands-of-columns stress tests |
| Transactions and summaries | Implemented pure functions | persistent indexed store and batched updates |
| Selection | Basic controlled rows | range, cell, select-all and eligibility |
| Editing | Callback and prompt prototype | inline editors, validation, undo/redo, keyboard lifecycle |
| CSV | Implemented basic export | streaming export and caller policy |
| Sparklines | Implemented bounded geometry | gaps, interaction, axes and resize behavior |
| Server/infinite/viewport data | Manual bypass only | datasource contracts, cache, aborts, retry, stale-response rejection |
| Grouping/tree/master-detail | Not implemented | independent engines and lazy expansion |
| Pivoting/formulas | Not implemented | specification, correctness oracle, dependency graph |
| Columns | Widths and custom renderers | pinning, resizing, drag reorder, hide/show and autosizing |
| Charts | Sparkline only | chart models, selections, integrated chart UI and accessibility |
| Export/import | CSV only | Excel/PDF, clipboard, import and typed serialization |
| Layout | Fixed row height | variable heights, spans, pinned rows and responsive layout |
| Accessibility | Roles/counts/native focus | full navigation, focus management and assistive-technology testing |
| Performance | One-million-row engine sample | workers, cancellation, browser profiles, regression budgets |
| Publication | Not performed | owned npm name, authentication, license/metadata review, release gates |
| Application integration | Example only | actual user application path and behavior regression suite |

## Required acceptance gates for full scope

1. Agree an exhaustive compatibility specification per feature and independent module boundaries. Keep expected behavior separate from observations and inference.
2. Implement missing engines with correctness tests covering nulls, dates, identifiers, edits, grouping, pivots and update ordering. Preserve the application's business logic through explicit adapters and regression fixtures from that application.
3. Add cancellable worker transforms and bounded remote data loading. Validate concurrent requests, cache eviction, aborted responses, retries and updates while scrolled.
4. Benchmark representative row counts, column counts, cell renderers and update rates in real browsers on specified hardware. Record median/p95/p99 frame time, long tasks, memory, startup and update latency. No comparison claim until an equivalent test runs against both implementations.
5. Validate keyboard, screen readers, supported React/browser versions, and install the packed tarball into a clean TypeScript React consumer.
6. Confirm package ownership and release metadata; publish a clearly labeled version only after its promised feature coverage passes the gates.

No existing React application was provided in this workspace, so preserving that application's logic has not been tested. This checklist remains partially answered; this delivery must not be described as a complete reverse engineering or replacement of AG Grid.

## Chromium smoke check

REA evidence `ev_6faac34029360c3cb034c57ce0a26d8b75c3065a64350c94f57f9abcdcdccea1` captured the original React grid mounted with one million in-memory rows on a loopback test page. Chromium exposed 18 data rows in the initial accessibility tree, and no page errors were captured during the observation window. This checks initial mounting, not smooth scrolling, complete accessibility or full performance.
