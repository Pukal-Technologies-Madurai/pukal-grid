# Validation and release scope

This checkout remains an unpublished alpha. The provisional [feature inventory](feature-coverage.json) records 45 of 64 contracts implemented (70.3%), six partial and 13 missing. Partial contracts receive zero credit. This is a product checklist, not exhaustive AG Grid parity, an API compatibility score or a performance comparison. See [FEATURES.md](FEATURES.md) for exact API boundaries.

## References

Public documentation consulted: [AG Grid](https://www.ag-grid.com/), [multi-row selection](https://www.ag-grid.com/react-data-grid/row-selection-multi-row/), [grid state](https://www.ag-grid.com/react-data-grid/grid-state/), [Material React Table](https://www.material-react-table.com/), [column filters](https://www.material-react-table.com/docs/guides/column-filtering), [detail panels](https://www.material-react-table.com/docs/guides/detail-panel), and [its repository](https://github.com/KevinVandy/material-react-table). These informed product behavior and documentation structure; no reference implementation code or assets were copied.

## Reproduce validation

Run library commands in this directory and documentation commands in `docs/`.

| Check | Command | Scope |
| --- | --- | --- |
| Library tests | `npm test` | Models, React interactions, remote lifecycle, actual workers, formulas, charts and regressions |
| Types | `npm run typecheck` | Strict declarations and basic/remote/advanced TSX consumers |
| Browsers | `npm run test:browser` with `GRID_BROWSER_MATRIX=1` | Chromium, Firefox, WebKit; edits, controls, geometry, details, mobile, accessibility and 100k rows |
| Fresh consumers | `npm run test:compatibility` | Packed artifact with React 18.3.1 and 19.3.1, full tests, SSR and module imports |
| Engine observations | `npm run benchmark` | Synthetic CPU timings, not rendering/memory budgets |
| Package contents | `npm pack --dry-run` | Source, declarations, CSS and test evidence |
| Documentation | `npm test`, `npm run build`, `npm run test:e2e` | Real package integrations, strict types, production build and browser workflows |
| Readiness | `npm run release:check` | Expected failure until recorded release blockers are resolved |

Local checks run on Windows with Node 24. The GitHub Actions Node/platform matrix is configured, not verified by a local run. The browser fixture uses actual package source/CSS. Fresh-consumer results are generated in ignored `.release-smoke/compatibility.json` and consumer logs. Playwright screenshots, traces and rendering observations go to ignored `test-results/`.

On 2026-12-12, the library passed 78 tests and strict typechecking; fresh React 18.3.1 and 19.3.1 consumers each passed all 78 tests plus SSR/module-import checks. The expanded Chromium/Firefox/WebKit suite passed 21 scenarios. The documentation app passed 22 integration tests, 19 browser scenarios and its production build. A subsequent mobile pagination correction is covered by a focused browser bounds check. Package dry-run contained 47 entries (about 76 KB compressed). The release check passed tests/types and then correctly exited nonzero for the recorded blockers.

After moving the site into `docs/` and adding three examples, its 22 integration tests, 25 Edge browser scenarios, strict typecheck, and production build passed. The package's seven default browser scenarios passed, and the packed React 18.3.1 and 19.3.1 consumers each passed 78 tests and SSR/subpath checks. `npm run release:check` ran library and docs checks, then correctly failed on the recorded publication blockers. After adding release guides, the package tarball dry-run contains 49 files at about 79 KB compressed. npm authentication is absent on this machine; no publish was attempted.

The full package browser matrix subsequently passed all 21 Chromium, Firefox, and WebKit scenarios on the same source. The docs site's examples are loaded in separate chunks; the main JavaScript chunk was approximately 484 KB before compression (153 KB gzip) in this build. Further bundle work should separate source-code views and reference pages from the initial route.

After adding column groups, pinned rows and asynchronous validation on 2026-12-12, 93 library tests, strict typechecking, 27 Chromium/Firefox/WebKit scenarios, 22 docs integration tests, 28 docs browser scenarios and the docs production build passed. Fresh React 18.3.1 and 19.3.1 consumers each passed all 93 tests. The release check still exits nonzero for the recorded blockers.

The docs lockfile was also checked with a fresh `npm ci`, followed by a passing strict typecheck. Hosted GitHub Actions results are still unverified; the configured workflow now includes all three package browser engines and a separate docs job.

A local million-row engine observation measured approximately 3,933 ms to sort and 110 ms to filter while other validation was running. These single-run timings are environment-dependent, not release budgets or competitor comparisons; large synchronous client operations can still block the UI. Use remote data or appropriate worker processing for workloads that exceed the application's latency budget.

A second single-run observation on Node 24.24.0 measured about 2,336 ms for a million-row sort, 83 ms for filtering, 58 ms for aggregation, and 0.2 ms for the virtual window calculation. This still does not measure browser frame time or memory and cannot be used as a release budget.

The 100,000-row scenario checks deep scrolling, sorting, fewer than 40 mounted rows and no captured page errors. Axe scans reject serious/critical violations in built-in controls, open column menus, dark mode and expanded details. These checks do not establish frame-time budgets, memory limits, touch-device behavior, full WCAG conformance or manual screen-reader acceptance.

## Corrections made

- Nested field/Date handling and prepared sort-column lookup.
- Effective column-state defaults, validated restores and consistent pin ordering/geometry.
- Eligibility-aware selection, mixed select-all state and memoized candidate scans.
- Shared typed parsing for editors/paste and immutable undo/redo transactions.
- Nested-control keyboard handling and virtual detail offsets without consuming page slots.
- Measured wrapping toolbars, density/fullscreen layout and dark-mode demo styling.
- Semantic grid hierarchy: toolbar and pagination outside the grid, with header/filter/data rows inside. This resolves a critical ARIA violation observed in all three browser engines.

## REA and historical evidence

REA 7.1.0 completes an MCP handshake and is registered for Claude Code in `.mcp.json` in the parent folder, limited to its browser, application and session tools. Its native-binary providers (Ghidra, IDA, JADX) are not configured and are not needed for a web component.

On 2026-12-12 REA inspected the local layout fixture (column groups, pinned rows and column filters) through a loopback browser. It found that column headers were announced with their pixel width, such as "Q1 200", because the resize separator's value entered the header's accessible name. The header now has an explicit label, covered by a browser test. Axe had not reported this. Other built-in controls have not had a REA review.

Behavior for pinned rows and column groups was taken from AG Grid's published documentation: [row pinning](https://www.ag-grid.com/react-data-grid/row-pinning/) and [column groups](https://www.ag-grid.com/react-data-grid/column-groups/). AG Grid's `robots.txt` disallows automated access to `/examples/`. Two of those pages were opened directly before this was noticed; the captures were deleted and not used. Use the documentation pages, not the example pages, for automated research. No AG Grid code was copied.

Previous versions of this file contained REA capture identifiers from another environment. Those artifacts were unavailable for this checkout and are not used as current evidence; they remain recoverable in Git history. Historical repository-location and publication-access claims have not been treated as current facts.

Publication remains blocked by [release-readiness.json](release-readiness.json): REA review, manual accessibility acceptance, representative performance budgets and maintainer acceptance of the feature scope remain outstanding. A checklist percentage alone is insufficient for a stability claim.
