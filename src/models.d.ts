import type {Column} from './core.js';

export type Aggregation = 'sum' | 'count' | 'avg' | 'min' | 'max' | 'first' | 'last';
export type ComparisonOperator = 'equals' | 'notEqual' | 'lessThan' | 'lessThanOrEqual' | 'greaterThan' | 'greaterThanOrEqual' | 'between';
export type BlankOperator = 'blank' | 'notBlank';
export type FilterExpression =
  | {type: 'and' | 'or'; conditions: FilterExpression[]}
  | {type: 'not'; condition: FilterExpression}
  | {type: 'text'; columnId: string; operator: 'contains' | 'notContains' | 'equals' | 'notEqual' | 'startsWith' | 'endsWith' | BlankOperator; value?: string; caseSensitive?: boolean}
  | {type: 'number'; columnId: string; operator: ComparisonOperator | BlankOperator; value?: number; valueTo?: number}
  | {type: 'date'; columnId: string; operator: ComparisonOperator | BlankOperator; value?: string | number | Date; valueTo?: string | number | Date}
  | {type: 'set'; columnId: string; operator: 'in' | 'notIn' | BlankOperator; values?: (string | number | boolean | null | undefined | Date)[]};
export function compileFilter<T>(expression: FilterExpression | null | undefined, columns: readonly Column<T>[]): (row: T) => boolean;
export function filterRows<T>(rows: readonly T[], columns: readonly Column<T>[], expression: FilterExpression | null | undefined): readonly T[];

export interface GroupNode<T> {
  type: 'group';
  id: string;
  key: unknown;
  columnId: string;
  depth: number;
  rowCount: number;
  aggregates: Record<string, unknown>;
  children: GroupedNode<T>[];
}
export interface GroupRowNode<T> {type: 'row'; id: string | number; depth: number; row: T}
export type GroupedNode<T> = GroupNode<T> | GroupRowNode<T>;
export interface GroupOptions<T> {groupBy?: string[]; aggregations?: Record<string, Aggregation>; getRowId: (row: T) => string | number}
export function groupRows<T>(rows: readonly T[], columns: readonly Column<T>[], options: GroupOptions<T>): GroupedNode<T>[];
export function flattenGroups<T>(nodes: readonly GroupedNode<T>[], expandedIds?: ReadonlySet<string> | 'all'): GroupedNode<T>[];

export interface PivotValue {columnId: string; aggregation?: Aggregation}
export interface PivotColumn {id: string; pivotValues: unknown[]; valueColumnId: string; aggregation: Aggregation}
export interface PivotResultRow {id: string; groupValues: Record<string, unknown>; values: Record<string, unknown>}
export interface PivotOptions {rowGroupBy?: string[]; pivotBy: string[]; values: PivotValue[]}
export function pivotRows<T>(rows: readonly T[], columns: readonly Column<T>[], options: PivotOptions): {columns: PivotColumn[]; rows: PivotResultRow[]};

export interface TreeNode<T> {type: 'tree'; id: string | number; row: T; depth: number; children: TreeNode<T>[]}
export function buildTree<T>(rows: readonly T[], options: {getRowId: (row: T) => string | number; getParentId: (row: T) => string | number | null | undefined}): TreeNode<T>[];
export function flattenTree<T>(nodes: readonly TreeNode<T>[], expandedIds?: ReadonlySet<string | number> | 'all'): TreeNode<T>[];
export function paginateRows<T>(rows: readonly T[], options?: {page?: number; pageSize?: number}): {rows: T[]; page: number; pageSize: number; pageCount: number; totalRows: number; start: number};

export interface StatefulColumn<T> extends Column<T> {hidden?: boolean; pinned?: 'left' | 'right' | null}
export interface ColumnState {id: string; width?: number; hidden?: boolean; pinned?: 'left' | 'right' | null}
export function applyColumnState<T>(columns: readonly StatefulColumn<T>[], state: readonly ColumnState[]): StatefulColumn<T>[];
export function getColumnState<T>(columns: readonly StatefulColumn<T>[]): ColumnState[];
export interface History<T> {readonly value: T; readonly canUndo: boolean; readonly canRedo: boolean; commit(next: T): T; undo(): T; redo(): T; clear(next?: T): T}
export function createHistory<T>(initial: T, options?: {limit?: number}): History<T>;
