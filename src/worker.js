/**
 * Lazy module worker. One job runs at a time; queued work is bounded.
 * Cancelling the running job terminates its worker so a CPU-bound sort stops.
 * Rows and results cross the structured-clone boundary; transfer cost is not free.
 */
export function createGridWorker({createWorker, maxPending = 8} = {}) {
  if (!Number.isSafeInteger(maxPending) || maxPending < 1) throw new RangeError('maxPending must be a positive integer');
  const factory = createWorker ?? (() => {
    if (typeof Worker === 'undefined') throw new Error('Web Workers are unavailable; use a client worker factory or the synchronous row model');
    return new Worker(new URL('./worker-entry.js', import.meta.url), {type: 'module'});
  });
  let worker = null;
  let active = null;
  let disposed = false;
  let nextId = 0;
  let detach = () => {};
  const queue = [];

  function abortError(message = 'Worker operation aborted') {
    if (typeof DOMException !== 'undefined') return new DOMException(message, 'AbortError');
    return Object.assign(new Error(message), {name: 'AbortError'});
  }
  function stopWorker() {
    detach();
    detach = () => {};
    worker?.terminate();
    worker = null;
  }
  function settle(job, error, result) {
    job.cleanup();
    if (error) job.reject(error);
    else job.resolve(result);
  }
  function receive(event) {
    const payload = event.data;
    if (!active || !payload || payload.id !== active.id) return;
    const job = active;
    active = null;
    if (payload.error) {
      const error = new Error(payload.error.message ?? 'Worker operation failed');
      error.name = payload.error.name ?? 'Error';
      settle(job, error);
    } else if (!Array.isArray(payload.rows)) {
      settle(job, new TypeError('Worker returned an invalid row result'));
    } else settle(job, null, payload.rows);
    pump();
  }
  function failed(event) {
    const job = active;
    active = null;
    stopWorker();
    if (job) settle(job, new Error(event.message ?? 'Worker transport failed'));
    queueMicrotask(pump);
  }
  function ensureWorker() {
    if (worker) return;
    const instance = factory();
    if (!instance || typeof instance.postMessage !== 'function' || typeof instance.addEventListener !== 'function' || typeof instance.removeEventListener !== 'function' || typeof instance.terminate !== 'function') throw new TypeError('createWorker must return a Worker-compatible instance');
    worker = instance;
    instance.addEventListener('message', receive);
    instance.addEventListener('error', failed);
    instance.addEventListener('messageerror', failed);
    detach = () => {
      instance.removeEventListener('message', receive);
      instance.removeEventListener('error', failed);
      instance.removeEventListener('messageerror', failed);
    };
  }
  function pump() {
    if (disposed || active || !queue.length) return;
    const job = queue.shift();
    active = job;
    try {
      ensureWorker();
      worker.postMessage({id: job.id, input: job.input});
    } catch (error) {
      active = null;
      settle(job, error);
      queueMicrotask(pump);
    }
  }

  return {
    run(input, {signal, timeoutMs} = {}) {
      if (disposed) return Promise.reject(new Error('Grid worker is disposed'));
      if (signal?.aborted) return Promise.reject(abortError());
      if (timeoutMs !== undefined && (!Number.isFinite(timeoutMs) || timeoutMs <= 0)) return Promise.reject(new RangeError('timeoutMs must be positive'));
      if (queue.length + (active ? 1 : 0) >= maxPending) return Promise.reject(new Error('Worker queue capacity exceeded'));
      return new Promise((resolve, reject) => {
        const job = {id: ++nextId, input, resolve, reject, cleanup: () => {}};
        let timer;
        const cancel = reason => {
          if (active === job) {
            active = null;
            stopWorker();
          } else {
            const index = queue.indexOf(job);
            if (index < 0) return;
            queue.splice(index, 1);
          }
          settle(job, abortError(reason));
          pump();
        };
        const onAbort = () => cancel('Worker operation aborted');
        signal?.addEventListener('abort', onAbort, {once: true});
        if (timeoutMs !== undefined) timer = setTimeout(() => cancel('Worker operation timed out'), timeoutMs);
        job.cleanup = () => {
          signal?.removeEventListener('abort', onAbort);
          if (timer !== undefined) clearTimeout(timer);
        };
        queue.push(job);
        pump();
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const jobs = active ? [active, ...queue] : [...queue];
      active = null;
      queue.length = 0;
      stopWorker();
      for (const job of jobs) settle(job, abortError('Grid worker disposed'));
    },
  };
}
