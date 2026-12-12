import type {ReactNode, ReactElement, MutableRefObject, MouseEvent, CSSProperties} from 'react';
import type {Column, ModelOptions, Sort} from './core.js';
import type {Aggregation, ColumnState, FilterExpression, PivotValue, PivotResultRow} from './models.js';
import type {BlockDatasource} from './datasource.js';
export * from './core.js';
export * from './models.js';
/** A plain value, or a stored value with a separate visible label. */
export type GridOption = string | number | {value: string | number; label: string};
export interface GridColumn<T> extends Column<T> {
  editable?: boolean | ((row: T) => boolean);
  editor?: 'text' | 'number' | 'date' | 'select' | 'checkbox';
  editorOptions?: readonly GridOption[];
  renderEditor?: (params: {row: T; value: unknown; onChange: (value: any) => void; onCommit: () => void; onCancel: () => void; error: string; validating: boolean}) => ReactNode;
  valueSetter?: (params: {row: T; value: unknown}) => T;
  filterable?: boolean;
  filterType?: 'text' | 'number' | 'date' | 'select';
  filterOptions?: readonly GridOption[];
  resizable?: boolean;
  minWidth?: number;
  maxWidth?: number;
  hidden?: boolean;
  pinned?: 'left' | 'right' | null;
  order?: number;
  parse?: (text: string, row: T) => unknown;
  validate?: (value: unknown, row: T) => string | null | undefined;
  /** Runs after `validate` passes. Resolve to a message to reject the value; the signal aborts superseded checks. */
  validateAsync?: (value: unknown, row: T, context: {signal: AbortSignal}) => Promise<string | null | undefined>;
  /** When this column sits in an expandable column group, show it only while that group is open or closed. */
  groupShow?: 'open' | 'closed';
  format?: (value: unknown, row?: T) => ReactNode;
  render?: (params: {row: T; value: any; rowId: string | number; rowPinned?: RowPinnedSection}) => ReactNode;
}
export type RowPinnedSection = 'top' | 'bottom';
/** Header-only grouping over flat column IDs. */
export interface GridColumnGroup {
  id: string;
  header?: string;
  children: readonly (string | GridColumnGroup)[];
  /** Initial state when open groups are uncontrolled. */
  openByDefault?: boolean;
  /** Visibility of a nested group within its parent. */
  groupShow?: 'open' | 'closed';
}
export interface GridColumnState extends ColumnState {order?: number}
export interface CellPosition {row: number; col: number}
export interface CellRange {anchor: CellPosition; focus: CellPosition}
export interface CellEdit<T> {id: string | number; row: T; columnId: string; value: unknown}
export type GridDensity = 'compact' | 'comfortable' | 'spacious';
export interface GridState {
  version: 2;
  columns: GridColumnState[];
  sort: Sort[];
  query: string;
  columnFilters: Record<string, string>;
  page: number;
  pageSize: number;
  density: GridDensity;
  selectedIds: (string | number)[];
  /** Present only when the grid has column groups. */
  openColumnGroups?: string[];
  /** Present only for grouped and tree grids. */
  expandedRowIds?: (string | number)[];
  /** Present only when the grid has detail panels. */
  expandedDetailIds?: (string | number)[];
}
/** Snapshots saved before 0.2.0-beta.1. restoreState upgrades them. */
export type GridStateV1 = Omit<GridState, 'version' | 'expandedRowIds' | 'expandedDetailIds'> & {version: 1};
export interface GridLocaleText {
  rows: string; columns: string; search: string; clearFilters: string; filter: string; all: string;
  selected: string; selectAll: string; selectRow: string; previous: string; next: string; first: string;
  last: string; page: string; of: string; pageSize: string; loading: string; noRows: string; retry: string;
  unpinned: string; pinLeft: string; pinRight: string; moveLeft: string; resize: string; edit: string;
  density: string; compact: string; comfortable: string; spacious: string; fullscreen: string;
  exitFullscreen: string; actions: string; rowNumber: string; expand: string; collapse: string;
  autoSize: string; resetColumns: string; validating: string;
  expandRow: string; collapseRow: string;
}
export const defaultLocale: Readonly<GridLocaleText>;
export interface GridCellEvent<T> {row: T; rowId: string | number; columnId: string; value: unknown; event: MouseEvent; rowPinned?: RowPinnedSection}
export interface GridApi {
  scrollToRow(index: number): void;
  getDisplayedRowCount(): number;
  getColumnState(): readonly GridColumnState[];
  setColumnState(state: GridColumnState[]): void;
  exportCsv(options?: {protectFormulas?: boolean; selectedOnly?: boolean}): string;
  copySelection(): Promise<boolean>;
  autoSizeColumns(ids?: string[], sampleSize?: number): void;
  getState(): GridState;
  restoreState(state: GridState | GridStateV1): void;
}
export interface DataGridProps<T> extends ModelOptions<T> {
  rows?: readonly T[];
  columns: readonly GridColumn<T>[];
  getRowId: (row: T) => string | number;
  height?: number;
  rowHeight?: number;
  overscan?: number;
  onSortChange?: (sort: Sort[]) => void;
  onQueryChange?: (query: string) => void;
  enableRowSelection?: boolean;
  selectionMode?: 'single' | 'multiple';
  selectAllMode?: 'all' | 'filtered' | 'page';
  selectedIds?: ReadonlySet<string | number>;
  onSelectionChange?: (ids: Set<string | number>) => void;
  isRowSelectable?: (row: T) => boolean;
  onCellEdit?: (event: CellEdit<T>) => void;
  onPasteCells?: (changes: CellEdit<T>[]) => void;
  onEditError?: (error: unknown) => void;
  filterExpression?: FilterExpression | null;
  ariaLabel?: string;
  manual?: boolean;
  totalRowCount?: number;
  columnState?: readonly GridColumnState[];
  onColumnStateChange?: (state: GridColumnState[]) => void;
  showToolbar?: boolean;
  pagination?: boolean;
  pageSize?: number;
  page?: number;
  onPageChange?: (page: number) => void;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (size: number) => void;
  groupBy?: string[];
  treeParentId?: (row: T) => string | number | null | undefined;
  aggregations?: Record<string, Aggregation>;
  expandedGroupIds?: ReadonlySet<string | number> | 'all';
  onExpandedGroupIdsChange?: (ids: Set<string | number>) => void;
  cellSelection?: boolean;
  onCellRangeChange?: (range: CellRange) => void;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  apiRef?: MutableRefObject<GridApi | null>;
  virtualRowCount?: number;
  getRowAt?: (index: number) => T | undefined;
  onViewportChange?: (range: {start: number; end: number}) => void;
  showQuickFilter?: boolean;
  showColumnFilters?: boolean;
  columnFilters?: Record<string, string>;
  onColumnFiltersChange?: (filters: Record<string, string>) => void;
  showRowNumbers?: boolean;
  renderRowActions?: (params: {row: T; value: any; rowId: string | number}) => ReactNode;
  onRowClick?: (params: {row: T; rowId: string | number; event: MouseEvent; rowPinned?: RowPinnedSection}) => void;
  onCellClick?: (params: GridCellEvent<T>) => void;
  onCellContextMenu?: (params: GridCellEvent<T>) => void;
  density?: GridDensity;
  onDensityChange?: (density: GridDensity) => void;
  showDensitySelector?: boolean;
  enableFullscreen?: boolean;
  localeText?: Partial<GridLocaleText>;
  theme?: 'light' | 'dark';
  className?: string;
  style?: CSSProperties;
  renderToolbar?: (params: {selectedIds: ReadonlySet<string | number>; rowCount: number; clearFilters: () => void}) => ReactNode;
  initialState?: Partial<Omit<GridState, 'version'>> & {version?: 1 | 2};
  renderDetailPanel?: (params: {row: T; rowId: string | number}) => ReactNode;
  detailRowHeight?: number;
  expandedDetailIds?: ReadonlySet<string | number>;
  onExpandedDetailIdsChange?: (ids: Set<string | number>) => void;
  /** Read-only rows fixed above the body. Excluded from sorting, filtering, grouping, paging, selection and export. */
  pinnedTopRows?: readonly T[];
  /** Read-only rows fixed below the body, with the same exclusions as pinnedTopRows. */
  pinnedBottomRows?: readonly T[];
  columnGroups?: readonly GridColumnGroup[];
  openColumnGroupIds?: ReadonlySet<string>;
  onOpenColumnGroupIdsChange?: (ids: Set<string>) => void;
}
export function DataGrid<T>(props: DataGridProps<T>): ReactElement;
export interface RemoteDataGridProps<T> extends Omit<DataGridProps<T>, 'rows' | 'manual' | 'virtualRowCount' | 'getRowAt' | 'onViewportChange'> {
  datasource: BlockDatasource<T, any>;
}
export function RemoteDataGrid<T>(props: RemoteDataGridProps<T>): ReactElement;
export interface PivotGridProps<T> extends Omit<DataGridProps<PivotResultRow>, 'rows' | 'columns' | 'getRowId'> {
  rows: readonly T[];
  columns: readonly Column<T>[];
  rowGroupBy?: string[];
  pivotBy: string[];
  values: PivotValue[];
}
export function PivotGrid<T>(props: PivotGridProps<T>): ReactElement;

export function useGridHistory<T>(initialRows: readonly T[], options: {
  getRowId: (row: T) => string | number; columns: readonly GridColumn<T>[]; limit?: number;
}): {
  rows: readonly T[]; onCellEdit: (change: CellEdit<T>) => void; onPasteCells: (changes: CellEdit<T>[]) => void;
  undo: () => void; redo: () => void; reset: (rows: readonly T[]) => void;
  transaction: (change: {add?: T[]; update?: T[]; remove?: (string | number)[]}) => void;
  canUndo: boolean; canRedo: boolean;
};
