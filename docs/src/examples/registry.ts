import { lazy, type ComponentType } from 'react';
import BasicExample from './BasicExample';
const FilteringExample = lazy(() => import('./FilteringExample'));
const SelectionExample = lazy(() => import('./SelectionExample'));
const EditingExample = lazy(() => import('./EditingExample'));
const GroupingExample = lazy(() => import('./GroupingExample'));
const ColumnsExample = lazy(() => import('./ColumnsExample'));
const CustomCellsExample = lazy(() => import('./CustomCellsExample'));
const VirtualizationExample = lazy(() => import('./VirtualizationExample'));
const RemoteExample = lazy(() => import('./RemoteExample'));
const ControlsExample = lazy(() => import('./ControlsExample'));
const HistoryExample = lazy(() => import('./HistoryExample'));
const DetailsExample = lazy(() => import('./DetailsExample'));
const StateExample = lazy(() => import('./StateExample'));
const ModelsExample = lazy(() => import('./ModelsExample'));
const ChartsExample = lazy(() => import('./ChartsExample'));
const WorkerExample = lazy(() => import('./WorkerExample'));
const ExtensionExample = lazy(() => import('./ExtensionExample'));
const LayoutExample = lazy(() => import('./LayoutExample'));
const CustomEditorExample = lazy(() => import('./CustomEditorExample'));
const AsyncValidationExample = lazy(() => import('./AsyncValidationExample'));
import controlsSource from './ControlsExample.tsx?raw';
import historySource from './HistoryExample.tsx?raw';
import detailsSource from './DetailsExample.tsx?raw';
import stateSource from './StateExample.tsx?raw';
import modelsSource from './ModelsExample.tsx?raw';
import chartsSource from './ChartsExample.tsx?raw';
import workerSource from './WorkerExample.tsx?raw';
import extensionSource from './ExtensionExample.tsx?raw';
import layoutSource from './LayoutExample.tsx?raw';
import customEditorSource from './CustomEditorExample.tsx?raw';
import asyncValidationSource from './AsyncValidationExample.tsx?raw';
import basicSource from './BasicExample.tsx?raw';
import filteringSource from './FilteringExample.tsx?raw';
import selectionSource from './SelectionExample.tsx?raw';
import editingSource from './EditingExample.tsx?raw';
import groupingSource from './GroupingExample.tsx?raw';
import columnsSource from './ColumnsExample.tsx?raw';
import customSource from './CustomCellsExample.tsx?raw';
import virtualizationSource from './VirtualizationExample.tsx?raw';
import remoteSource from './RemoteExample.tsx?raw';
import dataSource from './data.ts?raw';
import sharedColumnsSource from './columns.tsx?raw';

export type PropRow = { name: string; type: string; description: string };
export type Example = {
  id: string; title: string; shortTitle: string; description: string;
  category: string; tags: string[]; component: ComponentType; source: string;
  file: string; instructions: string[]; props: PropRow[];
};
export const sharedSources = [
  { name: 'columns.tsx', code: sharedColumnsSource }, { name: 'data.ts', code: dataSource },
];

export const examples: Example[] = [
  {
    id: 'layout', title: 'Column groups & pinned rows', shortTitle: 'Groups & pinned rows', category: 'Interaction',
    description: 'Group related headers, reveal detail columns on demand, and keep target and total rows in view.',
    tags: ['Column groups', 'Pinned rows', 'Totals'], component: LayoutExample, source: layoutSource, file: 'LayoutExample.tsx',
    instructions: ['Select Revenue to show or hide the quarterly columns.', 'Scroll the grid. The target and total rows stay in place.', 'Search for a region. Pinned rows are not filtered, sorted, or selected.'],
    props: [
      {name: 'columnGroups', type: 'GridColumnGroup[]', description: 'Header groups that refer to column IDs. Groups can be nested. Pinning or moving a column can split its group.'},
      {name: 'groupShow', type: "'open' | 'closed'", description: 'Column or nested group option. Shows it only while its parent group is open or closed.'},
      {name: 'openColumnGroupIds / onOpenColumnGroupIdsChange', type: 'ReadonlySet<string> / callback', description: 'Control which groups are open. Use openByDefault on a group for uncontrolled state.'},
      {name: 'pinnedTopRows / pinnedBottomRows', type: 'T[]', description: 'Read-only rows fixed above or below the body. Your application supplies the values, including totals.'},
    ],
  },
  {
    id: 'async-validation', title: 'Asynchronous validation', shortTitle: 'Async validation', category: 'Interaction',
    description: 'Check an edit against a server before it is saved, with progress, cancellation, and undo.',
    tags: ['Editing', 'Validation', 'Cancellation'], component: AsyncValidationExample, source: asyncValidationSource, file: 'AsyncValidationExample.tsx',
    instructions: ['Double-click a project code, enter ADMIN, and press Enter to see a rejected value.', 'Enter another code. It is saved after the check succeeds.', 'Change the value or press Escape during a check to cancel it.'],
    props: [
      {name: 'validateAsync', type: '(value, row, { signal }) => Promise<string | null | undefined>', description: 'Runs after validate passes. Resolve to a message to reject the value. The signal aborts superseded checks.'},
    ],
  },
  {
    id: 'custom-editors', title: 'Custom editors & labelled options', shortTitle: 'Custom editors', category: 'Interaction',
    description: 'Use a third-party date picker as a cell editor, and show labels for values stored as numbers.',
    tags: ['Editing', 'Date picker', 'Select options'], component: CustomEditorExample, source: customEditorSource, file: 'CustomEditorExample.tsx',
    instructions: ['Double-click a due date and choose a day. The calendar opens outside the grid and the choice is saved at once.', 'Choose a Sunday to see a rejected value. Press Escape twice to close the calendar and cancel.', 'Change a status. The list shows labels, and the saved value is a number.'],
    props: [
      {name: 'renderEditor', type: '({ row, value, onChange, onCommit, onCancel, error, validating }) => ReactNode', description: 'Supply any editor. Leaving the editor and its popups saves the value; Escape cancels it. Your editor decides what Enter does.'},
      {name: 'editorOptions / filterOptions', type: '(string | number | { value, label })[]', description: 'Choices for select editors and filters. Values keep their type. Quick search matches labels.'},
      {name: 'searchText', type: '(row: T) => string', description: 'Text that quick search matches for a column, when it differs from the value.'},
    ],
  },
  {
    id: 'extension', title: 'Accessors, events & overlays', shortTitle: 'Extending the grid', category: 'Advanced',
    description: 'Read nested data and derived values, customize interface text, respond to cell events, and handle loading and error states.',
    tags: ['Value getters', 'Overlays', 'Localization'], component: ExtensionExample, source: extensionSource, file: 'ExtensionExample.tsx',
    instructions: ['Search for a customer using the localized search field.', 'Choose Show loading or Show error, then use Try again to recover.', 'Click a cell or drag a range to see the callback output. The custom toolbar also receives the row count.'],
    props: [
      {name: 'field / valueGetter', type: 'GridColumn options', description: 'Read nested fields or calculate display values without mutating source rows.'},
      {name: 'loading / error / onRetry', type: 'boolean / Error / callback', description: 'Show status overlays and provide a recovery action.'},
      {name: 'localeText / renderToolbar', type: 'Partial<GridLocaleText> / callback', description: 'Customize interface strings and compose toolbar controls.'},
    ],
  },
  {
    id: 'charts', title: 'Charts connected to a grid', shortTitle: 'Charts', category: 'Advanced',
    description: 'Aggregate real grid records into an optional SVG chart, then select a chart mark to filter the data grid.',
    tags: ['Chart', 'Aggregation', 'Keyboard interaction'], component: ChartsExample, source: chartsSource, file: 'ChartsExample.tsx',
    instructions: ['Switch between bar, line, and pie charts.', 'Click a chart mark or focus it and press Enter to filter the grid by department.', 'Clear the selection to restore all rows. The chart is an opt-in entry point, so applications without charts need not import it.'],
    props: [
      {name: 'aggregateChartData', type: '@tablio/react/charts', description: 'Group numeric values by category before rendering a chart.'},
      {name: 'Chart', type: 'bar | line | scatter | pie', description: 'Accessible single-series SVG chart with optional datum callbacks.'},
      {name: 'onDatumClick', type: '(datum, index) => void', description: 'Connect chart interactions to application state.'},
    ],
  },
  {
    id: 'worker', title: 'Worker sorting and filtering', shortTitle: 'Worker processing', category: 'Advanced',
    description: 'Process 20,000 cloneable records in a module worker while keeping the interface responsive and rendering only visible results.',
    tags: ['Web Worker', 'Cancellation', 'Virtualization'], component: WorkerExample, source: workerSource, file: 'WorkerExample.tsx',
    instructions: ['Search for a record ID or name while the worker sorts by score.', 'Change sort direction; the previous operation is aborted when a new one starts.', 'The worker copies input and output rows, so benchmark that transfer cost for your data before enabling it in production.'],
    props: [
      {name: 'createGridWorker', type: '@tablio/react/worker', description: 'Creates a lazy module worker with bounded jobs and cancellation.'},
      {name: 'worker.run', type: 'Promise<T[]>', description: 'Sort and filter cloneable rows; pass an AbortSignal to cancel stale requests.'},
      {name: 'worker.dispose', type: '() => void', description: 'Terminate the worker and release pending jobs on unmount.'},
    ],
  },
  {
    id: 'models', title: 'Tree, pivot & formulas', shortTitle: 'Tree, pivot & formulas', category: 'Advanced',
    description: 'Combine validated tree data, client pivot results, and the safe numeric formula evaluator in one working example.',
    tags: ['Tree data', 'Pivoting', 'Formulas'], component: ModelsExample, source: modelsSource, file: 'ModelsExample.tsx',
    instructions: ['Expand and collapse the team hierarchy. Parent IDs are validated and the grid preserves the tree structure.', 'The pivot groups by team, pivots by person, and sums hours.', 'Formula columns compile once and calculate cost from hours and rate without evaluating JavaScript.'],
    props: [
      {name: 'treeParentId / expandedGroupIds', type: 'callbacks / Set | "all"', description: 'Build and control a client tree hierarchy.'},
      {name: 'PivotGrid', type: 'rowGroupBy / pivotBy / values', description: 'Render a client pivot result with aggregations.'},
      {name: 'createFormulaEvaluator', type: '@tablio/react/formulas', description: 'Compile safe numeric formulas with references and bounded functions.'},
    ],
  },
  {
    id: 'controls', title: 'Built-in controls', shortTitle: 'Built-in controls', category: 'Essentials',
    description: 'Use the package toolbar and filters directly: global search, column inputs, select-all, page size, density, theme, and full-viewport display.',
    tags: ['Package controls', 'Filters', 'Themes'], component: ControlsExample, source: controlsSource, file: 'ControlsExample.tsx',
    instructions: ['Search and combine column filters. Select-all applies to eligible filtered rows.', 'Change the density and page size. Column filters stay aligned while scrolling horizontally.', 'Toggle the theme or enter full screen. Press Escape to return. All these controls are implemented in @tablio/react.'],
    props: [
      {name: 'showQuickFilter / showColumnFilters', type: 'boolean', description: 'Enable global and column filter inputs.'},
      {name: 'enableRowSelection / selectAllMode', type: 'boolean / all | filtered | page', description: 'Built-in selection with explicit select-all scope.'},
      {name: 'showDensitySelector / theme', type: 'boolean / light | dark', description: 'Built-in density presets and CSS-variable themes.'},
    ],
  },
  {
    id: 'history', title: 'Editing with undo & redo', shortTitle: 'Undo & redo', category: 'Interaction',
    description: 'Use typed number and select editors with a bounded edit history. Keep updates immutable, validate a pasted batch before committing, and undo the whole operation.',
    tags: ['Native editors', 'Undo / redo', 'Atomic edits'], component: HistoryExample, source: historySource, file: 'HistoryExample.tsx',
    instructions: ['Double-click Salary for a number editor or Status for a select editor.', 'Commit with Enter, then Undo and Redo. A new edit clears redo history.', 'Add sample row to try an immutable transaction; Undo removes it. Reset history restores the original data.'],
    props: [
      {name: 'useGridHistory', type: 'hook', description: 'Returns rows, edit/paste callbacks, transactions, undo, redo, and reset.'},
      {name: 'editor / editorOptions', type: 'GridColumn options', description: 'Choose text, number, date, select, or checkbox editors.'},
      {name: 'valueSetter', type: '({row, value}) => T', description: 'Return an immutable row for nested or custom field updates.'},
    ],
  },
  {
    id: 'details', title: 'Detail panels & row actions', shortTitle: 'Details & actions', category: 'Interaction',
    description: 'Expand a record into a custom detail panel and add action buttons. Detail rows participate in virtual scrolling while pagination continues to count source records.',
    tags: ['Detail panels', 'Row actions', 'Virtualization'], component: DetailsExample, source: detailsSource, file: 'DetailsExample.tsx',
    instructions: ['Expand an employee with the + button. The panel has its own fixed height.', 'Scroll horizontally to reach Review; its button does not trigger grid editing or cell keyboard navigation.', 'Detail panels currently work with client data. Use expandedDetailIds to control expansion from your app.'],
    props: [
      {name: 'renderDetailPanel / detailRowHeight', type: 'render callback / number', description: 'Supply detail content and a fixed panel height.'},
      {name: 'renderRowActions', type: '({row, rowId}) => ReactNode', description: 'Adds an actions column with application-owned controls.'},
      {name: 'expandedDetailIds', type: 'ReadonlySet<string | number>', description: 'Optional controlled expansion state.'},
    ],
  },
  {
    id: 'state', title: 'Save & restore grid state', shortTitle: 'Saved grid state', category: 'Advanced',
    description: 'Capture a versioned JSON snapshot of column layout, sorting, search, column filters, paging, density, and row selection. Restore it through a validated grid API.',
    tags: ['State snapshots', 'Auto size', 'Grid API'], component: StateExample, source: stateSource, file: 'StateExample.tsx',
    instructions: ['Change sorting, selection, or search and save a snapshot.', 'Make more changes and restore the saved state. Inspect the JSON to see what was captured.', 'Auto size samples up to 100 records using text measurements. Custom renderer geometry is not measured. Snapshots here stay in memory.'],
    props: [
      {name: 'apiRef.getState / restoreState', type: 'GridState', description: 'Capture and restore version-1 view snapshots. Controlled props receive callbacks.'},
      {name: 'initialState', type: 'Partial<GridState>', description: 'Initial values for uncontrolled view state.'},
      {name: 'autoSizeColumns', type: '(ids?, sampleSize?) => void', description: 'Bounded text-based autosizing; sample range is 1–1000 rows.'},
    ],
  },
  {
    id: 'basic', title: 'Basic example', shortTitle: 'Basic table', category: 'Essentials',
    description: 'Your first React Tablio. A complete employee directory with sorting, pagination, and a built-in column menu, in just a few lines of React.',
    tags: ['Sorting', 'Pagination', 'Column menu'], component: BasicExample, source: basicSource, file: 'BasicExample.tsx',
    instructions: ['Click a column heading to cycle through ascending, descending, and unsorted. Hold Shift to sort multiple columns.', 'Use Previous and Next to browse the 24 fictional employees, six at a time.', 'Open Columns to toggle visibility or pin a column. Drag a header edge to resize it.'],
    props: [
      { name: 'rows', type: 'readonly T[]', description: 'Stable array of records to display.' },
      { name: 'columns', type: 'GridColumn<T>[]', description: 'Column definitions, including headers and cell renderers.' },
      { name: 'getRowId', type: '(row: T) => string | number', description: 'Returns a stable, unique identity for each row.' },
      { name: 'pagination / pageSize', type: 'boolean / number', description: 'Enable pagination and choose the number of rows per page.' },
    ],
  },
  {
    id: 'filtering', title: 'Filtering & search', shortTitle: 'Filtering & search', category: 'Essentials',
    description: 'Find the right records with a global text search and composable, typed filters. Combine department and status filters without changing your source data.',
    tags: ['Global search', 'Typed filters', 'Controlled state'], component: FilteringExample, source: filteringSource, file: 'FilteringExample.tsx',
    instructions: ['Search a name, role, department, or any other displayed field.', 'Choose a department and enable Active only to combine conditions with AND.', 'Try a search with no matches to see the empty state, then use Clear filters to reset.'],
    props: [
      { name: 'query', type: 'string', description: 'Case-insensitive quick search across column values.' },
      { name: 'filterExpression', type: 'FilterExpression', description: 'Typed text, number, date, or set filters; supports AND, OR, and NOT.' },
      { name: 'page / onPageChange', type: 'number / callback', description: 'Controlled, zero-based page. This example resets it when a filter changes.' },
    ],
  },
  {
    id: 'selection', title: 'Row selection & export', shortTitle: 'Selection & export', category: 'Essentials',
    description: 'Keep row selection in React state and take your data with you. Export selected employees or the full directory as a CSV file.',
    tags: ['Checkbox selection', 'CSV export', 'Grid API'], component: SelectionExample, source: selectionSource, file: 'SelectionExample.tsx',
    instructions: ['Select rows with the checkboxes. Selection persists as you move between pages.', 'Select all includes the full dataset, including rows on other pages.', 'Export selected to CSV downloads selected records. With nothing selected, the button exports all records.'],
    props: [
      { name: 'selectedIds', type: 'ReadonlySet<string | number>', description: 'Application-owned selected row IDs.' },
      { name: 'onSelectionChange', type: '(ids: Set) => void', description: 'Receives the proposed selection and enables checkboxes.' },
      { name: 'apiRef', type: 'MutableRefObject<GridApi | null>', description: 'Access CSV export, scrolling, column state, and copy methods.' },
    ],
  },
  {
    id: 'editing', title: 'Inline editing', shortTitle: 'Inline editing', category: 'Interaction',
    description: 'Turn cells into editors with parsing and validation. Commit changes immutably in your application, including batches pasted from a spreadsheet.',
    tags: ['Validation', 'Cell editing', 'Paste'], component: EditingExample, source: editingSource, file: 'EditingExample.tsx',
    instructions: ['Double-click Role or Salary. Press Enter to save or Escape to cancel.', 'Try a negative salary or a blank role to see validation. These values will not be committed.', 'Select an editable cell and paste tab-separated values. Changes are local to this example; Reset data restores the original records.'],
    props: [
      { name: 'editable / parse / validate', type: 'GridColumn options', description: 'Enable editing, convert input text, and reject invalid values.' },
      { name: 'onCellEdit', type: '(change: CellEdit<T>) => void', description: 'Proposes an edit. The app must update rows to commit it.' },
      { name: 'onPasteCells', type: '(changes: CellEdit<T>[]) => void', description: 'Receives a complete parsed and validated paste batch.' },
    ],
  },
  {
    id: 'columns', title: 'Column controls', shortTitle: 'Column controls', category: 'Interaction',
    description: 'Let users arrange their workspace. Resize, reorder, hide, and pin columns while keeping the resulting column state in React.',
    tags: ['Pinning', 'Resizing', 'Visibility'], component: ColumnsExample, source: columnsSource, file: 'ColumnsExample.tsx',
    instructions: ['The employee column starts pinned to the left. Resize the browser to try horizontal scrolling.', 'Open Columns to change visibility, move a column left, or select a pin position.', 'Drag a header to reorder, or focus a resize handle and use the left/right arrow keys. Inspect column state to see each change.'],
    props: [
      { name: 'columnState', type: 'GridColumnState[]', description: 'Controlled column widths, order, visibility, and pinning.' },
      { name: 'onColumnStateChange', type: '(state: GridColumnState[]) => void', description: 'Receives column changes. Store them in application state.' },
      { name: 'showToolbar', type: 'boolean', description: 'Shows the row count and built-in column controls.' },
    ],
  },
  {
    id: 'grouping', title: 'Grouping & aggregation', shortTitle: 'Grouping & aggregation', category: 'Advanced',
    description: 'See the bigger picture. Organize employees by department, expand groups on demand, and calculate salary totals for each team.',
    tags: ['Row groups', 'Aggregation', 'Expansion'], component: GroupingExample, source: groupingSource, file: 'GroupingExample.tsx',
    instructions: ['Click a department to expand its employees. The group label includes its record count.', 'The Salary column shows a sum on group rows and individual salaries on employee rows.', 'Use Expand all and Collapse all to control expansion. Grouping works on the client dataset.'],
    props: [
      { name: 'groupBy', type: 'string[]', description: 'Ordered column IDs used to form groups.' },
      { name: 'aggregations', type: 'Record<string, Aggregation>', description: 'Per-column sum, count, avg, min, max, first, or last aggregation.' },
      { name: 'expandedGroupIds', type: 'ReadonlySet | "all"', description: 'Controls which groups are expanded.' },
    ],
  },
  {
    id: 'custom-cells', title: 'Custom cells & sparklines', shortTitle: 'Custom cells', category: 'Interaction',
    description: 'Make the data easier to read with your own React cell renderers. Combine employee avatars, status badges, progress indicators, and SVG sparklines.',
    tags: ['Cell renderers', 'Sparklines', 'Formatting'], component: CustomCellsExample, source: customSource, file: 'CustomCellsExample.tsx',
    instructions: ['Sort Quarterly target to compare numeric progress while keeping the custom renderer.', 'Each activity sparkline uses the optional @tablio/react/charts entry point and has an accessible label.', 'Open the columns.tsx source tab for the shared employee and status renderers. Their visual styling lives in src/styles.css.'],
    props: [
      { name: 'column.render', type: '({ row, value, rowId }) => ReactNode', description: 'Render custom React content for a data cell.' },
      { name: 'column.format', type: '(value, row?) => ReactNode', description: 'Format a value, for example as a currency.' },
      { name: 'Sparkline', type: '@tablio/react/charts', description: 'Optional bounded SVG sparkline with values, color, dimensions, and label.' },
    ],
  },
  {
    id: 'virtualization', title: 'Row virtualization', shortTitle: 'Virtualization', category: 'Advanced',
    description: 'Explore a larger dataset without mounting every row. The grid renders a moving window of records with a small overscan buffer.',
    tags: ['100,000 rows', 'Virtual scrolling', 'Imperative API'], component: VirtualizationExample, source: virtualizationSource, file: 'VirtualizationExample.tsx',
    instructions: ['Choose 1,000, 10,000, or 100,000 generated records.', 'Use Last row to jump to the end and First row to return. The pinned Row ID helps track your position.', 'Sorting still processes the client dataset. Virtualization bounds rendered rows; it does not move sorting or filtering to a worker.'],
    props: [
      { name: 'rowHeight', type: 'number', description: 'Fixed row height in CSS pixels; must be at least 20.' },
      { name: 'overscan', type: 'number', description: 'Extra rows rendered outside the visible viewport.' },
      { name: 'apiRef.scrollToRow', type: '(index: number) => void', description: 'Scroll to a zero-based displayed row index.' },
    ],
  },
  {
    id: 'remote', title: 'Remote data loading', shortTitle: 'Remote data', category: 'Advanced',
    description: 'Load only the blocks you need. This self-contained demo simulates an API with a short delay, cached blocks, cancellation, and server-style sorting.',
    tags: ['Block loading', 'Caching', 'Async data'], component: RemoteExample, source: remoteSource, file: 'RemoteExample.tsx',
    instructions: ['Scroll to request new blocks. The counter shows completed block loads.', 'Sort a column to reset the datasource and request the newly ordered records.', 'Reload data clears the cache. This demo runs in your browser; replace its load function with fetch to connect your API.'],
    props: [
      { name: 'datasource', type: 'BlockDatasource<T, Query>', description: 'Stable datasource created with createBlockDatasource.' },
      { name: 'load', type: 'async ({ startRow, endRow, query, signal })', description: 'Returns { rows, rowCount }. Respect the AbortSignal in your transport.' },
      { name: 'sort / onSortChange', type: 'Sort[] / callback', description: 'Remote sorting is application-owned. Reset the datasource with the new query.' },
    ],
  },
];
