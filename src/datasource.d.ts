export type JsonValue = null | boolean | number | string | JsonValue[] | {[key: string]: JsonValue};
export interface BlockRequest<Q extends JsonValue = JsonValue> {
  startRow: number;
  endRow: number;
  query: Q;
  signal: AbortSignal;
}
export interface LoadedBlock<T> {rows: T[]; rowCount?: number}
export interface CachedBlock<T> {readonly rows: T[]; readonly startRow: number; readonly rowCount: number | undefined}
export interface DatasourceSnapshot {
  readonly version: number;
  readonly generation: number;
  readonly disposed: boolean;
  readonly loading: number;
  readonly error: Error | null;
  readonly rowCount: number | undefined;
  readonly cachedBlocks: readonly number[];
  readonly loadingBlocks: readonly number[];
}
export interface BlockDatasource<T, Q extends JsonValue = JsonValue> {
  readonly blockSize: number;
  getBlock(index: number, options?: {signal?: AbortSignal}): Promise<CachedBlock<T>>;
  getRows(startRow: number, endRow: number, options?: {signal?: AbortSignal}): Promise<T[]>;
  peekRow(index: number): T | undefined;
  getSnapshot(): DatasourceSnapshot;
  subscribe(listener: () => void): () => void;
  reset(query?: Q): void;
  dispose(): void;
}
export function createBlockDatasource<T, Q extends JsonValue = JsonValue>(options: {
  load(request: BlockRequest<Q>): LoadedBlock<T> | Promise<LoadedBlock<T>>;
  blockSize?: number;
  maxBlocks?: number;
  maxConcurrent?: number;
  maxPending?: number;
  query?: Q;
}): BlockDatasource<T, Q>;
