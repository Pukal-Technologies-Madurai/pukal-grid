import {valueOf} from './core.js';

const aggregationNames = new Set(['sum', 'count', 'avg', 'min', 'max', 'first', 'last']);
const comparisonNames = new Set(['equals', 'notEqual', 'lessThan', 'lessThanOrEqual', 'greaterThan', 'greaterThanOrEqual', 'between']);
const blank = value => value == null || value === '';

// Typed tuples avoid collisions between numbers, strings, null and delimiter-containing keys.
function encodeValue(value) {
  if (value === undefined) return ['undefined'];
  if (value === null) return ['null'];
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) throw new TypeError('Invalid Date key');
    return ['date', value.toISOString()];
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ['number', String(value)];
    return ['number', Object.is(value, -0) ? '-0' : String(value)];
  }
  if (typeof value === 'string' || typeof value === 'boolean') return [typeof value, value];
  if (typeof value === 'bigint') return ['bigint', String(value)];
  throw new TypeError('Group, pivot and set keys must be scalar values or Dates');
}
const tupleKey = values => JSON.stringify(values.map(encodeValue));

function columnIndex(columns) {
  const byId = new Map();
  for (const column of columns) {
    if (typeof column.id !== 'string' || !column.id) throw new TypeError('Column IDs must be nonempty strings');
    if (byId.has(column.id)) throw new Error(`Duplicate column ID: ${column.id}`);
    byId.set(column.id, column);
  }
  return byId;
}
function requireColumn(byId, id) {
  const column = byId.get(id);
  if (!column) throw new Error(`Unknown column ID: ${id}`);
  return column;
}
function dateValue(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  // Restrict string parsing to ISO dates/timestamps, rather than browser-dependent locale strings.
  if (typeof value !== 'string') return NaN;
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value);
  if (!match) return NaN;
  const dateOnly = Date.parse(match[1]);
  if (!Number.isFinite(dateOnly) || new Date(dateOnly).toISOString().slice(0, 10) !== match[1]) return NaN;
  if (match[2] && (Number(match[2]) > 23 || Number(match[3]) > 59 || Number(match[4] ?? 0) > 59)) return NaN;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return NaN;
  return timestamp;
}
function compare(value, expected, upper, operator) {
  switch (operator) {
    case 'equals': return value === expected;
    case 'notEqual': return value !== expected;
    case 'lessThan': return value < expected;
    case 'lessThanOrEqual': return value <= expected;
    case 'greaterThan': return value > expected;
    case 'greaterThanOrEqual': return value >= expected;
    case 'between': return value >= expected && value <= upper;
    default: throw new Error(`Unsupported comparison: ${operator}`);
  }
}

/** Compile once per model change. Predicates do not parse filter configuration per row. */
export function compileFilter(expression, columns) {
  const byId = columnIndex(columns);
  const compile = model => {
    if (model == null) return () => true;
    if (typeof model !== 'object') throw new TypeError('Filter expression must be an object');
    if (model.type === 'and' || model.type === 'or') {
      if (!Array.isArray(model.conditions)) throw new TypeError('Filter conditions must be an array');
      const predicates = model.conditions.map(compile);
      return model.type === 'and'
        ? row => predicates.every(predicate => predicate(row))
        : row => predicates.some(predicate => predicate(row));
    }
    if (model.type === 'not') {
      if (!model.condition) throw new TypeError('Not filter requires a condition');
      const predicate = compile(model.condition);
      return row => !predicate(row);
    }
    const column = requireColumn(byId, model.columnId);
    const get = row => valueOf(row, column);
    if (!['text', 'number', 'date', 'set'].includes(model.type)) throw new Error(`Unsupported filter type: ${model.type}`);
    if (model.operator === 'blank') return row => blank(get(row));
    if (model.operator === 'notBlank') return row => !blank(get(row));
    if (model.type === 'set') {
      if (!Array.isArray(model.values)) throw new TypeError('Set filter requires values');
      if (model.operator !== 'in' && model.operator !== 'notIn') throw new Error('Set filter operator must be in or notIn');
      const allowed = new Set(model.values.map(value => tupleKey([value])));
      return row => {
        const included = allowed.has(tupleKey([get(row)]));
        return model.operator === 'in' ? included : !included;
      };
    }
    if (model.type === 'text') {
      const operators = new Set(['contains', 'notContains', 'equals', 'notEqual', 'startsWith', 'endsWith']);
      if (!operators.has(model.operator)) throw new Error(`Unsupported text operator: ${model.operator}`);
      if (typeof model.value !== 'string') throw new TypeError('Text filter value must be a string');
      const normalize = text => model.caseSensitive ? String(text) : String(text).toLocaleLowerCase();
      const expected = normalize(model.value);
      return row => {
        const raw = get(row);
        if (raw == null) return false;
        const value = normalize(raw);
        switch (model.operator) {
          case 'contains': return value.includes(expected);
          case 'notContains': return !value.includes(expected);
          case 'equals': return value === expected;
          case 'notEqual': return value !== expected;
          case 'startsWith': return value.startsWith(expected);
          case 'endsWith': return value.endsWith(expected);
        }
      };
    }
    if (!comparisonNames.has(model.operator)) throw new Error(`Unsupported ${model.type} operator: ${model.operator}`);
    const convert = model.type === 'date' ? dateValue : value => typeof value === 'number' ? value : NaN;
    const expected = convert(model.value), upper = convert(model.valueTo);
    if (!Number.isFinite(expected) || (model.operator === 'between' && (!Number.isFinite(upper) || upper < expected))) throw new TypeError('Filter comparison requires a valid ordered range/value');
    return row => {
      const value = convert(get(row));
      return Number.isFinite(value) && compare(value, expected, upper, model.operator);
    };
  };
  return compile(expression);
}
export function filterRows(rows, columns, expression) {
  return expression == null ? rows : rows.filter(compileFilter(expression, columns));
}

function aggregationSpecs(aggregations, byId) {
  return Object.entries(aggregations).map(([id, operation]) => {
    if (!aggregationNames.has(operation)) throw new Error(`Unsupported aggregation: ${operation}`);
    return {id, operation, column: requireColumn(byId, id)};
  });
}
function createAccumulator(specs) {
  return specs.map(() => ({count: 0, sum: 0, correction: 0, min: Infinity, max: -Infinity, first: undefined, last: undefined, seen: 0}));
}
function accumulate(states, specs, row) {
  for (let i = 0; i < specs.length; i++) {
    const value = valueOf(row, specs[i].column), state = states[i];
    if (!state.seen++) state.first = value;
    state.last = value;
    if (value != null) state.count++;
    if (typeof value === 'number' && Number.isFinite(value)) {
      const y = value - state.correction, next = state.sum + y;
      state.correction = (next - state.sum) - y;
      state.sum = next;
      state.numericCount = (state.numericCount ?? 0) + 1;
      state.min = Math.min(state.min, value);
      state.max = Math.max(state.max, value);
    }
  }
}
function finishAccumulator(states, specs) {
  return Object.fromEntries(specs.map((spec, index) => {
    const state = states[index];
    let result;
    switch (spec.operation) {
      case 'sum': result = state.sum; break;
      case 'count': result = state.count; break;
      case 'avg': result = state.numericCount ? state.sum / state.numericCount : null; break;
      case 'min': result = state.numericCount ? state.min : null; break;
      case 'max': result = state.numericCount ? state.max : null; break;
      case 'first': result = state.first; break;
      case 'last': result = state.last; break;
    }
    return [spec.id, result];
  }));
}
function checkRowId(id, ids) {
  if ((typeof id !== 'string' && typeof id !== 'number') || (typeof id === 'number' && !Number.isFinite(id))) throw new TypeError('Row IDs must be finite numbers or strings');
  if (ids.has(id)) throw new Error(`Duplicate row ID: ${id}`);
  ids.add(id);
}

/** Build nested groups in one traversal; each row contributes once per group level. */
export function groupRows(rows, columns, {groupBy = [], aggregations = {}, getRowId} = {}) {
  if (typeof getRowId !== 'function') throw new TypeError('groupRows requires getRowId');
  const byId = columnIndex(columns);
  if (new Set(groupBy).size !== groupBy.length) throw new Error('Grouping columns must be unique');
  const groupColumns = groupBy.map(id => requireColumn(byId, id));
  const specs = aggregationSpecs(aggregations, byId), ids = new Set(), roots = [];
  const rootMap = new Map(), internals = new Map();
  for (const row of rows) {
    const id = getRowId(row); checkRowId(id, ids);
    let children = roots, childrenByKey = rootMap;
    const path = [];
    for (let depth = 0; depth < groupColumns.length; depth++) {
      const column = groupColumns[depth], key = valueOf(row, column), localKey = tupleKey([key]);
      path.push(column.id, key);
      let group = childrenByKey.get(localKey);
      if (!group) {
        group = {type: 'group', id: `group:${tupleKey(path)}`, key, columnId: column.id, depth, rowCount: 0, aggregates: {}, children: []};
        children.push(group); childrenByKey.set(localKey, group);
        internals.set(group, {childrenByKey: new Map(), states: createAccumulator(specs)});
      }
      group.rowCount++;
      const internal = internals.get(group);
      accumulate(internal.states, specs, row);
      children = group.children; childrenByKey = internal.childrenByKey;
    }
    children.push({type: 'row', id, depth: groupColumns.length, row});
  }
  for (const [group, internal] of internals) group.aggregates = finishAccumulator(internal.states, specs);
  return roots;
}

/** Preorder flattening uses an explicit stack so deep trees do not overflow. */
export function flattenGroups(nodes, expandedIds = new Set()) {
  const result = [], stack = [...nodes].reverse();
  while (stack.length) {
    const node = stack.pop(); result.push(node);
    if (node.type === 'group' && (expandedIds === 'all' || expandedIds.has(node.id))) {
      for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
    }
  }
  return result;
}

/** Pivot result values are keyed by generated column IDs; grouping values remain separate. */
export function pivotRows(rows, columns, {rowGroupBy = [], pivotBy = [], values = []} = {}) {
  const byId = columnIndex(columns);
  if (!pivotBy.length || !values.length) throw new Error('Pivot requires pivotBy columns and value aggregations');
  const groups = rowGroupBy.map(id => requireColumn(byId, id)), pivots = pivotBy.map(id => requireColumn(byId, id));
  for (const list of [rowGroupBy, pivotBy]) if (new Set(list).size !== list.length) throw new Error('Pivot dimensions must be unique');
  const specs = values.map(({columnId, aggregation = 'sum'}) => {
    if (!aggregationNames.has(aggregation)) throw new Error(`Unsupported aggregation: ${aggregation}`);
    return {id: columnId, operation: aggregation, column: requireColumn(byId, columnId)};
  });
  if (new Set(values.map(({columnId, aggregation = 'sum'}) => tupleKey([columnId, aggregation]))).size !== values.length) throw new Error('Duplicate pivot value aggregation');
  const resultRows = new Map(), resultColumns = new Map();
  for (const row of rows) {
    const groupValues = groups.map(column => valueOf(row, column)), pivotValues = pivots.map(column => valueOf(row, column));
    const id = `pivot-row:${tupleKey(groupValues)}`, pivotId = tupleKey(pivotValues);
    let output = resultRows.get(id);
    if (!output) {
      output = {id, groupValues: Object.fromEntries(rowGroupBy.map((key, i) => [key, groupValues[i]])), values: {}, buckets: new Map()};
      resultRows.set(id, output);
    }
    let bucket = output.buckets.get(pivotId);
    if (!bucket) {bucket = createAccumulator(specs); output.buckets.set(pivotId, bucket);}
    accumulate(bucket, specs, row);
    specs.forEach((spec, index) => {
      const columnId = `pivot:${tupleKey([...pivotValues, spec.id, spec.operation])}`;
      if (!resultColumns.has(columnId)) resultColumns.set(columnId, {id: columnId, pivotValues, valueColumnId: spec.id, aggregation: spec.operation, specIndex: index, pivotId});
    });
  }
  const descriptors = [...resultColumns.values()];
  const result = [...resultRows.values()].map(output => {
    // Finishing each specification independently permits several operations on one value column.
    for (const descriptor of descriptors) {
      const states = output.buckets.get(descriptor.pivotId);
      output.values[descriptor.id] = states ? finishAccumulator([states[descriptor.specIndex]], [specs[descriptor.specIndex]])[descriptor.valueColumnId] : null;
    }
    const {buckets, ...row} = output; return row;
  });
  return {columns: descriptors.map(({specIndex, pivotId, ...column}) => column), rows: result};
}

/** Validate all parent chains before linking; orphan and cyclic input fails explicitly. */
export function buildTree(rows, {getRowId, getParentId}) {
  if (typeof getRowId !== 'function' || typeof getParentId !== 'function') throw new TypeError('Tree requires getRowId and getParentId');
  const nodes = new Map(), parents = new Map(), ids = new Set();
  for (const row of rows) {
    const id = getRowId(row); checkRowId(id, ids);
    nodes.set(id, {type: 'tree', id, row, depth: 0, children: []}); parents.set(id, getParentId(row));
  }
  const complete = new Set(), depths = new Map();
  for (const id of nodes.keys()) {
    if (complete.has(id)) continue;
    let current = id;
    const chain = [], visiting = new Set();
    while (current != null && !complete.has(current)) {
      if (!nodes.has(current)) throw new Error(`Unknown parent row ID: ${current}`);
      if (visiting.has(current)) throw new Error(`Tree cycle at row ID: ${current}`);
      visiting.add(current); chain.push(current); current = parents.get(current);
    }
    let depth = current == null ? -1 : depths.get(current);
    for (let i = chain.length - 1; i >= 0; i--) {depth++; depths.set(chain[i], depth); complete.add(chain[i]);}
  }
  const roots = [];
  for (const [id, node] of nodes) {
    node.depth = depths.get(id);
    const parent = parents.get(id);
    if (parent == null) roots.push(node); else nodes.get(parent).children.push(node);
  }
  return roots;
}
export function flattenTree(nodes, expandedIds = new Set()) {
  const result = [], stack = [...nodes].reverse();
  while (stack.length) {
    const node = stack.pop(); result.push(node);
    if (expandedIds === 'all' || expandedIds.has(node.id)) for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
  }
  return result;
}

export function paginateRows(rows, {page = 0, pageSize = 100} = {}) {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(pageSize) || pageSize <= 0) throw new RangeError('Page and pageSize must be nonnegative/positive integers');
  const pageCount = Math.ceil(rows.length / pageSize), currentPage = Math.min(page, Math.max(0, pageCount - 1)), start = currentPage * pageSize;
  return {rows: rows.slice(start, start + pageSize), page: currentPage, pageSize, pageCount, totalRows: rows.length, start};
}

/** Apply only persisted presentation state; executable column callbacks stay intact. */
export function applyColumnState(columns, state) {
  const byId = columnIndex(columns), seen = new Set(), ordered = [];
  if (!Array.isArray(state)) throw new TypeError('Column state must be an array');
  for (const item of state) {
    const column = requireColumn(byId, item.id);
    if (seen.has(item.id)) throw new Error(`Duplicate column state ID: ${item.id}`);
    seen.add(item.id);
    if (item.width !== undefined && (!Number.isFinite(item.width) || item.width < 48)) throw new RangeError('Column width must be at least 48');
    if (item.hidden !== undefined && typeof item.hidden !== 'boolean') throw new TypeError('Column hidden state must be boolean');
    if (item.pinned !== undefined && item.pinned !== null && item.pinned !== 'left' && item.pinned !== 'right') throw new TypeError('Column pin must be left, right or null');
    const next = {...column};
    for (const key of ['width', 'hidden', 'pinned']) if (Object.hasOwn(item, key)) next[key] = item[key];
    ordered.push(next);
  }
  for (const column of columns) if (!seen.has(column.id)) ordered.push({...column});
  return ordered;
}
export function getColumnState(columns) {
  columnIndex(columns);
  return columns.map(({id, width, hidden = false, pinned = null}) => ({id, ...(width === undefined ? {} : {width}), hidden, pinned}));
}

/** Immutable snapshots are application-owned; storing a snapshot does not clone it. */
export function createHistory(initial, {limit = 100} = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('History limit must be a positive integer');
  let current = initial;
  const past = [], future = [];
  return {
    get value() {return current;},
    get canUndo() {return past.length > 0;},
    get canRedo() {return future.length > 0;},
    commit(next) {
      if (Object.is(next, current)) return current;
      past.push(current); if (past.length > limit) past.shift();
      current = next; future.length = 0; return current;
    },
    undo() {if (past.length) {future.push(current); current = past.pop();} return current;},
    redo() {if (future.length) {past.push(current); current = future.pop();} return current;},
    clear(next = current) {past.length = 0; future.length = 0; current = next; return current;}
  };
}
