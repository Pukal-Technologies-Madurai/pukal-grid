import type {ReactNode,ReactElement} from 'react';
import type {Column,ModelOptions,Sort} from './core.js';
export * from './core.js';
export interface GridColumn<T> extends Column<T> {editable?:boolean;parse?:(text:string,row:T)=>unknown;render?:(params:{row:T;value:any;rowId:string|number})=>ReactNode}
export interface DataGridProps<T> extends ModelOptions<T> {rows:readonly T[];columns:readonly GridColumn<T>[];getRowId:(row:T)=>string|number;height?:number;rowHeight?:number;overscan?:number;onSortChange?:(sort:Sort[])=>void;selectedIds?:ReadonlySet<string|number>;onSelectionChange?:(ids:Set<string|number>)=>void;onCellEdit?:(event:{id:string|number;row:T;columnId:string;value:unknown})=>void;ariaLabel?:string;manual?:boolean;totalRowCount?:number}
export function DataGrid<T>(props:DataGridProps<T>):ReactElement;
