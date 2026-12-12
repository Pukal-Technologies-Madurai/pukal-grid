import React, {
  useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
} from 'react';
import {buildRowModel, valueOf, windowRange, toCsv} from './core.js';
import {compileFilter, groupRows, flattenGroups, buildTree, flattenTree, pivotRows} from './models.js';
import {ColumnFilter, SelectionCheckbox, columnFiltersToExpression, defaultLocale, resolvedColumnState, validateColumnState, parseEditorValue, validateChangesAsync} from './grid-options.js';
import {createRowLayout} from './row-layout.js';
import {compileColumnGroups, headerGroupRows, resolveColumnGroups} from './header-groups.js';
export * from './core.js';
export * from './models.js';
export {useGridHistory} from './editing.js';
export {defaultLocale} from './grid-options.js';
const h = React.createElement;
const EMPTY = Object.freeze([]);
const EMPTY_SET = new Set();
const EMPTY_OBJECT = Object.freeze({});
const selectable = () => true;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const canEdit = (column, row) => typeof column.editable === 'function' ? column.editable(row) : !!column.editable;
const isInteractive = event => event.target !== event.currentTarget &&
  event.target.closest?.('input,select,textarea,button,a,[contenteditable="true"],[role="button"]');

function InlineEditor({row, column, value, onCommit, onCancel, onError, onPendingChange, locale}) {
  const [draft, setDraft] = useState(column.editor === 'checkbox' ? !!value : String(value ?? ''));
  const [error, setError] = useState('');
  const [validating, setValidating] = useState(false);
  const completed = useRef(false), pending = useRef(null), wrapper = useRef(null);
  const settle = () => {pending.current = null; setValidating(false); onPendingChange(false);};
  const fail = cause => {setError(cause instanceof Error ? cause.message : String(cause)); onError?.(cause);};
  useEffect(() => () => {
    if (pending.current) {pending.current.abort(); pending.current = null; onPendingChange(false);}
  }, []);
  // A blur commit must not pull focus back from wherever the user went.
  const commit = refocus => {
    if (completed.current || pending.current) return;
    try {
      const parsed = parseEditorValue(column, draft, row);
      const message = column.validate?.(parsed, row);
      if (message) throw new Error(message);
      if (!column.validateAsync) {onCommit(parsed, refocus); completed.current = true; return;}
      const controller = new AbortController();
      pending.current = controller; setError(''); setValidating(true); onPendingChange(true);
      Promise.resolve().then(() => column.validateAsync(parsed, row, {signal: controller.signal})).then(result => {
        if (controller.signal.aborted) return;
        if (result) throw new Error(result);
        const keepFocus = !!wrapper.current?.contains(document.activeElement);
        settle(); onCommit(parsed, keepFocus); completed.current = true;
      }).catch(cause => {if (!controller.signal.aborted) {settle(); fail(cause);}});
    } catch (cause) {fail(cause);}
  };
  // Changing the draft makes an in-flight answer irrelevant.
  const change = next => {
    if (pending.current) {pending.current.abort(); settle();}
    setDraft(next); setError('');
  };
  const inputProps = {
      autoFocus: true, 'aria-label': `${locale.edit} ${column.header ?? column.id}`,
      'aria-invalid': !!error, 'aria-busy': validating || undefined,
      onChange: event => change(column.editor === 'checkbox' ? event.target.checked : event.target.value),
      onBlur: () => commit(false),
      onKeyDown: event => {
        event.stopPropagation();
        if (event.key === 'Enter') {event.preventDefault(); commit(true);}
        if (event.key === 'Escape') {completed.current = true; onCancel();}
      },
    };
  const editor = column.renderEditor ? column.renderEditor({row, value: draft, onChange: change, onCommit: () => commit(true), onCancel, error, validating})
    : column.editor === 'select' ? h('select', {...inputProps, value: draft}, (column.editorOptions ?? []).map(option =>
      h('option', {key: String(option), value: String(option)}, String(option))))
    : h('input', {...inputProps, type: column.editor ?? 'text', ...(column.editor === 'checkbox' ? {checked: draft} : {value: draft})});
  return h('div', {ref: wrapper, className: 'pg-editor'}, editor,
    validating && h('span', {role: 'status', className: 'pg-edit-status'}, locale.validating),
    error && h('span', {role: 'alert', className: 'pg-edit-error'}, error));
}

function assertUniqueRowIds(rows, getRowId) {
  const ids = new Set();
  for (const row of rows) {
    const id = getRowId(row);
    if (!['string', 'number'].includes(typeof id) || (typeof id === 'number' && !Number.isFinite(id))) throw new TypeError('Row IDs must be strings or finite numbers');
    if (ids.has(id)) throw new Error(`Duplicate row ID: ${id}`);
    ids.add(id);
  }
}

/** Application data and commits remain controlled by the caller. */
export function DataGrid({
  rows = EMPTY, columns, getRowId, height = 480, rowHeight: requestedRowHeight, overscan = 5,
  query: controlledQuery, onQueryChange, filters, filterExpression, sort: controlledSort, onSortChange,
  selectedIds: controlledSelected, onSelectionChange, enableRowSelection = false, isRowSelectable = selectable, selectionMode = 'multiple', selectAllMode = 'filtered',
  onCellEdit, onPasteCells, onEditError, ariaLabel = 'Data grid', manual = false, totalRowCount,
  columnState: controlledColumns, onColumnStateChange, showToolbar = false,
  pagination = false, pageSize: controlledPageSize, page: controlledPage, onPageChange, onPageSizeChange, pageSizeOptions,
  groupBy = EMPTY, treeParentId, aggregations, expandedGroupIds: controlledExpanded,
  onExpandedGroupIdsChange, cellSelection = false, onCellRangeChange,
  loading = false, error, onRetry, apiRef,
  virtualRowCount, getRowAt, onViewportChange,
  showQuickFilter = false, showColumnFilters = false, columnFilters: controlledFilters, onColumnFiltersChange,
  showRowNumbers = false, renderRowActions, onRowClick, onCellClick, onCellContextMenu,
  density: controlledDensity, onDensityChange, showDensitySelector = false, enableFullscreen = false,
  localeText = EMPTY_OBJECT, theme = 'light', renderToolbar, className = '', style, initialState,
  renderDetailPanel, detailRowHeight = 180, expandedDetailIds: controlledDetails, onExpandedDetailIdsChange,
  pinnedTopRows = EMPTY, pinnedBottomRows = EMPTY,
  columnGroups = EMPTY, openColumnGroupIds: controlledOpenGroups, onOpenColumnGroupIdsChange,
}) {
  const locale = useMemo(() => ({...defaultLocale, ...localeText}), [localeText]);
  const [internalDensity, setDensity] = useState(initialState?.density ?? 'comfortable');
  const density = controlledDensity ?? internalDensity;
  const rowHeight = requestedRowHeight ?? ({compact: 28, comfortable: 36, spacious: 48}[density] ?? 36);
  const [internalPageSize, setPageSize] = useState(initialState?.pageSize ?? 100);
  const pageSize = controlledPageSize ?? internalPageSize;
  const [internalQuery, setQuery] = useState(initialState?.query ?? '');
  const query = controlledQuery ?? internalQuery;
  const [internalFilters, setFilters] = useState(initialState?.columnFilters ?? EMPTY_OBJECT);
  const columnFilters = controlledFilters ?? internalFilters;
  const [internalSelected, setSelected] = useState(() => new Set(initialState?.selectedIds ?? []));
  const selectedIds = controlledSelected ?? internalSelected;
  const selectionEnabled = enableRowSelection || !!onSelectionChange;
  const [internalDetails, setDetails] = useState(EMPTY_SET);
  const expandedDetails = controlledDetails ?? internalDetails;
  const [fullscreen, setFullscreen] = useState(false);
  const gridRef = useRef(null);
  const toolbarRef = useRef(null);
  const [measuredToolbarHeight, setToolbarHeight] = useState(48);
  if (!Number.isFinite(height) || height < 100 || !Number.isFinite(rowHeight) || rowHeight < 20) {
    throw new RangeError('height must be >= 100 and rowHeight must be >= 20');
  }
  if (typeof getRowId !== 'function') throw new TypeError('getRowId is required');
  if (!Number.isFinite(overscan) || overscan < 0) throw new RangeError('overscan must be finite and nonnegative');
  if (pageSizeOptions?.some(value => !Number.isInteger(value) || value < 1)) throw new RangeError('Page sizes must be positive integers');
  if (renderDetailPanel && virtualRowCount !== undefined) throw new Error('Detail panels currently require client rows');
  if (!Number.isFinite(detailRowHeight) || detailRowHeight < 20) throw new RangeError('detailRowHeight must be at least 20');
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError('pageSize must be a positive integer');
  if (virtualRowCount !== undefined && (!Number.isSafeInteger(virtualRowCount) || virtualRowCount < 0)) {
    throw new RangeError('virtualRowCount must be a nonnegative safe integer');
  }
  if (virtualRowCount !== undefined && (pagination || groupBy.length || treeParentId)) {
    throw new Error('Remote virtual rows require server-side pagination/grouping');
  }
  const [internalSort, setSort] = useState(initialState?.sort ?? EMPTY);
  const [internalColumns, setColumns] = useState(() => validateColumnState(initialState?.columns ?? EMPTY, columns));
  const [internalPage, setPage] = useState(initialState?.page ?? 0);
  const [internalExpanded, setExpanded] = useState(EMPTY_SET);
  const [scroll, setScroll] = useState({top: 0, physicalTop: 0, left: 0, width: 800});
  const [focus, setFocus] = useState({row: 0, col: 0});
  const [range, setRange] = useState(null);
  const [editing, setEditing] = useState(null);
  const viewport = useRef(null), pendingFocus = useRef(false);
  const validationPending = useRef(false), pasteRequest = useRef(null), previousCount = useRef(0);
  const [pasting, setPasting] = useState(false);
  const groupModel = useMemo(() => compileColumnGroups(columnGroups, columns), [columnGroups, columns]);
  const [internalOpenGroups, setOpenGroups] = useState(() => new Set(initialState?.openColumnGroups ??
    [...groupModel.byId.values()].filter(group => group.openByDefault).map(group => group.id)));
  const openGroups = controlledOpenGroups ?? internalOpenGroups;
  const cellRefs = useRef(new Map()), dragCleanup = useRef(null);
  const sort = controlledSort ?? internalSort;
  const columnState = controlledColumns ?? internalColumns;
  const expanded = controlledExpanded ?? internalExpanded;
  const allColumns = useMemo(() => [
    ...(showRowNumbers ? [{id: '__pg_row_number', header: locale.rowNumber, width: 72, sortable: false, filterable: false, internal: true}] : []),
    ...columns,
    ...(renderRowActions ? [{id: '__pg_actions', header: locale.actions, width: 160, sortable: false, filterable: false, internal: true, render: renderRowActions}] : []),
  ], [columns, showRowNumbers, renderRowActions, locale]);

  // Validate identity once for each immutable input, never on every scroll frame.
  useMemo(() => assertUniqueRowIds(rows, getRowId), [rows, getRowId]);
  // A pinned row may intentionally repeat a body row, so each section is checked separately.
  useMemo(() => assertUniqueRowIds(pinnedTopRows, getRowId), [pinnedTopRows, getRowId]);
  useMemo(() => assertUniqueRowIds(pinnedBottomRows, getRowId), [pinnedBottomRows, getRowId]);

  const {displayColumns, expandableGroups} = useMemo(() => {
    const ids = new Set();
    for (const column of allColumns) {
      if (typeof column.id !== 'string' || !column.id) throw new TypeError('Column IDs must be nonempty strings');
      if (ids.has(column.id)) throw new Error(`Duplicate column ID: ${column.id}`);
      ids.add(column.id);
    }
    const states = new Map(columnState.map(item => [item.id, item]));
    const pinOrder = value => value === 'left' ? 0 : value === 'right' ? 2 : 1;
    const resolved = allColumns.map((column, index) => ({...column, ...states.get(column.id), originalIndex: index}));
    const groupState = resolveColumnGroups(groupModel, resolved, openGroups);
    return {expandableGroups: groupState.expandable, displayColumns: resolved
      .filter(column => !column.hidden && !groupState.hidden.has(column.id))
      .sort((a, b) => pinOrder(a.pinned) - pinOrder(b.pinned) || (a.order ?? a.originalIndex) - (b.order ?? b.originalIndex))};
  }, [allColumns, columnState, groupModel, openGroups]);
  const activeFilter = useMemo(() => ({type: 'and', conditions: [
    ...(filterExpression ? [filterExpression] : []), columnFiltersToExpression(columnFilters, columns),
  ]}), [filterExpression, columnFilters, columns]);
  const filteredRows = useMemo(() => {
    if (manual || (!filterExpression && !Object.keys(columnFilters).length)) return rows;
    return rows.filter(compileFilter(activeFilter, columns));
  }, [rows, columns, activeFilter, filterExpression, columnFilters, manual]);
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
  const dataCount = pagination ? Math.max(0, Math.min(pageSize, sourceCount - pageOffset)) : sourceCount;
  const baseEntryAt = index => {
    const sourceIndex = index + pageOffset;
    if (nodes) return nodes[sourceIndex];
    const row = getRowAt ? getRowAt(sourceIndex) : model[sourceIndex];
    return row === undefined ? {type: 'loading', id: `loading:${sourceIndex}`, depth: 0}
      : {type: 'row', row, id: getRowId(row), depth: 0};
  };
  const detailEntries = useMemo(() => {
    if (!renderDetailPanel || !expandedDetails.size) return null;
    const result = [];
    for (let index = 0; index < dataCount; index++) {
      const entry = baseEntryAt(index);
      result.push({...entry, dataIndex: index + pageOffset});
      if (entry.type === 'row' && expandedDetails.has(entry.id)) result.push({type: 'detail', id: entry.id, row: entry.row, dataIndex: index + pageOffset});
    }
    return result;
  }, [renderDetailPanel, expandedDetails, dataCount, pageOffset, nodes, model, getRowId]);
  const count = detailEntries?.length ?? dataCount;
  // Pinned rows extend the row index space: negatives above the body, count and up below it.
  const topCount = pinnedTopRows.length, bottomCount = pinnedBottomRows.length;
  const firstRow = 0 - topCount, lastRow = Math.max(firstRow, count + bottomCount - 1);
  const isBodyRow = index => index >= 0 && index < count;
  const pinnedEntry = (section, row) => row === undefined ? undefined
    : {type: 'pinned', section, row, rowId: getRowId(row), id: `${section}:${getRowId(row)}`, depth: 0};
  const entryAt = index => index < 0 ? pinnedEntry('top', pinnedTopRows[index + topCount])
    : index >= count ? pinnedEntry('bottom', pinnedBottomRows[index - count])
    : detailEntries ? detailEntries[index] : baseEntryAt(index);
  const detailLayout = useMemo(() => detailEntries ? createRowLayout(detailEntries, rowHeight, detailRowHeight) : null, [detailEntries, rowHeight, detailRowHeight]);
  const rowOffset = index => detailLayout ? detailLayout.offset(index) : index * rowHeight;
  const rowSize = index => detailLayout ? detailLayout.height(index) : rowHeight;
  const footerHeight = pagination ? 40 : 0;
  const hasToolbar = showToolbar || showQuickFilter || showDensitySelector || enableFullscreen || renderToolbar;
  const toolbarHeight = hasToolbar ? measuredToolbarHeight : 0;
  const filterHeight = showColumnFilters ? 40 : 0;
  const headerRowCount = groupModel.depth + (showColumnFilters ? 2 : 1);
  // Two extra pixels hold the divider between a pinned section and the body.
  const pinnedHeight = size => size ? size * rowHeight + 2 : 0;
  const [fullscreenHeight, setFullscreenHeight] = useState(height);
  const effectiveHeight = fullscreen ? fullscreenHeight : height;
  const bodyHeight = Math.max(1, effectiveHeight - rowHeight * (groupModel.depth + 1) - footerHeight - toolbarHeight - filterHeight
    - pinnedHeight(topCount) - pinnedHeight(bottomCount));
  const logicalHeight = detailLayout?.total ?? count * rowHeight;
  const physicalHeight = Math.min(logicalHeight, 8_000_000);
  const scrollScale = Math.max(1, (logicalHeight - bodyHeight) / Math.max(1, physicalHeight - bodyHeight));
  const {start, end} = detailLayout ? {
    start: Math.max(0, detailLayout.indexAt(scroll.top) - Math.floor(overscan)),
    end: Math.min(count, detailLayout.indexAt(scroll.top + bodyHeight) + Math.floor(overscan) + 1),
  } : windowRange(count, scroll.top, bodyHeight, rowHeight, overscan);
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
  const groupRuns = useMemo(() => headerGroupRows(layout.items, groupModel), [layout, groupModel]);
  const syncScroll = useCallback(() => {
    const el = viewport.current;
    if (el) setScroll({width: el.clientWidth, physicalTop: el.scrollTop,
      top: el.scrollTop * scrollScale, left: el.scrollLeft});
  }, [scrollScale]);
  useEffect(() => {
    if (!fullscreen) return;
    const resize = () => setFullscreenHeight(window.innerHeight);
    const key = event => {if (event.key === 'Escape') {setFullscreen(false); gridRef.current?.querySelector('.pg-fullscreen-toggle')?.focus();}};
    resize(); window.addEventListener('resize', resize); window.addEventListener('keydown', key);
    return () => {window.removeEventListener('resize', resize); window.removeEventListener('keydown', key);};
  }, [fullscreen]);
  useEffect(() => {
    if (!hasToolbar || !toolbarRef.current) return;
    const measure = () => {
      const next = toolbarRef.current?.getBoundingClientRect().height;
      if (next > 0) setToolbarHeight(Math.ceil(next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure); observer.observe(toolbarRef.current);
    return () => observer.disconnect();
  }, [hasToolbar]);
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
  useEffect(() => () => {dragCleanup.current?.(); pasteRequest.current?.abort();}, []);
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
  useEffect(() => {
    setRange(null); setEditing(null);
    const oldCount = previousCount.current;
    previousCount.current = count;
    setFocus(previous => {
      // Bottom rows are indexed after the body, so follow them when the body length changes.
      const row = bottomCount && previous.row > 0 && previous.row >= oldCount ? previous.row - oldCount + count : previous.row;
      const next = {row: clamp(row, firstRow, lastRow), col: clamp(previous.col, 0, Math.max(0, displayColumns.length - 1))};
      if (entryAt(next.row)?.type === 'detail') next.row = Math.max(0, next.row - 1);
      if (previous.row === next.row && previous.col === next.col) return previous;
      // Only follow a focused cell; header, toolbar and filter controls keep their own focus.
      const active = document.activeElement;
      pendingFocus.current = !!active?.closest?.('.sg-cell') && !!gridRef.current?.contains(active);
      return next;
    });
  }, [model, displayColumns, page, count]);

  const updateSelection = next => {
    if (controlledSelected === undefined) setSelected(next);
    onSelectionChange?.(next);
  };
  const selectionCandidates = useMemo(() => {
    if (!selectionEnabled || virtualRowCount !== undefined) return EMPTY;
    const source = selectAllMode === 'all' ? rows : selectAllMode === 'page'
      ? Array.from({length: dataCount}, (_, index) => baseEntryAt(index)).filter(entry => entry.type === 'row').map(entry => entry.row) : model;
    return source.filter(isRowSelectable).map(getRowId);
  }, [selectionEnabled, virtualRowCount, selectAllMode, rows, model, nodes, page, count, isRowSelectable, getRowId]);
  const selectedCandidateCount = useMemo(() => selectionCandidates.reduce((sum, id) => sum + Number(selectedIds.has(id)), 0), [selectionCandidates, selectedIds]);
  const selectAll = () => {
    const next = new Set(selectedIds), remove = selectedCandidateCount === selectionCandidates.length;
    for (const id of selectionCandidates) {if (remove) next.delete(id); else next.add(id);}
    updateSelection(next);
  };
  const toggleDetails = id => {
    const next = new Set(expandedDetails);
    if (next.has(id)) next.delete(id); else next.add(id);
    if (controlledDetails === undefined) setDetails(next);
    onExpandedDetailIdsChange?.(next);
  };
  const resetPage = () => {if (controlledPage === undefined) setPage(0); onPageChange?.(0);};
  const updateQuery = next => {if (controlledQuery === undefined) setQuery(next); onQueryChange?.(next); resetPage();};
  const updateFilters = next => {if (controlledFilters === undefined) setFilters(next); onColumnFiltersChange?.(next); resetPage();};
  const updateDensity = next => {if (controlledDensity === undefined) setDensity(next); onDensityChange?.(next);};
  const updatePageSize = next => {if (controlledPageSize === undefined) setPageSize(next); onPageSizeChange?.(next); resetPage();};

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
  const updateOpenGroups = next => {
    if (controlledOpenGroups === undefined) setOpenGroups(next);
    onOpenColumnGroupIdsChange?.(next);
  };
  const toggleColumnGroup = id => {
    const next = new Set(openGroups);
    if (next.has(id)) next.delete(id); else next.add(id);
    updateOpenGroups(next);
  };
  const selectRow = entry => {
    if (entry.type !== 'row' || !isRowSelectable(entry.row)) return;
    const next = selectionMode === 'single' ? new Set() : new Set(selectedIds);
    if (selectedIds.has(entry.id)) next.delete(entry.id); else next.add(entry.id);
    updateSelection(next);
  };
  const changePage = next => {
    next = clamp(next, 0, pageCount - 1);
    if (controlledPage === undefined) setPage(next);
    onPageChange?.(next);
    viewport.current.scrollTop = 0;
    syncScroll();
  };
  const moveFocus = (row, col, extend = false) => {
    if (!Number.isFinite(row) || !Number.isFinite(col)) throw new RangeError('Focus indices must be finite');
    row = Math.floor(row); col = Math.floor(col);
    const next = {row: clamp(row, firstRow, lastRow), col: clamp(col, 0, Math.max(0, layout.items.length - 1))};
    // Cell ranges stay within body rows.
    if (cellSelection && extend && isBodyRow(focus.row)) next.row = clamp(next.row, 0, count - 1);
    if (entryAt(next.row)?.type === 'detail') next.row = next.row > focus.row && next.row + 1 < count ? next.row + 1 : Math.max(0, next.row - 1);
    pendingFocus.current = true;
    setFocus(next);
    if (!isBodyRow(next.row)) setRange(null);
    else if (cellSelection) {
      const selection = {anchor: extend && isBodyRow(focus.row) ? (range?.anchor ?? focus) : next, focus: next};
      setRange(selection); onCellRangeChange?.(selection);
    }
    const el = viewport.current;
    if (isBodyRow(next.row)) {
      const top = rowOffset(next.row), logicalTop = el.scrollTop * scrollScale;
      if (top < logicalTop) el.scrollTop = top / scrollScale;
      else if (top + rowSize(next.row) > logicalTop + bodyHeight) el.scrollTop = (top + rowSize(next.row) - bodyHeight) / scrollScale;
    }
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
    // Replacing an editor that is still validating would silently discard its value.
    if (validationPending.current) return;
    if (entry.type === 'row' && canEdit(column, entry.row) && onCellEdit) setEditing({id: entry.id, columnId: column.id});
  };
  const copySelection = async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false;
    const a = range?.anchor ?? focus, b = range?.focus ?? focus;
    const lines = [];
    for (let rowIndex = Math.min(a.row, b.row); rowIndex <= Math.max(a.row, b.row); rowIndex++) {
      const entry = entryAt(rowIndex);
      if (entry?.type !== 'row' && entry?.type !== 'pinned') continue;
      lines.push(layout.items.slice(Math.min(a.col, b.col), Math.max(a.col, b.col) + 1)
        .map(({column}) => String(valueOf(entry.row, column) ?? '').replace(/[\t\r\n]/g, ' ')).join('\t'));
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    return true;
  };
  const setColumnState = next => {
    const checked = validateColumnState(next, columns);
    if (controlledColumns === undefined) setColumns(checked);
    onColumnStateChange?.(checked);
  };
  const autoSizeColumns = (ids = columns.map(column => column.id), sampleSize = 100) => {
    if (!Number.isInteger(sampleSize) || sampleSize < 1 || sampleSize > 1000) throw new RangeError('Auto-size sample must be 1–1000');
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    if (ctx) ctx.font = getComputedStyle(gridRef.current).font || '14px sans-serif';
    const measure = value => ctx ? ctx.measureText(String(value ?? '')).width : String(value ?? '').length * 8;
    const next = resolvedColumnState(columns, columnState).map(state => {
      if (!ids.includes(state.id)) return state;
      const column = columns.find(item => item.id === state.id);
      let width = measure(column.header ?? column.id) + 48;
      for (const row of [...pinnedTopRows, ...pinnedBottomRows, ...model.slice(0, sampleSize)]) width = Math.max(width, measure(valueOf(row, column)) + 32);
      return {...state, width: clamp(Math.ceil(width), column.minWidth ?? 48, column.maxWidth ?? 2000)};
    });
    setColumnState(next);
  };
  const getState = () => ({version: 1, columns: resolvedColumnState(columns, columnState), sort: [...sort],
    query, columnFilters: {...columnFilters}, page, pageSize, density, selectedIds: [...selectedIds],
    ...(groupModel.depth && {openColumnGroups: [...openGroups]})});
  const restoreState = state => {
    if (!state || state.version !== 1) throw new Error('Unsupported grid state version');
    // Validate the complete snapshot before applying any fields.
    const nextColumns = validateColumnState(state.columns, columns);
    if (!Array.isArray(state.sort) || state.sort.some(rule => !columns.some(c => c.id === rule.id) || !['asc', 'desc'].includes(rule.direction))) throw new Error('Invalid saved sort');
    if (!Number.isInteger(state.page) || state.page < 0 || !Number.isInteger(state.pageSize) || state.pageSize < 1) throw new Error('Invalid saved pagination');
    if (!['compact', 'comfortable', 'spacious'].includes(state.density) || typeof state.query !== 'string') throw new Error('Invalid saved display state');
    if (!state.columnFilters || typeof state.columnFilters !== 'object' || Array.isArray(state.columnFilters) || Object.values(state.columnFilters).some(v => typeof v !== 'string')) throw new Error('Invalid saved filters');
    if (!Array.isArray(state.selectedIds) || state.selectedIds.some(id => !['string', 'number'].includes(typeof id))) throw new Error('Invalid saved selection');
    if (state.openColumnGroups !== undefined && (!Array.isArray(state.openColumnGroups) || state.openColumnGroups.some(id => typeof id !== 'string'))) throw new Error('Invalid saved column groups');
    compileFilter(columnFiltersToExpression(state.columnFilters, columns), columns);
    setColumnState(nextColumns);
    if (controlledSort === undefined) setSort(state.sort); onSortChange?.(state.sort);
    updateQuery(state.query); updateFilters(state.columnFilters); updateDensity(state.density); updatePageSize(state.pageSize);
    if (controlledPage === undefined) setPage(state.page); onPageChange?.(state.page);
    updateSelection(new Set(state.selectedIds));
    if (state.openColumnGroups) updateOpenGroups(new Set(state.openColumnGroups.filter(id => groupModel.byId.has(id))));
  };
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      scrollToRow: index => moveFocus(Number.isFinite(index) ? clamp(index, 0, Math.max(0, count - 1)) : index, focus.col),
      setColumnState, autoSizeColumns, getState, restoreState,
      getDisplayedRowCount: () => count,
      getColumnState: () => resolvedColumnState(columns, columnState),
      exportCsv: options => {
        if (virtualRowCount !== undefined) throw new Error('Export remote rows through your datasource or server');
        const data = options?.selectedOnly ? model.filter(row => selectedIds.has(getRowId(row))) : model;
        return toCsv(data, displayColumns.filter(column => !column.internal), options);
      },
      copySelection,
    };
    return () => {apiRef.current = null;};
  });
  const keyDown = (event, rowIndex, item, entry) => {
    if (isInteractive(event)) return;
    const key = event.key;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'c') {
      event.preventDefault(); copySelection().catch(onEditError ?? (() => {})); return;
    }
    if (key === 'Enter' || key === 'F2') {event.preventDefault(); beginEdit(entry, item.column); return;}
    if (key === ' ' && selectionEnabled) {event.preventDefault(); selectRow(entry); return;}
    if (key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const size = layout.items.length, next = rowIndex * size + item.index + (event.shiftKey ? -1 : 1);
      const row = Math.floor(next / size);
      if (row >= firstRow && row <= lastRow) {event.preventDefault(); moveFocus(row, next - row * size);}
      return;
    }
    const pageRows = Math.max(1, Math.floor(bodyHeight / rowHeight));
    const commands = {
      ArrowDown: [rowIndex + 1, item.index], ArrowUp: [rowIndex - 1, item.index],
      ArrowLeft: [rowIndex, item.index - 1], ArrowRight: [rowIndex, item.index + 1],
      // Stop at the body edge before stepping into a pinned section.
      PageDown: [rowIndex < count - 1 ? Math.min(count - 1, rowIndex + pageRows) : rowIndex + 1, item.index],
      PageUp: [rowIndex > 0 ? Math.max(0, rowIndex - pageRows) : rowIndex - 1, item.index],
      Home: [event.ctrlKey || event.metaKey ? 0 : rowIndex, 0],
      End: [event.ctrlKey || event.metaKey ? count - 1 : rowIndex, layout.items.length - 1],
    };
    if (commands[key]) {
      const destination = commands[key];
      if (entryAt(destination[0])?.type === 'detail') destination[0] += key === 'ArrowUp' || key === 'PageUp' ? -1 : 1;
      event.preventDefault(); moveFocus(...destination, event.shiftKey);
    }
  };
  const cellStyle = (item, header = false) => ({
    position: 'absolute', width: item.width, height: rowHeight,
    left: item.column.pinned === 'left' ? scroll.left + item.pinOffset
      : item.column.pinned === 'right' ? scroll.left + scroll.width - item.pinOffset - item.width : item.left,
    zIndex: item.column.pinned ? 2 : 0,
    background: item.column.pinned ? (header ? 'var(--pg-header)' : 'var(--pg-background)') : undefined,
  });
  const pasteCells = event => {
    if (!onPasteCells || isInteractive(event)) return;
    const text = event.clipboardData?.getData('text/plain');
    if (text == null) return;
    event.preventDefault();
    if (!isBodyRow(focus.row)) return;
    pasteRequest.current?.abort();
    try {
      const changes = [], checks = [];
      if (text.length > 10_000_000) throw new RangeError('Paste text exceeds 10 MB');
      const lines = text.replaceAll('\r\n', '\n').replace(/\n$/, '').split('\n');
      if (lines.length > 10000) throw new RangeError('Paste supports at most 10000 rows per operation');
      for (let r = 0; r < lines.length && focus.row + r < count; r++) {
        const entry = entryAt(focus.row + r);
        if (entry.type !== 'row') continue;
        const values = lines[r].split('\t');
        for (let c = 0; c < values.length && focus.col + c < displayColumns.length; c++) {
          const column = displayColumns[focus.col + c];
          if (!canEdit(column, entry.row)) continue;
          const value = parseEditorValue(column, values[c], entry.row);
          const message = column.validate?.(value, entry.row);
          if (message) throw new Error(message);
          changes.push({id: entry.id, row: entry.row, columnId: column.id, value});
          if (column.validateAsync) checks.push(signal => column.validateAsync(value, entry.row, {signal}));
        }
      }
      // Commit the validated batch once; an error never partially commits the paste.
      if (!checks.length) {onPasteCells(changes); return;}
      const controller = new AbortController();
      pasteRequest.current = controller; setPasting(true);
      validateChangesAsync(checks, controller.signal).then(() => {
        if (!controller.signal.aborted) onPasteCells(changes);
      }).catch(cause => {if (!controller.signal.aborted) onEditError?.(cause);}).finally(() => {
        if (pasteRequest.current !== controller) return;
        controller.abort(); pasteRequest.current = null; setPasting(false);
      });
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
  const activeRow = clamp(focus.row, firstRow, lastRow);
  const bodyAriaOffset = headerRowCount + topCount + pageOffset + 1;
  const renderRow = (entry, index, top, ariaRowIndex) => {
    const rowPinned = entry.type === 'pinned' ? entry.section : undefined;
    const rowId = entry.rowId ?? entry.id, hasData = entry.type === 'row' || !!rowPinned;
    const pinnedInfo = rowPinned && {rowPinned};
    if (entry.type === 'detail') {
      return h('div', {role: 'row', key: `detail:${entry.id}`, className: 'pg-detail-row',
        'aria-rowindex': ariaRowIndex,
        style: {position: 'absolute', top, height: detailRowHeight, width: Math.max(layout.width, scroll.width)}},
      h('div', {role: 'gridcell', 'aria-colspan': displayColumns.length, style: {position: 'sticky', left: 0, width: scroll.width || '100%', height: '100%', overflow: 'auto'}},
        h('div', {role: 'region', 'aria-label': `${locale.expand}: ${entry.id}`}, renderDetailPanel({row: entry.row, rowId: entry.id}))));
    }
    return h('div', {
      role: 'row', key: `${entry.type}:${entry.id}`, 'aria-rowindex': ariaRowIndex,
      'aria-selected': entry.type === 'row' ? selectedIds.has(entry.id) : undefined,
      'aria-level': !rowPinned && (groupBy.length || treeParentId) ? entry.depth + 1 : undefined,
      'aria-expanded': entry.type === 'group' || entry.treeChildren ? expanded === 'all' || expanded.has(entry.id) : undefined,
      className: `sg-row${entry.type === 'group' ? ' pg-group' : ''}${rowPinned ? ' pg-pinned-row' : ''}`,
      onClick: event => {if (hasData && !isInteractive(event)) onRowClick?.({row: entry.row, rowId, event, ...pinnedInfo});},
      style: {position: 'absolute', top,
        width: Math.max(layout.width, scroll.width), height: rowHeight},
    }, visible.map(item => {
      const column = item.column;
      const value = hasData ? valueOf(entry.row, column) : entry.aggregates?.[column.id];
      const isEditing = entry.type === 'row' && editing?.id === entry.id && editing?.columnId === column.id;
      const inRange = range && index >= Math.min(range.anchor.row, range.focus.row) && index <= Math.max(range.anchor.row, range.focus.row)
        && item.index >= Math.min(range.anchor.col, range.focus.col) && item.index <= Math.max(range.anchor.col, range.focus.col);
      let content;
      if (entry.type === 'loading') content = h('span', {className: 'pg-loading-cell'}, locale.loading);
      else if (rowPinned && column.internal) content = '';
      else if (column.id === '__pg_row_number') content = (entry.dataIndex ?? index + pageOffset) + 1;
      else if ((entry.type === 'group' || entry.treeChildren) && item.index === displayColumns.findIndex(column => !column.internal)) content = h('button', {
        type: 'button', className: 'pg-group-toggle', style: {paddingLeft: 8 + entry.depth * 16},
        'aria-expanded': expanded === 'all' || expanded.has(entry.id),
        onClick: () => toggleGroup(entry.id),
      }, expanded === 'all' || expanded.has(entry.id) ? '▾ ' : '▸ ', entry.treeChildren ? String(value ?? '') : String(entry.key ?? '(empty)'), entry.treeChildren ? '' : ` (${entry.rowCount})`);
      else if (isEditing) content = h(InlineEditor, {
        key: `${entry.id}:${column.id}`, row: entry.row, column, value, onError: onEditError, locale,
        onPendingChange: value => {validationPending.current = value;},
        onCommit: (next, refocus) => {onCellEdit({id: entry.id, row: entry.row, columnId: column.id, value: next}); setEditing(null); if (refocus) pendingFocus.current = true;},
        onCancel: () => {setEditing(null); pendingFocus.current = true;},
      });
      else content = hasData && column.render
        ? column.render({row: entry.row, value, rowId, ...pinnedInfo})
        : column.format ? column.format(value, entry.row) : String(value ?? '');
      return h('div', {
        role: 'gridcell', key: column.id, 'aria-colindex': item.index + 1,
        tabIndex: index === activeRow && item.index === Math.min(focus.col, layout.items.length - 1) ? 0 : -1,
        className: `sg-cell${inRange ? ' pg-cell-selected' : ''}`, style: cellStyle(item),
        ref: element => {const key = `${index}:${item.index}`; if (element) cellRefs.current.set(key, element); else cellRefs.current.delete(key);},
        onFocus: () => setFocus({row: index, col: item.index}),
        onClick: event => {if (isInteractive(event)) return; setFocus({row: index, col: item.index});
          if (hasData) onCellClick?.({row: entry.row, rowId, columnId: column.id, value, event, ...pinnedInfo});
          if (rowPinned) setRange(null);
          else if (cellSelection) {
          const next = {anchor: event.shiftKey && range ? range.anchor : {row: index, col: item.index}, focus: {row: index, col: item.index}};
          setRange(next); onCellRangeChange?.(next);
        }},
        onKeyDown: event => keyDown(event, index, item, entry),
        onDoubleClick: event => {if (!isInteractive(event)) beginEdit(entry, column);},
        onContextMenu: event => {if (hasData) onCellContextMenu?.({row: entry.row, rowId, columnId: column.id, value, event, ...pinnedInfo});},
      }, item.index === 0 && selectionEnabled && entry.type === 'row' && h('input', {
        type: 'checkbox', className: 'pg-select', checked: selectedIds.has(entry.id),
        disabled: !isRowSelectable(entry.row), 'aria-label': `${locale.selectRow} ${entry.id}`,
        onChange: () => selectRow(entry), onDoubleClick: event => event.stopPropagation(),
      }), item.index === 0 && renderDetailPanel && entry.type === 'row' && h('button', {
        className: 'pg-detail-toggle', type: 'button', 'aria-expanded': expandedDetails.has(entry.id),
        'aria-label': `${expandedDetails.has(entry.id) ? locale.collapse : locale.expand} ${entry.id}`,
        onClick: () => toggleDetails(entry.id),
      }, expandedDetails.has(entry.id) ? '−' : '+'), content);
    }));
  };
  const visibleRows = [];
  for (let index = start; index < end; index++) {
    const entry = entryAt(index);
    if (entry) visibleRows.push(renderRow(entry, index, rowOffset(index) - scroll.top + scroll.physicalTop, index + bodyAriaOffset));
  }
  const dataRowTotal = (totalRowCount ?? sourceCount) + (count - dataCount);
  const renderPinnedRows = (section, rowsToPin, firstIndex, firstAriaIndex) => rowsToPin.length > 0 &&
    h('div', {role: 'rowgroup', className: `pg-pinned-rows pg-pinned-${section}`, style: {height: pinnedHeight(rowsToPin.length)}},
      h('div', {role: 'presentation', style: {position: 'relative', width: layout.width, transform: `translateX(${-scroll.left}px)`}},
        rowsToPin.map((row, offset) => renderRow(pinnedEntry(section, row), firstIndex + offset, offset * rowHeight, firstAriaIndex + offset))));
  const renderGroupRow = (runs, level) => {
    const cells = runs.filter(run => run.pinned ||
      (run.first.left + run.width >= scroll.left - 160 && run.first.left <= scroll.left + scroll.width + 160));
    return h('div', {key: level, role: cells.length ? 'row' : 'presentation', 'aria-rowindex': cells.length ? level + 1 : undefined,
      className: 'sg-header pg-header-groups', style: {height: rowHeight}},
    h('div', {role: 'presentation', style: {position: 'relative', width: layout.width, transform: `translateX(${-scroll.left}px)`}},
      cells.map(run => {
        const {group, first} = run, label = group.header ?? group.id, open = openGroups.has(group.id);
        // Keep the label readable while a wide group is partly scrolled out of view.
        const shift = run.pinned ? 0 : clamp(scroll.left + layout.pinnedLeft - first.left, 0, Math.max(0, run.width - 96));
        return h('div', {role: 'columnheader', key: run.key, className: 'pg-header-group', 'aria-colindex': first.index + 1, 'aria-colspan': run.span,
          style: {...cellStyle(first, true), width: run.width, paddingLeft: shift}},
        expandableGroups.has(group.id)
          ? h('button', {type: 'button', 'aria-expanded': open, onClick: () => toggleColumnGroup(group.id)}, label, h('span', {'aria-hidden': true}, open ? ' ◂' : ' ▸'))
          : h('span', {className: 'pg-header-group-label'}, label));
      })));
  };
  return h('div', {
    ref: gridRef, className: `sg-grid pg-theme-${theme}${fullscreen ? ' pg-fullscreen' : ''} ${className}`,
    style: {...style, height: effectiveHeight}, onPaste: pasteCells,
  },
  hasToolbar && h('div', {ref: toolbarRef, className: 'pg-toolbar'},
    h('span', {'aria-live': 'polite'}, `${sourceCount.toLocaleString()} ${locale.rows}`),
    selectionEnabled && h('span', {'aria-live': 'polite'}, `${selectedIds.size} ${locale.selected}`),
    showQuickFilter && h('input', {type: 'search', 'aria-label': locale.search, placeholder: locale.search, value: query,
      onChange: event => updateQuery(event.target.value)}),
    showDensitySelector && h('select', {'aria-label': locale.density, value: density, onChange: event => updateDensity(event.target.value)},
      ['compact', 'comfortable', 'spacious'].map(value => h('option', {key: value, value}, locale[value]))),
    renderToolbar?.({selectedIds, rowCount: sourceCount, clearFilters: () => {updateQuery(''); updateFilters({});}}),
    enableFullscreen && h('button', {type: 'button', className: 'pg-fullscreen-toggle', 'aria-pressed': fullscreen,
      onClick: () => {setFullscreenHeight(window.innerHeight); setFullscreen(value => !value);}}, fullscreen ? locale.exitFullscreen : locale.fullscreen),
    showToolbar && h('details', {className: 'pg-column-menu'}, h('summary', null, locale.columns),
      h('div', {className: 'pg-column-options'}, columns.map(column => {
        const state = columnState.find(item => item.id === column.id) ?? column;
        return h('label', {key: column.id}, h('input', {type: 'checkbox', checked: !state.hidden,
          onChange: event => changeColumn(column.id, {hidden: !event.target.checked})}), column.header ?? column.id,
        h('button', {type: 'button', 'aria-label': `${locale.moveLeft}: ${column.header ?? column.id}`,
          onClick: () => {const at = displayColumns.findIndex(item => item.id === column.id); if (at > 0) reorderColumn(column.id, displayColumns[at - 1].id);}}, '←'),
        h('select', {'aria-label': `Pin ${column.header ?? column.id}`, value: state.pinned ?? '',
          onChange: event => changeColumn(column.id, {pinned: event.target.value || null})},
          h('option', {value: ''}, locale.unpinned), h('option', {value: 'left'}, locale.pinLeft), h('option', {value: 'right'}, locale.pinRight)));
      }),
      h('button', {type: 'button', onClick: () => autoSizeColumns()}, locale.autoSize),
      h('button', {type: 'button', onClick: () => setColumnState([])}, locale.resetColumns)))),
  h('div', {className: 'pg-grid-body', role: groupBy.length || treeParentId ? 'treegrid' : 'grid', 'aria-label': ariaLabel,
    'aria-rowcount': dataRowTotal + headerRowCount + topCount + bottomCount, 'aria-colcount': displayColumns.length,
    'aria-busy': loading || pasting, 'aria-multiselectable': selectionEnabled ? selectionMode === 'multiple' : undefined},
  groupRuns.map(renderGroupRow),
  h('div', {role: 'row', 'aria-rowindex': groupModel.depth + 1, className: 'sg-header', style: {height: rowHeight}},
    h('div', {style: {position: 'relative', width: layout.width, transform: `translateX(${-scroll.left}px)`}},
      visible.map(item => {
        const column = item.column, rule = sort.find(s => s.id === column.id);
        return h('div', {role: 'columnheader', key: column.id, 'aria-colindex': item.index + 1,
          // Otherwise the resize separator's value becomes part of the announced name.
          'aria-label': column.header ?? column.id,
          draggable: true,
          onDragStart: event => event.dataTransfer.setData('application/x-pukal-column', column.id),
          onDragOver: event => {if ([...event.dataTransfer.types].includes('application/x-pukal-column')) event.preventDefault();},
          onDrop: event => {event.preventDefault(); reorderColumn(event.dataTransfer.getData('application/x-pukal-column'), column.id);},
          'aria-sort': rule ? (rule.direction === 'asc' ? 'ascending' : 'descending') : 'none', style: cellStyle(item, true)},
          item.index === 0 && selectionEnabled && selectionMode === 'multiple' && virtualRowCount === undefined &&
            h(SelectionCheckbox, {className: 'pg-select-all', 'aria-label': locale.selectAll, checked: !!selectionCandidates.length && selectedCandidateCount === selectionCandidates.length,
              mixed: selectedCandidateCount > 0 && selectedCandidateCount < selectionCandidates.length, disabled: !selectionCandidates.length, onChange: selectAll}),
          h('button', {type: 'button', className: item.index === 0 && selectionEnabled && selectionMode === 'multiple' && virtualRowCount === undefined ? 'pg-header-with-selection' : undefined,
            disabled: column.sortable === false,
            onClick: event => {
              if (column.sortable === false) return;
              const next = rule?.direction === 'desc' ? null : {id: column.id, direction: rule ? 'desc' : 'asc'};
              const rules = event.shiftKey ? sort.filter(s => s.id !== column.id) : [];
              if (next) rules.push(next);
              if (controlledSort === undefined) setSort(rules);
              onSortChange?.(rules);
            }}, column.header ?? column.id, rule ? (rule.direction === 'asc' ? ' ↑' : ' ↓') : ''),
          column.resizable !== false && h('div', {role: 'separator', tabIndex: 0, className: 'pg-resize',
            'aria-label': `${locale.resize} ${column.header ?? column.id}`, 'aria-orientation': 'vertical',
            'aria-valuemin': column.minWidth ?? 48, 'aria-valuemax': column.maxWidth ?? 2000, 'aria-valuenow': item.width,
            onPointerDown: event => startResize(event, item),
            onKeyDown: event => {if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault(); changeColumn(column.id, {width: clamp(item.width + (event.key === 'ArrowLeft' ? -10 : 10), column.minWidth ?? 48, column.maxWidth ?? 2000)});
            }},
          }));
      }))),
  showColumnFilters && h('div', {role: 'row', 'aria-rowindex': headerRowCount, className: 'pg-filter-row', style: {height: filterHeight}},
    h('div', {style: {position: 'relative', width: layout.width, transform: `translateX(${-scroll.left}px)`}},
      visible.map(item => h('div', {role: 'gridcell', 'aria-colindex': item.index + 1, key: item.column.id, className: 'pg-filter-cell', style: {...cellStyle(item, true), height: filterHeight}},
        h(ColumnFilter, {column: item.column, value: columnFilters[item.column.id], locale,
          onChange: value => {const next = {...columnFilters, [item.column.id]: value}; if (value === '') delete next[item.column.id]; updateFilters(next);}}))))),
  renderPinnedRows('top', pinnedTopRows, firstRow, headerRowCount + 1),
  h('div', {ref: viewport, className: 'sg-viewport', onScroll: syncScroll,
    style: {height: bodyHeight, overflow: 'auto', position: 'relative'}},
    h('div', {role: 'rowgroup', style: {height: physicalHeight, width: Math.max(layout.width, 1), position: 'relative'}}, visibleRows)),
  renderPinnedRows('bottom', pinnedBottomRows, count, headerRowCount + topCount + dataRowTotal + 1)),
  pagination && h('nav', {className: 'pg-pagination', 'aria-label': 'Grid pagination'},
    pageSizeOptions && h('label', null, locale.pageSize, h('select', {'aria-label': locale.pageSize, value: pageSize, onChange: event => updatePageSize(Number(event.target.value))},
      [...new Set([pageSize, ...pageSizeOptions])].map(value => h('option', {key: value, value}, value)))),
    pageSizeOptions && h('button', {type: 'button', disabled: page === 0, onClick: () => changePage(0)}, locale.first),
    h('button', {type: 'button', disabled: page === 0, onClick: () => changePage(page - 1)}, locale.previous),
    h('span', {'aria-live': 'polite'}, `${locale.page} ${page + 1} ${locale.of} ${pageCount}`),
    h('button', {type: 'button', disabled: page >= pageCount - 1, onClick: () => changePage(page + 1)}, locale.next),
    pageSizeOptions && h('button', {type: 'button', disabled: page >= pageCount - 1, onClick: () => changePage(pageCount - 1)}, locale.last)),
  error && h('div', {role: 'alert', className: 'pg-overlay'}, String(error.message ?? error),
    onRetry && h('button', {type: 'button', onClick: onRetry}, locale.retry)),
  !error && loading && !count && h('div', {role: 'status', className: 'pg-overlay'}, locale.loading),
  !error && !loading && !count && h('div', {role: 'status', className: 'pg-overlay'}, locale.noRows));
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
