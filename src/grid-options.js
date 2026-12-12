import React, {useEffect, useRef} from 'react';
const h = React.createElement;

export const defaultLocale = Object.freeze({
  rows: 'rows', columns: 'Columns', search: 'Search rows', clearFilters: 'Clear filters',
  filter: 'Filter', all: 'All', selected: 'selected', selectAll: 'Select all rows', selectRow: 'Select row',
  previous: 'Previous', next: 'Next', first: 'First', last: 'Last', page: 'Page', of: 'of', pageSize: 'Rows per page',
  loading: 'Loading…', noRows: 'No rows', retry: 'Retry', unpinned: 'Unpinned', pinLeft: 'Pin left', pinRight: 'Pin right',
  moveLeft: 'Move left', resize: 'Resize', edit: 'Edit', density: 'Density', compact: 'Compact', comfortable: 'Comfortable', spacious: 'Spacious',
  fullscreen: 'Full screen', exitFullscreen: 'Exit full screen', actions: 'Actions', rowNumber: '#',
  expand: 'Expand details', collapse: 'Collapse details', autoSize: 'Auto size columns', resetColumns: 'Reset columns', validating: 'Validating…',
});

export function parseEditorValue(column, draft, row) {
  if (column.parse) return column.parse(String(draft), row);
  if (column.editor === 'number') {
    const value = String(draft).trim() ? Number(draft) : null;
    if (value !== null && !Number.isFinite(value)) throw new Error('Enter a finite number');
    return value;
  }
  if (column.editor === 'checkbox') {
    if (typeof draft === 'boolean') return draft;
    if (String(draft).toLowerCase() === 'true') return true;
    if (String(draft).toLowerCase() === 'false') return false;
    throw new Error('Enter true or false');
  }
  if (column.editor === 'select' && !(column.editorOptions ?? []).includes(String(draft))) throw new Error('Choose an allowed option');
  return draft;
}

/** Runs asynchronous checks with bounded concurrency and stops at the first failure. */
export async function validateChangesAsync(checks, signal, concurrency = 8) {
  let next = 0, failed = false;
  const run = async () => {
    while (next < checks.length && !failed && !signal.aborted) {
      const check = checks[next++];
      try {
        const message = await check(signal);
        if (message) throw new Error(message);
      } catch (cause) {failed = true; throw cause;}
    }
  };
  await Promise.all(Array.from({length: Math.min(concurrency, checks.length)}, run));
}

export function SelectionCheckbox({mixed, ...props}) {
  const ref = useRef(null);
  useEffect(() => {if (ref.current) ref.current.indeterminate = !!mixed;}, [mixed]);
  return h('input', {...props, ref, type: 'checkbox', 'aria-checked': mixed ? 'mixed' : props.checked});
}

/** Small inputs compile into the same typed filter engine as programmatic filters. */
export function columnFiltersToExpression(filters, columns) {
  const conditions = [];
  for (const column of columns) {
    if (!Object.prototype.hasOwnProperty.call(filters, column.id)) continue;
    const value = filters[column.id];
    if (value === undefined || value === '') continue;
    const type = column.filterType ?? 'text';
    if (type === 'number') {
      const number = Number(value);
      if (Number.isFinite(number)) conditions.push({type, columnId: column.id, operator: 'equals', value: number});
    } else if (type === 'date') conditions.push({type, columnId: column.id, operator: 'equals', value: String(value)});
    else conditions.push({type: 'text', columnId: column.id, operator: type === 'select' ? 'equals' : 'contains', value: String(value)});
  }
  return {type: 'and', conditions};
}

export function ColumnFilter({column, value, onChange, locale}) {
  if (column.filterable === false || column.internal) return null;
  const common = {'aria-label': `${locale.filter} ${column.header ?? column.id}`, value: value ?? '',
    onChange: event => onChange(event.target.value), onKeyDown: event => event.stopPropagation()};
  if (column.filterType === 'select') return h('select', common,
    h('option', {value: ''}, locale.all),
    (column.filterOptions ?? []).map(option => h('option', {key: String(option), value: String(option)}, String(option))));
  return h('input', {...common, type: ['number', 'date'].includes(column.filterType) ? column.filterType : 'search'});
}

export function resolvedColumnState(columns, state) {
  const overrides = new Map(state.map(item => [item.id, item]));
  return columns.map((column, index) => {
    const value = {...column, ...overrides.get(column.id)};
    return {id: column.id, width: Math.max(value.minWidth ?? 48, Math.min(value.width ?? 160, value.maxWidth ?? 2000)),
      hidden: !!value.hidden, pinned: value.pinned ?? null, order: value.order ?? index};
  });
}

export function validateColumnState(state, columns) {
  if (!Array.isArray(state)) throw new TypeError('Column state must be an array');
  const allowed = new Set(columns.map(column => column.id)), seen = new Set();
  return state.filter(item => allowed.has(item?.id)).map(item => {
    if (seen.has(item.id)) throw new Error(`Duplicate column state: ${item.id}`);
    seen.add(item.id);
    if (item.width !== undefined && (!Number.isFinite(item.width) || item.width < 1)) throw new RangeError('Invalid column width');
    if (item.order !== undefined && !Number.isFinite(item.order)) throw new RangeError('Invalid column order');
    if (item.pinned != null && !['left', 'right'].includes(item.pinned)) throw new TypeError('Invalid column pin');
    return {id: item.id, ...(item.width !== undefined && {width: item.width}),
      ...(item.order !== undefined && {order: item.order}), ...(item.hidden !== undefined && {hidden: !!item.hidden}),
      ...(item.pinned !== undefined && {pinned: item.pinned})};
  });
}
