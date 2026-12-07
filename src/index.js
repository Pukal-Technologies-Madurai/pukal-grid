import React, {
  useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from 'react';
import {buildRowModel, valueOf, windowRange, toCsv} from './core.js';
import {compileFilter, groupRows, flattenGroups, buildTree, flattenTree, pivotRows} from './models.js';
export * from './core.js';
export * from './models.js';
const h = React.createElement;
const EMPTY = Object.freeze([]);
const EMPTY_SET = new Set();
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function InlineEditor({row, column, value, onCommit, onCancel, onError}) {
  const [draft, setDraft] = useState(String(value ?? ''));
  const [error, setError] = useState('');
  const completed = useRef(false);
  const commit = () => {
    if (completed.current) return;
    try {
      const parsed = column.parse ? column.parse(draft, row) : draft;
      const message = column.validate?.(parsed, row);
      if (message) throw new Error(message);
      onCommit(parsed);
      completed.current = true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      onError?.(cause);
    }
  };
  return h('div', {className: 'pg-editor'},
    h('input', {
      autoFocus: true, value: draft, 'aria-label': `Edit ${column.header ?? column.id}`,
      'aria-invalid': !!error, onChange: event => {setDraft(event.target.value); setError('');},
      onBlur: commit,
      onKeyDown: event => {
        event.stopPropagation();
        if (event.key === 'Enter') {event.preventDefault(); commit();}
        if (event.key === 'Escape') {completed.current = true; onCancel();}
      },
    }),
    error && h('span', {role: 'alert', className: 'pg-edit-error'}, error));
}

/** Application data and commits remain controlled by the caller. */
export function DataGrid({
  rows = EMPTY, columns, getRowId, height = 480, rowHeight = 36, overscan = 5,
  query = '', filters, filterExpression, sort: controlledSort, onSortChange,
  selectedIds = EMPTY_SET, onSelectionChange, isRowSelectable = () => true,
  onCellEdit, onPasteCells, onEditError, ariaLabel = 'Data grid', manual = false, totalRowCount,
  columnState: controlledColumns, onColumnStateChange, showToolbar = false,
  pagination = false, pageSize = 100, page: controlledPage, onPageChange,
  groupBy = EMPTY, treeParentId, aggregations, expandedGroupIds: controlledExpanded,
  onExpandedGroupIdsChange, cellSelection = false, onCellRangeChange,
  loading = false, error, onRetry, apiRef,
  virtualRowCount, getRowAt, onViewportChange,
}) {
  if (!Number.isFinite(height) || height < 100 || !Number.isFinite(rowHeight) || rowHeight < 20) {
    throw new RangeError('height must be >= 100 and rowHeight must be >= 20');
  }
  if (typeof getRowId !== 'function') throw new TypeError('getRowId is required');
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError('pageSize must be a positive integer');
  if (virtualRowCount !== undefined && (!Number.isSafeInteger(virtualRowCount) || virtualRowCount < 0)) {
    throw new RangeError('virtualRowCount must be a nonnegative safe integer');
  }
  if (virtualRowCount !== undefined && (pagination || groupBy.length || treeParentId)) {
    throw new Error('Remote virtual rows require server-side pagination/grouping');
  }
  const [internalSort, setSort] = useState(EMPTY);
  const [internalColumns, setColumns] = useState(EMPTY);
  const [internalPage, setPage] = useState(0);
  const [internalExpanded, setExpanded] = useState(EMPTY_SET);
  const [scroll, setScroll] = useState({top: 0, physicalTop: 0, left: 0, width: 800});
  const [focus, setFocus] = useState({row: 0, col: 0});
  const [range, setRange] = useState(null);
  const [editing, setEditing] = useState(null);
  const viewport = useRef(null), pendingFocus = useRef(false);
  const cellRefs = useRef(new Map()), dragCleanup = useRef(null);
  const sort = controlledSort ?? internalSort;
  const columnState = controlledColumns ?? internalColumns;
  const expanded = controlledExpanded ?? internalExpanded;

  const displayColumns = useMemo(() => {
    const ids = new Set();
    for (const column of columns) {
      if (ids.has(column.id)) throw new Error(`Duplicate column ID: ${column.id}`);
      ids.add(column.id);
    }
    const states = new Map(columnState.map(item => [item.id, item]));
    return columns.map((column, index) => ({...column, ...states.get(column.id), originalIndex: index}))
      .filter(column => !column.hidden)
      .sort((a, b) => (a.order ?? a.originalIndex) - (b.order ?? b.originalIndex));
  }, [columns, columnState]);
  const filteredRows = useMemo(() => {
    if (manual || !filterExpression) return rows;
    return rows.filter(compileFilter(filterExpression, columns));
  }, [rows, columns, filterExpression, manual]);
  const model = useMemo(() => manual ? rows : buildRowModel(filteredRows, columns, {sort, filters, query}),
    [rows, filteredRows, columns, sort, filters, query, manual]);
  const hierarchy = useMemo(() => {
    if (treeParentId) {
      // Validate the source tree, then retain ancestors of matching descendants.
      const tree = buildTree(rows, {getRowId, getParentId: treeParentId});
      let treeRows = model;
      if (model.length !== rows.length) {
        const source = new Map(rows.map(row => [getRowId(row), row]));
        const matched = new Set(model.map(getRowId));
        const keep = new Set(matched);
        for (const row of model) {
          let parent = treeParentId(row);
          while (parent != null && !keep.has(parent)) {
            keep.add(parent);
            parent = treeParentId(source.get(parent));
          }
        }
        treeRows = [...model, ...rows.filter(row => keep.has(getRowId(row)) && !matched.has(getRowId(row)))];
      }
      const visibleTree = treeRows === rows ? tree : buildTree(treeRows, {getRowId, getParentId: treeParentId});
      return visibleTree;
    }
    return groupBy.length ? groupRows(model, columns, {groupBy, aggregations, getRowId}) : null;
  }, [rows, model, columns, groupBy, treeParentId, aggregations, getRowId]);
  const nodes = useMemo(() => {
    if (!hierarchy) return null;
    return treeParentId ? flattenTree(hierarchy, expanded)
      .map(node => ({...node, type: 'row', treeChildren: node.children.length > 0}))
      : flattenGroups(hierarchy, expanded);
  }, [hierarchy, expanded, treeParentId]);
  const sourceCount = virtualRowCount ?? nodes?.length ?? model.length;
  const requestedPage = controlledPage ?? internalPage;
  const pageCount = Math.max(1, Math.ceil(sourceCount / pageSize));
  const page = clamp(requestedPage, 0, pageCount - 1);
  const pageOffset = pagination ? page * pageSize : 0;
  const count = pagination ? Math.max(0, Math.min(pageSize, sourceCount - pageOffset)) : sourceCount;
  const entryAt = index => {
    const sourceIndex = index + pageOffset;
    if (nodes) return nodes[sourceIndex];
    const row = getRowAt ? getRowAt(sourceIndex) : model[sourceIndex];
    return row === undefined ? {type: 'loading', id: `loading:${sourceIndex}`, depth: 0}
      : {type: 'row', row, id: getRowId(row), depth: 0};
  };
  const footerHeight = pagination ? 40 : 0;
  const toolbarHeight = showToolbar ? 40 : 0;
  const bodyHeight = Math.max(1, height - rowHeight - footerHeight - toolbarHeight);
  const logicalHeight = count * rowHeight;
  const physicalHeight = Math.min(logicalHeight, 8_000_000);
  const scrollScale = Math.max(1, (logicalHeight - bodyHeight) / Math.max(1, physicalHeight - bodyHeight));
  const {start, end} = windowRange(count, scroll.top, bodyHeight, rowHeight, overscan);
  const layout = useMemo(() => {
    let left = 0, pinnedLeft = 0, pinnedRight = 0;
    const items = displayColumns.map((column, index) => {
      const width = clamp(column.width ?? 160, column.minWidth ?? 48, column.maxWidth ?? 2000);
      const item = {column, index, left, width, pinOffset: 0};
      left += width;
      if (column.pinned === 'left') {item.pinOffset = pinnedLeft; pinnedLeft += width;}
      return item;
    });
    for (let i = items.length - 1; i >= 0; i--) if (items[i].column.pinned === 'right') {
      items[i].pinOffset = pinnedRight; pinnedRight += items[i].width;
    }
    return {items, width: left, pinnedLeft, pinnedRight};
  }, [displayColumns]);
  const visible = layout.items.filter(item => item.column.pinned ||
    (item.left + item.width >= scroll.left - 160 && item.left <= scroll.left + scroll.width + 160));
  const syncScroll = useCallback(() => {
    const el = viewport.current;
    if (el) setScroll({width: el.clientWidth, physicalTop: el.scrollTop,
      top: el.scrollTop * scrollScale, left: el.scrollLeft});
  }, [scrollScale]);
  useEffect(() => {
    const el = viewport.current;
    syncScroll();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncScroll);
      return () => window.removeEventListener('resize', syncScroll);
    }
    const observer = new ResizeObserver(syncScroll);
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncScroll]);
  useEffect(() => () => dragCleanup.current?.(), []);
  useEffect(() => {onViewportChange?.({start: start + pageOffset, end: end + pageOffset});},
    [start, end, pageOffset, onViewportChange]);
  useEffect(() => {
    // A filtered/page-changed model may be shorter than the prior scroll position.
    const el = viewport.current;
    const limit = Math.max(0, physicalHeight - bodyHeight);
    if (el && el.scrollTop > limit) {el.scrollTop = limit; syncScroll();}
  }, [physicalHeight, bodyHeight, syncScroll]);
  useEffect(() => {
    if (pendingFocus.current) {
      const cell = cellRefs.current.get(`${focus.row}:${focus.col}`);
      if (cell) {cell.focus({preventScroll: true}); pendingFocus.current = false;}
    }
  }, [focus, start, end, scroll.left, editing]);

  const changeColumn = (id, patch) => {
    const existing = columnState.find(item => item.id === id);
    const next = [...columnState.filter(item => item.id !== id), {id, ...existing, ...patch}];
    if (controlledColumns === undefined) setColumns(next);
    onColumnStateChange?.(next);
  };
  const reorderColumn = (sourceId, targetId) => {
    if (sourceId === targetId || !columns.some(column => column.id === sourceId)) return;
    const ordered = [...columns].sort((a, b) => {
      const stateA = columnState.find(item => item.id === a.id);
      const stateB = columnState.find(item => item.id === b.id);
      return (stateA?.order ?? columns.indexOf(a)) - (stateB?.order ?? columns.indexOf(b));
    }).map(column => column.id).filter(id => id !== sourceId);
    const targetIndex = ordered.indexOf(targetId);
    if (targetIndex < 0) return;
    ordered.splice(targetIndex, 0, sourceId);
    const next = ordered.map((id, order) => ({...columnState.find(item => item.id === id), id, order}));
    if (controlledColumns === undefined) setColumns(next);
    onColumnStateChange?.(next);
  };
  const setExpandedIds = next => {
    if (controlledExpanded === undefined) setExpanded(next);
    onExpandedGroupIdsChange?.(next);
  };
  const toggleGroup = id => {
    const next = new Set(expanded === 'all' ? nodes.filter(n => n.type === 'group' || n.treeChildren).map(n => n.id) : expanded);
    if (next.has(id)) next.delete(id); else next.add(id);
    setExpandedIds(next);
  };
  const selectRow = entry => {
    if (entry.type !== 'row' || !isRowSelectable(entry.row)) return;
    const next = new Set(selectedIds);
    if (next.has(entry.id)) next.delete(entry.id); else next.add(entry.id);
    onSelectionChange?.(next);
  };
  const changePage = next => {
    next = clamp(next, 0, pageCount - 1);
    if (controlledPage === undefined) setPage(next);
    onPageChange?.(next);
    viewport.current.scrollTop = 0;
    syncScroll();
  };
  const moveFocus = (row, col, extend = false) => {
    const next = {row: clamp(row, 0, Math.max(0, count - 1)), col: clamp(col, 0, Math.max(0, layout.items.length - 1))};
    pendingFocus.current = true;
    setFocus(next);
    if (cellSelection) {
      const selection = {anchor: extend ? (range?.anchor ?? focus) : next, focus: next};
      setRange(selection); onCellRangeChange?.(selection);
    }
    const el = viewport.current, top = next.row * rowHeight;
    const logicalTop = el.scrollTop * scrollScale;
    if (top < logicalTop) el.scrollTop = top / scrollScale;
    else if (top + rowHeight > logicalTop + bodyHeight) el.scrollTop = (top + rowHeight - bodyHeight) / scrollScale;
    const item = layout.items[next.col];
    if (item && !item.column.pinned) {
      if (item.left < el.scrollLeft + layout.pinnedLeft) el.scrollLeft = Math.max(0, item.left - layout.pinnedLeft);
      else if (item.left + item.width > el.scrollLeft + el.clientWidth - layout.pinnedRight) {
        el.scrollLeft = item.left + item.width - el.clientWidth + layout.pinnedRight;
      }
    }
    syncScroll();
  };
  const beginEdit = (entry, column) => {
    if (entry.type === 'row' && column.editable && onCellEdit) setEditing({id: entry.id, columnId: column.id});
  };
  const copySelection = async () => {
    if (!navigator.clipboard?.writeText) return false;
    const a = range?.anchor ?? focus, b = range?.focus ?? focus;
    const lines = [];
    for (let rowIndex = Math.min(a.row, b.row); rowIndex <= Math.max(a.row, b.row); rowIndex++) {
      const entry = entryAt(rowIndex);
      if (entry?.type !== 'row') continue;
      lines.push(layout.items.slice(Math.min(a.col, b.col), Math.max(a.col, b.col) + 1)
        .map(({column}) => String(valueOf(entry.row, column) ?? '').replace(/[\t\r\n]/g, ' ')).join('\t'));
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    return true;
  };
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      scrollToRow: index => moveFocus(index, focus.col),
      setColumnState: next => {if (controlledColumns === undefined) setColumns(next); onColumnStateChange?.(next);},
      getDisplayedRowCount: () => count,
      getColumnState: () => columnState,
      exportCsv: options => toCsv(model, displayColumns, options),
      copySelection,
    };
    return () => {apiRef.current = null;};
  });
  const keyDown = (event, rowIndex, item, entry) => {
    if (event.target.tagName === 'INPUT') return;
    const key = event.key;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'c') {
      event.preventDefault(); copySelection().catch(onEditError ?? (() => {})); return;
    }
    if (key === 'Enter' || key === 'F2') {event.preventDefault(); beginEdit(entry, item.column); return;}
    if (key === ' ' && onSelectionChange) {event.preventDefault(); selectRow(entry); return;}
    const commands = {
      ArrowDown: [rowIndex + 1, item.index], ArrowUp: [rowIndex - 1, item.index],
      ArrowLeft: [rowIndex, item.index - 1], ArrowRight: [rowIndex, item.index + 1],
      PageDown: [rowIndex + Math.max(1, Math.floor(bodyHeight / rowHeight)), item.index],
      PageUp: [rowIndex - Math.max(1, Math.floor(bodyHeight / rowHeight)), item.index],
      Home: [event.ctrlKey || event.metaKey ? 0 : rowIndex, 0],
      End: [event.ctrlKey || event.metaKey ? count - 1 : rowIndex, layout.items.length - 1],
    };
    if (commands[key]) {event.preventDefault(); moveFocus(...commands[key], event.shiftKey);}
  };
  const cellStyle = (item, header = false) => ({
    position: 'absolute', width: item.width, height: rowHeight,
    left: item.column.pinned === 'left' ? scroll.left + item.pinOffset
      : item.column.pinned === 'right' ? scroll.left + scroll.width - item.pinOffset - item.width : item.left,
    zIndex: item.column.pinned ? 2 : 0,
    background: item.column.pinned ? (header ? 'var(--pg-header)' : 'var(--pg-background)') : undefined,
  });
  const pasteCells = event => {
    if (!onPasteCells || event.target.tagName === 'INPUT') return;
    const text = event.clipboardData?.getData('text/plain');
    if (text == null) return;
    event.preventDefault();
    try {
      const changes = [];
      const lines = text.replaceAll('\r\n', '\n').replace(/\n$/, '').split('\n');
      if (lines.length > 10000) throw new RangeError('Paste supports at most 10000 rows per operation');
      for (let r = 0; r < lines.length && focus.row + r < count; r++) {
        const entry = entryAt(focus.row + r);
        if (entry.type !== 'row') continue;
        const values = lines[r].split('\t');
        for (let c = 0; c < values.length && focus.col + c < displayColumns.length; c++) {
          const column = displayColumns[focus.col + c];
          if (!column.editable) continue;
          const value = column.parse ? column.parse(values[c], entry.row) : values[c];
          const message = column.validate?.(value, entry.row);
          if (message) throw new Error(message);
          changes.push({id: entry.id, row: entry.row, columnId: column.id, value});
        }
      }
      // Commit the validated batch once; an error never partially commits the paste.
      onPasteCells(changes);
    } catch (cause) {onEditError?.(cause);}
  };
  const startResize = (event, item) => {
    if (event.button !== 0) return;
    event.preventDefault();
    dragCleanup.current?.();
    const x = event.clientX;
    const move = pointer => changeColumn(item.column.id, {
      width: clamp(item.width + pointer.clientX - x, item.column.minWidth ?? 48, item.column.maxWidth ?? 2000),
    });
    const finish = () => {window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', finish);};
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', finish, {once: true});
    dragCleanup.current = finish;
  };
  const visibleRows = [];
  for (let index = start; index < end; index++) {
    const entry = entryAt(index);
    if (!entry) continue;
    visibleRows.push(h('div', {
      role: 'row', key: `${entry.type}:${entry.id}`, 'aria-rowindex': index + pageOffset + 2,
      'aria-selected': entry.type === 'row' ? selectedIds.has(entry.id) : undefined,
      'aria-level': groupBy.length || treeParentId ? entry.depth + 1 : undefined,
      'aria-expanded': entry.type === 'group' || entry.treeChildren ? expanded === 'all' || expanded.has(entry.id) : undefined,
      className: `sg-row${entry.type === 'group' ? ' pg-group' : ''}`,
      style: {position: 'absolute', top: index * rowHeight - scroll.top + scroll.physicalTop,
        width: Math.max(layout.width, scroll.width), height: rowHeight},
    }, visible.map(item => {
      const column = item.column;
      const value = entry.type === 'row' ? valueOf(entry.row, column) : entry.aggregates?.[column.id];
      const isEditing = editing?.id === entry.id && editing?.columnId === column.id;
      const inRange = range && index >= Math.min(range.anchor.row, range.focus.row) && index <= Math.max(range.anchor.row, range.focus.row)
        && item.index >= Math.min(range.anchor.col, range.focus.col) && item.index <= Math.max(range.anchor.col, range.focus.col);
      let content;
      if (entry.type === 'loading') content = h('span', {className: 'pg-loading-cell'}, 'Loading…');
      else if ((entry.type === 'group' || entry.treeChildren) && item.index === 0) content = h('button', {
        type: 'button', className: 'pg-group-toggle', style: {paddingLeft: 8 + entry.depth * 16},
        'aria-expanded': expanded === 'all' || expanded.has(entry.id),
        onClick: () => toggleGroup(entry.id),
      }, expanded === 'all' || expanded.has(entry.id) ? '▾ ' : '▸ ', entry.treeChildren ? String(value ?? '') : String(entry.key ?? '(empty)'), entry.treeChildren ? '' : ` (${entry.rowCount})`);
      else if (isEditing) content = h(InlineEditor, {
        row: entry.row, column, value, onError: onEditError,
        onCommit: next => {onCellEdit({id: entry.id, row: entry.row, columnId: column.id, value: next}); setEditing(null); pendingFocus.current = true;},
        onCancel: () => {setEditing(null); pendingFocus.current = true;},
      });
      else content = entry.type === 'row' && column.render
        ? column.render({row: entry.row, value, rowId: entry.id})
        : column.format ? column.format(value, entry.row) : String(value ?? '');
      return h('div', {
        role: 'gridcell', key: column.id, 'aria-colindex': item.index + 1,
        tabIndex: index === Math.min(focus.row, count - 1) && item.index === Math.min(focus.col, layout.items.length - 1) ? 0 : -1,
        className: `sg-cell${inRange ? ' pg-cell-selected' : ''}`, style: cellStyle(item),
        ref: element => {const key = `${index}:${item.index}`; if (element) cellRefs.current.set(key, element); else cellRefs.current.delete(key);},
        onFocus: () => setFocus({row: index, col: item.index}),
        onClick: event => {setFocus({row: index, col: item.index}); if (cellSelection) {
          const next = {anchor: event.shiftKey && range ? range.anchor : {row: index, col: item.index}, focus: {row: index, col: item.index}};
          setRange(next); onCellRangeChange?.(next);
        }},
        onKeyDown: event => keyDown(event, index, item, entry),
        onDoubleClick: () => beginEdit(entry, column),
      }, item.index === 0 && onSelectionChange && entry.type === 'row' && h('input', {
        type: 'checkbox', className: 'pg-select', checked: selectedIds.has(entry.id),
        disabled: !isRowSelectable(entry.row), 'aria-label': `Select row ${entry.id}`,
        onChange: () => selectRow(entry), onDoubleClick: event => event.stopPropagation(),
      }), content);
    })));
  }
  return h('div', {
    className: 'sg-grid', role: groupBy.length || treeParentId ? 'treegrid' : 'grid', 'aria-label': ariaLabel,
    'aria-rowcount': (totalRowCount ?? sourceCount) + 1, 'aria-colcount': displayColumns.length,
    'aria-busy': loading, style: {height}, onPaste: pasteCells,
  },
  showToolbar && h('div', {className: 'pg-toolbar'},
    h('span', null, `${sourceCount.toLocaleString()} rows`),
    h('details', {className: 'pg-column-menu'}, h('summary', null, 'Columns'),
      h('div', {className: 'pg-column-options'}, columns.map(column => {
        const state = columnState.find(item => item.id === column.id) ?? column;
        return h('label', {key: column.id}, h('input', {type: 'checkbox', checked: !state.hidden,
          onChange: event => changeColumn(column.id, {hidden: !event.target.checked})}), column.header ?? column.id,
        h('button', {type: 'button', 'aria-label': `Move ${column.header ?? column.id} left`,
          onClick: () => {const at = displayColumns.findIndex(item => item.id === column.id); if (at > 0) reorderColumn(column.id, displayColumns[at - 1].id);}}, '←'),
        h('select', {'aria-label': `Pin ${column.header ?? column.id}`, value: state.pinned ?? '',
          onChange: event => changeColumn(column.id, {pinned: event.target.value || null})},
          h('option', {value: ''}, 'Unpinned'), h('option', {value: 'left'}, 'Pin left'), h('option', {value: 'right'}, 'Pin right')));
      })))),
  h('div', {role: 'row', 'aria-rowindex': 1, className: 'sg-header', style: {height: rowHeight}},
    h('div', {style: {position: 'relative', width: layout.width, transform: `translateX(${-scroll.left}px)`}},
      visible.map(item => {
        const column = item.column, rule = sort.find(s => s.id === column.id);
        return h('div', {role: 'columnheader', key: column.id, 'aria-colindex': item.index + 1,
          draggable: true,
          onDragStart: event => event.dataTransfer.setData('application/x-pukal-column', column.id),
          onDragOver: event => {if ([...event.dataTransfer.types].includes('application/x-pukal-column')) event.preventDefault();},
          onDrop: event => {event.preventDefault(); reorderColumn(event.dataTransfer.getData('application/x-pukal-column'), column.id);},
          'aria-sort': rule ? (rule.direction === 'asc' ? 'ascending' : 'descending') : 'none', style: cellStyle(item, true)},
          h('button', {type: 'button', disabled: column.sortable === false,
            onClick: event => {
              if (column.sortable === false) return;
              const next = rule?.direction === 'desc' ? null : {id: column.id, direction: rule ? 'desc' : 'asc'};
              const rules = event.shiftKey ? sort.filter(s => s.id !== column.id) : [];
              if (next) rules.push(next);
              if (controlledSort === undefined) setSort(rules);
              onSortChange?.(rules);
            }}, column.header ?? column.id, rule ? (rule.direction === 'asc' ? ' ↑' : ' ↓') : ''),
          column.resizable !== false && h('div', {role: 'separator', tabIndex: 0, className: 'pg-resize',
            'aria-label': `Resize ${column.header ?? column.id}`, 'aria-orientation': 'vertical',
            'aria-valuemin': column.minWidth ?? 48, 'aria-valuemax': column.maxWidth ?? 2000, 'aria-valuenow': item.width,
            onPointerDown: event => startResize(event, item),
            onKeyDown: event => {if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault(); changeColumn(column.id, {width: clamp(item.width + (event.key === 'ArrowLeft' ? -10 : 10), column.minWidth ?? 48, column.maxWidth ?? 2000)});
            }},
          }));
      }))),
  h('div', {ref: viewport, className: 'sg-viewport', onScroll: syncScroll,
    style: {height: bodyHeight, overflow: 'auto', position: 'relative'}},
    h('div', {role: 'rowgroup', style: {height: physicalHeight, width: Math.max(layout.width, 1), position: 'relative'}}, visibleRows)),
  pagination && h('nav', {className: 'pg-pagination', 'aria-label': 'Grid pagination'},
    h('button', {type: 'button', disabled: page === 0, onClick: () => changePage(page - 1)}, 'Previous'),
    h('span', {'aria-live': 'polite'}, `Page ${page + 1} of ${pageCount}`),
    h('button', {type: 'button', disabled: page >= pageCount - 1, onClick: () => changePage(page + 1)}, 'Next')),
  error && h('div', {role: 'alert', className: 'pg-overlay'}, String(error.message ?? error),
    onRetry && h('button', {type: 'button', onClick: onRetry}, 'Retry')),
  !error && loading && !count && h('div', {role: 'status', className: 'pg-overlay'}, 'Loading…'),
  !error && !loading && !count && h('div', {role: 'status', className: 'pg-overlay'}, 'No rows'));
}

/** Bounded remote row loading; datasource owns caching and request cancellation. */
export function RemoteDataGrid({datasource, totalRowCount, ...props}) {
  const snapshot = useSyncExternalStore(datasource.subscribe, datasource.getSnapshot, datasource.getSnapshot);
  const [loadError, setLoadError] = useState(null);
  const [windowRows, setWindowRows] = useState(null);
  const [estimate, setEstimate] = useState(null);
  const rangeRef = useRef(null), requestRef = useRef(null), sourceRef = useRef(datasource);
  sourceRef.current = datasource;
  const generation = snapshot.generation;
  const loadRange = useCallback(range => {
    if (datasource.getSnapshot().disposed) {setLoadError(new Error('Datasource is disposed')); return;}
    rangeRef.current = range;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoadError(null);
    const current = () => !controller.signal.aborted && sourceRef.current === datasource
      && datasource.getSnapshot().generation === generation;
    datasource.getRows(range.start, range.end, {signal: controller.signal})
      .then(rows => {
        if (!current()) return;
        // Keep the visible result even if a deliberately tiny LRU evicts its blocks.
        setWindowRows({source: datasource, generation, start: range.start, rows});
        if (datasource.getSnapshot().rowCount === undefined && totalRowCount === undefined) {
          setEstimate(previous => ({source: datasource, generation,
            count: Math.max(previous?.source === datasource && previous.generation === generation
              ? previous.count : datasource.blockSize, range.end + datasource.blockSize)}));
        }
      })
      .catch(error => {if (current() && error?.name !== 'AbortError') setLoadError(error);});
  }, [datasource, generation, totalRowCount]);
  useEffect(() => () => requestRef.current?.abort(), [datasource]);
  const rowCount = snapshot.rowCount ?? totalRowCount ??
    (estimate?.source === datasource && estimate.generation === generation ? estimate.count : datasource.blockSize);
  const rowAt = index => {
    if (windowRows?.source === datasource && windowRows.generation === generation
      && index >= windowRows.start && index < windowRows.start + windowRows.rows.length) {
      return windowRows.rows[index - windowRows.start];
    }
    return datasource.peekRow(index);
  };
  return h(DataGrid, {...props, manual: true,
    totalRowCount: snapshot.rowCount ?? totalRowCount,
    virtualRowCount: rowCount, getRowAt: rowAt, onViewportChange: loadRange,
    loading: snapshot.loading > 0, error: snapshot.disposed ? new Error('Datasource is disposed') : loadError ?? snapshot.error,
    onRetry: () => {if (rangeRef.current) loadRange(rangeRef.current);},
  });
}

const pivotId = row => row.id;
/** Converts the pure pivot result into ordinary virtualized grid rows. */
export function PivotGrid({rows, columns, rowGroupBy = EMPTY, pivotBy, values, ...props}) {
  const pivot = useMemo(() => pivotRows(rows, columns, {rowGroupBy, pivotBy, values}),
    [rows, columns, rowGroupBy, pivotBy, values]);
  const pivotColumns = useMemo(() => [
    ...rowGroupBy.map(id => ({id, header: columns.find(c => c.id === id)?.header ?? id,
      valueGetter: row => row.groupValues[id]})),
    ...pivot.columns.map(column => ({id: column.id,
      header: [...column.pivotValues.map(value => String(value ?? '(empty)')), column.valueColumnId, column.aggregation].join(' / '),
      valueGetter: row => row.values[column.id]})),
  ], [pivot, columns, rowGroupBy]);
  return h(DataGrid, {...props, rows: pivot.rows, columns: pivotColumns, getRowId: pivotId});
}
