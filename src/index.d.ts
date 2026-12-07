import type {ReactNode, ReactElement, MutableRefObject} from 'react';
import type {Column, ModelOptions, Sort} from './core.js';
import type {Aggregation, ColumnState, FilterExpression, PivotValue, PivotResultRow} from './models.js';
import type {BlockDatasource} from './datasource.js';
export * from './core.js';
export * from './models.js';
export interface GridColumn<T> extends Column<T> {
  editable?: boolean;
  resizable?: boolean;
  minWidth?: number;
  maxWidth?: number;
  hidden?: boolean;
  pinned?: 'left' | 'right' | null;
  order?: number;
  parse?: (text: string, row: T) => unknown;
  validate?: (value: unknown, row: T) => string | null | undefined;
  format?: (value: unknown, row?: T) => ReactNode;
  render?: (params: {row: T; value: any; rowId: string | number}) => ReactNode;
}
export interface GridColumnState extends ColumnState {order?: number}
export interface CellPosition {row: number; col: number}
export interface CellRange {anchor: CellPosition; focus: CellPosition}
export interface CellEdit<T> {id: string | number; row: T; columnId: string; value: unknown}
export interface GridApi {
  scrollToRow(index: number): void;
  getDisplayedRowCount(): number;
  getColumnState(): readonly GridColumnState[];
  setColumnState(state: GridColumnState[]): void;
  exportCsv(options?: {protectFormulas?: boolean}): string;
  copySelection(): Promise<boolean>;
}
export interface DataGridProps<T> extends ModelOptions<T> {
  rows?: readonly T[];
  columns: readonly GridColumn<T>[];
  getRowId: (row: T) => string | number;
  height?: number;
  rowHeight?: number;
  overscan?: number;
  onSortChange?: (sort: Sort[]) => void;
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
