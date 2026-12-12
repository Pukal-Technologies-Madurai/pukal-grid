# Changelog

## 0.2.0-beta.1

First public release. The package was called `pukal-grid` during development and is now `@tablio/react`.

Found by rebuilding a real menu-management screen with the grid:

- Trees now indent every level, keep the open/close button beside editors and custom content, and open and close with the Left and Right keys.
- Search and column filters now open the branches that contain matches, and keep siblings in their sorted order.
- `editorOptions` and `filterOptions` accept `{value, label}` and keep the value's type. Quick search matches labels; `searchText` sets the searched text for any column.
- Validation messages appear beside the editor. They used to cover the text being typed.
- Fixed keys pressed while the grid was still scrolling leaving focus on the old cell.
- Rows no longer report "not selected" to screen readers in grids without row selection.

Also:

- Custom editors save when focus leaves them, including editors with popups outside the grid, and cancel with Escape.
- Saved views are now version 2 and include open rows and detail panels. Version 1 views are upgraded by `restoreState`. TypeScript code that builds a `GridState` by hand needs `version: 2`.
- The header is one Tab stop. Arrow keys move between headers and Shift+Left/Right resizes. Column moving uses pointer events, so it also works by touch, and dropping a column to the right now places it after the target.
- One body cell can always be reached with Tab, even when the focused row has scrolled away.
- Node.js 20 or later is required. Earlier versions were never tested.
- Added `columnGroups` with nested, expandable header groups, and `pinnedTopRows` / `pinnedBottomRows` for read-only rows fixed above and below the body.
- Added `validateAsync` for cell edits and paste, with progress, cancellation and all-or-nothing paste commits.
- Fixed column headers announcing their pixel width, blur commits pulling focus back into the grid, and column changes moving focus away from header and toolbar controls.
- Added built-in quick/column filter inputs, eligibility-aware single/multiple selection and scoped select-all, configurable pagination, density, dark theme, localization and full-viewport controls.
- Added native editor types, immutable edit/paste/transaction undo-redo, client detail panels, row actions, row numbers, events, sampled text autosizing and validated view-state snapshots.
- Fixed nested field and Date sorting, effective column-state defaults, left/center/right pin ordering, nested-control keyboard handling, mobile toolbar sizing and grid accessibility hierarchy.
- Added regression tests, three-browser scenarios, automated accessibility scans, fresh React 18/19 tarball consumers and a CI matrix. Added a provisional feature inventory and a publication gate that remains blocked pending acceptance work.
- Moved the documentation app into `docs/`, added live chart, worker, and extension examples (17 total), and added a feature coverage page linked to the tracked inventory. Documentation now builds and tests in CI.

## 0.2.0-alpha.1

Added typed filters, grouped and tree grid adapters, pivot results, inline editing/validation, rectangular copy/paste proposals, column hide/pin/resize/reorder, pagination, remote block loading, worker processing, numeric formulas and basic SVG charts. Expanded correctness and React integration tests. Moved the repository to Documents/code/pukal-grid.

This experimental release does not provide full AG Grid feature or API parity.

## 0.1.0-alpha.1

Initial virtualized React grid, pure sort/filter/transaction engine, CSV and sparklines.
