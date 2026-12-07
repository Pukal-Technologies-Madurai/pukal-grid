import React, {useEffect, useMemo, useRef, useState} from 'react';
import {buildRowModel, valueOf, windowRange} from './core.js';
export {valueOf, buildRowModel, applyTransaction, toCsv, aggregate, windowRange} from './core.js';
const h = React.createElement;
/** Controlled data and callbacks keep business logic in the application. */
export function DataGrid({rows, columns, getRowId, height = 480, rowHeight = 36, overscan = 5, query = '', filters, sort: controlledSort, onSortChange, selectedIds = new Set(), onSelectionChange, onCellEdit, ariaLabel = 'Data grid', manual = false, totalRowCount}) {
  if (!Number.isFinite(height) || height < 80 || !Number.isFinite(rowHeight) || rowHeight <= 0) throw new RangeError('Invalid grid height');
  const [internalSort, setSort] = useState([]), [scroll, setScroll] = useState({top: 0, physicalTop: 0, left: 0, width: 800});
  const viewport = useRef(null);
  const sort = controlledSort ?? internalSort;
  const model = useMemo(() => manual ? rows : buildRowModel(rows, columns, {sort, filters, query}), [rows, columns, sort, filters, query, manual]);
  const layout = useMemo(() => {let left = 0; return columns.map(c => {const width = Math.max(48, c.width ?? 160), item = {column: c, left, width}; left += width; return item;});}, [columns]);
  const width = layout.reduce((n, c) => n + c.width, 0);
  const visible = layout.filter(c => c.left + c.width >= scroll.left - 160 && c.left <= scroll.left + scroll.width + 160);
  const bodyHeight = height - rowHeight;
  const logicalHeight = model.length * rowHeight;
  const physicalHeight = Math.min(logicalHeight, 8_000_000);
  const scrollScale = Math.max(1, (logicalHeight - bodyHeight) / Math.max(1, physicalHeight - bodyHeight));
  useEffect(() => {
    const el = viewport.current;
    const update = () => setScroll(previous => ({...previous, width: el.clientWidth, physicalTop: el.scrollTop, top: el.scrollTop * scrollScale, left: el.scrollLeft}));
    update();
    if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', update); return () => window.removeEventListener('resize', update); }
    const observer = new ResizeObserver(update); observer.observe(el); return () => observer.disconnect();
  }, [scrollScale]);
  const {start, end} = windowRange(model.length, scroll.top, bodyHeight, rowHeight, overscan);
  const changeSort = (column, multiple) => { if (column.sortable === false) return; const old = sort.find(s => s.id === column.id); const next = old?.direction === 'desc' ? null : {id: column.id, direction: old ? 'desc' : 'asc'}; const rules = multiple ? sort.filter(s => s.id !== column.id) : []; if (next) rules.push(next); if (controlledSort === undefined) setSort(rules); onSortChange?.(rules); };
  const cellStyle = item => ({position: 'absolute', left: item.left, width: item.width, height: rowHeight});
  return h('div', {className: 'sg-grid', role: 'grid', 'aria-label': ariaLabel, 'aria-rowcount': (totalRowCount ?? model.length) + 1, 'aria-colcount': columns.length, style: {height}},
    h('div', {role: 'row', 'aria-rowindex': 1, className: 'sg-header', style: {height: rowHeight, overflow: 'hidden', position: 'relative'}}, h('div', {style: {position: 'relative', width, transform: `translateX(${-scroll.left}px)`}}, visible.map(item => { const c = item.column; const rule = sort.find(s => s.id === c.id); return h('div', {role: 'columnheader', key: c.id, 'aria-colindex': columns.indexOf(c) + 1, 'aria-sort': rule ? (rule.direction === 'asc' ? 'ascending' : 'descending') : 'none', style: cellStyle(item)}, h('button', {type: 'button', disabled: c.sortable === false, onClick: e => changeSort(c, e.shiftKey)}, c.header ?? c.id, rule ? (rule.direction === 'asc' ? ' ↑' : ' ↓') : '')); }))),
    h('div', {ref: viewport, className: 'sg-viewport', style: {height: bodyHeight, overflow: 'auto', position: 'relative'}, onScroll: e => {const el = e.currentTarget; setScroll({top: el.scrollTop * scrollScale, physicalTop: el.scrollTop, left: el.scrollLeft, width: el.clientWidth});}},
      h('div', {role: 'rowgroup', style: {height: physicalHeight, width: Math.max(width, 1), position: 'relative'}}, model.slice(start, end).map((row, index) => {const id = getRowId(row); return h('div', {role: 'row', key: id, 'aria-rowindex': start + index + 2, 'aria-selected': selectedIds.has(id), className: 'sg-row', style: {position: 'absolute', top: (start + index) * rowHeight - scroll.top + scroll.physicalTop, width, height: rowHeight}}, visible.map(item => {const c = item.column, value = valueOf(row, c); return h('div', {role: 'gridcell', key: c.id, 'aria-colindex': columns.indexOf(c) + 1, tabIndex: 0, className: 'sg-cell', style: cellStyle(item), onDoubleClick: c.editable && onCellEdit ? () => {const next = window.prompt(`Edit ${c.header ?? c.id}`, String(value ?? '')); if (next !== null) onCellEdit({id, row, columnId: c.id, value: c.parse ? c.parse(next, row) : next});} : undefined}, c.render ? c.render({row, value, rowId: id}) : String(value ?? '')); }), onSelectionChange && h('button', {type: 'button', className: 'sg-select', 'aria-label': `${selectedIds.has(id) ? 'Deselect' : 'Select'} row ${id}`, onClick: () => {const next = new Set(selectedIds); if (next.has(id)) next.delete(id); else next.add(id); onSelectionChange(next);}}, selectedIds.has(id) ? '●' : '○'));}))),
    !model.length && h('div', {role: 'status'}, 'No rows'));
}
