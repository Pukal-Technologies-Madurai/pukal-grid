/** Fixed-height window. Only visible rows plus overscan are mounted. */
export function windowRange(count, offset, viewport, size, overscan = 4) {
  if (![count, offset, viewport, size, overscan].every(Number.isFinite) || size <= 0 || count < 0 || viewport < 0 || overscan < 0) throw new RangeError('Invalid window geometry');
  const start = Math.max(0, Math.min(count, Math.floor(Math.max(0, offset) / size) - Math.floor(overscan)));
  return {start, end: Math.max(start, Math.min(count, Math.ceil((Math.max(0, offset) + viewport) / size) + Math.floor(overscan)))};
}
export function valueOf(row, column) { return column.valueGetter ? column.valueGetter(row) : row[column.field ?? column.id]; }
/** Pure, stable multi-sort. Filters and comparators are application supplied. */
export function buildRowModel(rows, columns, {sort = [], filters = {}, query = ''} = {}) {
  const byId = new Map(columns.map(c => [c.id, c]));
  const predicates = Object.entries(filters).filter(([id, fn]) => byId.has(id) && typeof fn === 'function');
  const q = query.trim().toLocaleLowerCase();
  let result = !q && !predicates.length ? rows : rows.filter(row => predicates.every(([id, fn]) => fn(valueOf(row, byId.get(id)), row)) && (!q || columns.some(c => String(valueOf(row, c) ?? '').toLocaleLowerCase().includes(q))));
  const rules = sort.filter(s => byId.has(s.id));
  if (rules.length) result = [...result].sort((a, b) => {
    for (const rule of rules) {
      const column = byId.get(rule.id), x = valueOf(a, column), y = valueOf(b, column);
      // Missing values remain last in both sort directions.
      const missingX = x == null || (typeof x === 'number' && Number.isNaN(x));
      const missingY = y == null || (typeof y === 'number' && Number.isNaN(y));
      if (missingX || missingY) { if (missingX && missingY) continue; return missingX ? 1 : -1; }
      const n = column.compare ? column.compare(x, y) : typeof x === 'number' && typeof y === 'number' ? (Number.isNaN(x) ? (Number.isNaN(y) ? 0 : 1) : Number.isNaN(y) ? -1 : x - y) : String(x).localeCompare(String(y));
      if (n) return rule.direction === 'desc' ? -n : n;
    }
    return 0;
  });
  return result;
}
/** Explicit transactions: duplicate IDs fail rather than silently losing rows. */
export function applyTransaction(rows, getRowId, {add = [], update = [], remove = []}) {
  const data = new Map();
  for (const row of rows) { const id = getRowId(row); if (data.has(id)) throw new Error(`Duplicate row ID: ${id}`); data.set(id, row); }
  for (const id of remove) data.delete(id);
  for (const row of update) { const id = getRowId(row); if (!data.has(id)) throw new Error(`Unknown update ID: ${id}`); data.set(id, row); }
  for (const row of add) { const id = getRowId(row); if (data.has(id)) throw new Error(`Duplicate row ID: ${id}`); data.set(id, row); }
  return [...data.values()];
}
export function toCsv(rows, columns, {protectFormulas = true} = {}) {
  const escape = v => { let s = String(v ?? ''); if (protectFormulas && /^(?:[\t\r\n]|\s*[=+\-@])/.test(s)) s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; };
  return [columns.map(c => escape(c.header ?? c.id)).join(','), ...rows.map(row => columns.map(c => escape(valueOf(row, c))).join(','))].join('\r\n');
}
/** Compensated sum avoids avoidable accumulation error; ignores nonfinite input. */
export function aggregate(values) {
  let sum = 0, correction = 0, count = 0, min = Infinity, max = -Infinity;
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v)) { const y = v - correction, t = sum + y; correction = (t - sum) - y; sum = t; count++; min = Math.min(min, v); max = Math.max(max, v); }
  return {count, sum, min: count ? min : null, max: count ? max : null, mean: count ? sum / count : null};
}
