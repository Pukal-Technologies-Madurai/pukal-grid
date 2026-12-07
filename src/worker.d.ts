import type {Sort} from './core.js';
import type {FilterExpression} from './models.js';
export interface WorkerColumn<T> {id: string; field?: keyof T; sortable?: boolean}
export interface WorkerInput<T> {
  rows: T[];
  columns: WorkerColumn<T>[];
  sort?: Sort[];
  query?: string;
  filterModel?: FilterExpression | null;
}
export interface WorkerLike {
  postMessage(message: unknown): void;
  addEventListener(type: string, listener: (event: any) => void): void;
  removeEventListener(type: string, listener: (event: any) => void): void;
  terminate(): void;
}
export interface GridWorker {
  run<T>(input: WorkerInput<T>, options?: {signal?: AbortSignal; timeoutMs?: number}): Promise<T[]>;
  dispose(): void;
}
export function createGridWorker(options?: {createWorker?: () => WorkerLike; maxPending?: number}): GridWorker;
