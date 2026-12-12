export interface Column<T> {id:string;field?:keyof T | (string & {});header?:string;width?:number;sortable?:boolean;valueGetter?:(row:T)=>unknown;/** Text matched by quick search. Defaults to the option label, then the value. */searchText?:(row:T)=>string;compare?:(a:any,b:any)=>number}
export type Sort = {id:string;direction:'asc'|'desc'};
export interface ModelOptions<T> {sort?:Sort[];filters?:Record<string,(value:any,row:T)=>boolean>;query?:string}
export function valueOf<T>(row:T,column:Column<T>):unknown;
export function windowRange(count:number,offset:number,viewport:number,size:number,overscan?:number):{start:number;end:number};
export function buildRowModel<T>(rows:readonly T[],columns:readonly Column<T>[],options?:ModelOptions<T>):readonly T[];
export function applyTransaction<T>(rows:readonly T[],getRowId:(row:T)=>string|number,transaction:{add?:T[];update?:T[];remove?:(string|number)[]}):T[];
export function toCsv<T>(rows:readonly T[],columns:readonly Column<T>[],options?:{protectFormulas?:boolean}):string;
export function aggregate(values:Iterable<unknown>):{count:number;sum:number;min:number|null;max:number|null;mean:number|null};
