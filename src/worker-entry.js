import {buildRowModel} from './core.js';
import {filterRows} from './models.js';

// No JavaScript expressions, callbacks, or application code are evaluated here.
self.addEventListener('message', event => {
  const {id, input} = event.data ?? {};
  try {
    if (!input || !Array.isArray(input.rows) || !Array.isArray(input.columns)) throw new TypeError('Worker input requires rows and columns arrays');
    for (const column of input.columns) {
      if (!column || typeof column.id !== 'string') throw new TypeError('Worker columns require string IDs');
      if (column.valueGetter || column.compare || column.render) throw new TypeError('Worker columns support field access only, without callbacks');
    }
    const filtered = filterRows(input.rows, input.columns, input.filterModel ?? null);
    const rows = buildRowModel(filtered, input.columns, {sort: input.sort ?? [], query: input.query ?? ''});
    self.postMessage({id, rows});
  } catch (error) {
    self.postMessage({id, error: {name: error?.name ?? 'Error', message: error?.message ?? String(error)}});
  }
});
