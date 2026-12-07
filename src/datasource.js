/** Abort errors are ordinary Errors in environments without DOMException. */
function abortError(message = 'The request was aborted') {
  if (typeof DOMException !== 'undefined') return new DOMException(message, 'AbortError');
  return Object.assign(new Error(message), {name: 'AbortError'});
}

function integer(value, name, minimum = 1) {
  if (!Number.isSafeInteger(value) || value < minimum) throw new RangeError(`${name} must be an integer >= ${minimum}`);
}

/** Query data crosses transport boundaries. Function predicates belong in client models. */
function copyQuery(query) {
  const visit = (value, seen = new Set()) => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
    if (typeof value === 'number' && Number.isFinite(value)) return;
    if (typeof value !== 'object' || seen.has(value)) throw new TypeError('Datasource query must contain only finite JSON data');
    if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError('Datasource query requires plain JSON objects');
    seen.add(value);
    for (const item of Object.values(value)) visit(item, seen);
    seen.delete(value);
  };
  visit(query);
  return JSON.parse(JSON.stringify(query));
}

function awaitWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => { cleanup(); reject(abortError()); };
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    signal.addEventListener('abort', onAbort, {once: true});
    promise.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
  });
}

/**
 * Bounded, deduplicated block loading with explicit transport and generation isolation.
 * A caller's signal cancels its wait; reset/dispose abort the shared transport.
 * load must settle after abort to free its concurrency slot. An uncooperative load
 * never allows another physical load to exceed maxConcurrent.
 */
export function createBlockDatasource({load, blockSize = 200, maxBlocks = 20, maxConcurrent = 4, maxPending = 64, query = {}}) {
  if (typeof load !== 'function') throw new TypeError('load must be a function');
  integer(blockSize, 'blockSize');
  integer(maxBlocks, 'maxBlocks');
  integer(maxConcurrent, 'maxConcurrent');
  integer(maxPending, 'maxPending');
  let currentQuery = copyQuery(query);
  let generation = 0;
  let disposed = false;
  let rowCount;
  let lastError = null;
  let version = 0;
  const cache = new Map();
  const pending = new Map();
  const active = new Set();
  const queue = [];
  const listeners = new Set();
  let snapshot = Object.freeze({version, generation, disposed, rowCount, loading: pending.size, error: lastError, cachedBlocks: Object.freeze([]), loadingBlocks: Object.freeze([])});

  const notify = () => {
    snapshot = Object.freeze({version: ++version, generation, disposed, rowCount, loading: pending.size, error: lastError, cachedBlocks: Object.freeze([...cache.keys()]), loadingBlocks: Object.freeze([...pending.keys()])});
    for (const listener of [...listeners]) {
      try { listener(); }
      catch (error) {
        // Subscriber exceptions are reported outside the transport lifecycle.
        queueMicrotask(() => {
          if (typeof globalThis.reportError === 'function') globalThis.reportError(error);
          else throw error;
        });
      }
    }
  };
  const assertOpen = () => { if (disposed) throw new Error('Datasource is disposed'); };
  const touch = index => {
    const value = cache.get(index);
    if (value) { cache.delete(index); cache.set(index, value); }
    return value;
  };

  const pump = () => {
    while (!disposed && active.size < maxConcurrent && queue.length) {
      const request = queue.shift();
      if (request.generation !== generation || request.controller.signal.aborted) continue;
      active.add(request);
      Promise.resolve().then(() => {
        if (request.controller.signal.aborted) throw abortError();
        return load({startRow: request.index * blockSize, endRow: (request.index + 1) * blockSize, query: copyQuery(currentQuery), signal: request.controller.signal});
      }).then(result => {
        if (disposed || request.generation !== generation || request.controller.signal.aborted) throw abortError('Stale datasource result');
        if (!result || !Array.isArray(result.rows) || result.rows.length > blockSize) throw new TypeError('load must return {rows} containing at most blockSize rows');
        if (result.rowCount !== undefined) integer(result.rowCount, 'rowCount', 0);
        const start = request.index * blockSize;
        if (result.rowCount !== undefined && start < result.rowCount && result.rows.length > result.rowCount - start) throw new RangeError('Rows exceed declared rowCount');
        if (result.rowCount !== undefined && start >= result.rowCount && result.rows.length) throw new RangeError('Rows exceed declared rowCount');
        if (result.rowCount !== undefined && result.rows.length !== Math.max(0, Math.min(blockSize, result.rowCount - start))) throw new RangeError('Rows must fill the requested block up to the declared rowCount');
        if (result.rowCount !== undefined) rowCount = result.rowCount;
        else if (result.rows.length < blockSize && (result.rows.length > 0 || start === 0 || cache.get(request.index - 1)?.rows.length === blockSize)) rowCount = start + result.rows.length;
        const block = Object.freeze({rows: result.rows, startRow: start, rowCount});
        lastError = null;
        cache.set(request.index, block);
        while (cache.size > maxBlocks) cache.delete(cache.keys().next().value);
        if (pending.get(request.index) === request) pending.delete(request.index);
        notify();
        request.resolve(block);
      }).catch(error => {
        const failure = error instanceof Error ? error : new Error(String(error?.message ?? error));
        if (!disposed && request.generation === generation && !request.controller.signal.aborted) lastError = failure;
        if (pending.get(request.index) === request) pending.delete(request.index);
        notify();
        request.reject(failure);
      }).finally(() => {
        active.delete(request);
        if (pending.get(request.index) === request) pending.delete(request.index);
        pump();
      });
    }
  };

  const getBlock = (index, {signal} = {}) => {
    assertOpen();
    integer(index, 'block index', 0);
    if (!Number.isSafeInteger((index + 1) * blockSize)) throw new RangeError('Block offsets exceed the safe integer range');
    if (signal?.aborted) return Promise.reject(abortError());
    const hit = touch(index);
    if (hit) return awaitWithSignal(Promise.resolve(hit), signal);
    let request = pending.get(index);
    if (!request) {
      if (pending.size >= maxPending) return Promise.reject(new Error('Datasource request queue capacity exceeded'));
      request = {index, generation, controller: new AbortController()};
      request.promise = new Promise((resolve, reject) => { request.resolve = resolve; request.reject = reject; });
      pending.set(index, request);
      queue.push(request);
      notify();
      pump();
    }
    return awaitWithSignal(request.promise, signal);
  };

  return {
    blockSize,
    getBlock,
    async getRows(startRow, endRow, options = {}) {
      assertOpen();
      integer(startRow, 'startRow', 0);
      integer(endRow, 'endRow', 0);
      if (endRow < startRow) throw new RangeError('endRow must be >= startRow');
      if (endRow === startRow) return [];
      const first = Math.floor(startRow / blockSize);
      const last = Math.floor((endRow - 1) / blockSize);
      if (last - first + 1 > maxPending) throw new RangeError('Requested range exceeds datasource request capacity; load smaller windows');
      const blocks = await Promise.all(Array.from({length: last - first + 1}, (_, offset) => getBlock(first + offset, options)));
      const rows = [];
      for (const block of blocks) {
        const start = Math.max(0, startRow - block.startRow);
        const end = Math.min(block.rows.length, endRow - block.startRow);
        for (let index = start; index < end; index++) rows.push(block.rows[index]);
      }
      return rows;
    },
    peekRow(index) {
      integer(index, 'row index', 0);
      if (disposed) return undefined;
      const block = touch(Math.floor(index / blockSize));
      return block?.rows[index % blockSize];
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('listener must be a function');
      if (disposed) return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset(nextQuery = currentQuery) {
      assertOpen();
      const validated = copyQuery(nextQuery);
      generation++;
      currentQuery = validated;
      rowCount = undefined;
      lastError = null;
      cache.clear();
      queue.length = 0;
      for (const request of pending.values()) { request.controller.abort(); request.reject(abortError('Datasource reset')); }
      pending.clear();
      notify();
      pump();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      for (const request of pending.values()) { request.controller.abort(); request.reject(abortError('Datasource disposed')); }
      pending.clear();
      queue.length = 0;
      cache.clear();
      notify();
      listeners.clear();
    },
  };
}
