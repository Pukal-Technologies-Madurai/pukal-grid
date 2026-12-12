import {useCallback, useRef, useState} from 'react';
import {applyTransaction, valueOf} from './core.js';

/** Immutable, application-owned edit history. Validation completes before committing a batch. */
export function useGridHistory(initialRows, {getRowId, columns, limit = 50}) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('History limit must be a positive integer');
  const [snapshot, setSnapshot] = useState(() => ({rows: initialRows, past: [], future: []}));
  const current = useRef(snapshot);
  const publish = useCallback(next => {current.current = next; setSnapshot(next);}, []);
  const commit = useCallback(next => {
    const previous = current.current;
    if (next === previous.rows) return;
    publish({rows: next, past: [...previous.past, previous.rows].slice(-limit), future: []});
  }, [limit, publish]);
  const onPasteCells = useCallback(changes => {
    if (!changes.length) return;
    const byId = new Map(current.current.rows.map(row => [getRowId(row), row]));
    const byColumn = new Map(columns.map(column => [column.id, column]));
    for (const change of changes) {
      const row = byId.get(change.id), column = byColumn.get(change.columnId);
      if (!row || !column) throw new Error('Edit refers to an unknown row or column');
      if (!(typeof column.editable === 'function' ? column.editable(row) : column.editable)) throw new Error('Column is not editable');
      const error = column.validate?.(change.value, row);
      if (error) throw new Error(error);
      if (column.valueSetter) byId.set(change.id, column.valueSetter({row, value: change.value}));
      else {
        const field = column.field ?? column.id;
        if (String(field).includes('.') && !Object.prototype.hasOwnProperty.call(row, field)) {
          throw new Error('Nested editable columns require a valueSetter');
        }
        if (!Object.is(valueOf(row, column), change.value)) byId.set(change.id, {...row, [field]: change.value});
      }
    }
    const next = current.current.rows.map(row => byId.get(getRowId(row)));
    if (next.some((row, index) => row !== current.current.rows[index])) commit(next);
  }, [columns, getRowId, commit]);
  const onCellEdit = useCallback(change => onPasteCells([change]), [onPasteCells]);
  const undo = useCallback(() => {
    const s = current.current;
    if (s.past.length) publish({rows: s.past.at(-1), past: s.past.slice(0, -1), future: [s.rows, ...s.future].slice(0, limit)});
  }, [publish, limit]);
  const redo = useCallback(() => {
    const s = current.current;
    if (s.future.length) publish({rows: s.future[0], past: [...s.past, s.rows].slice(-limit), future: s.future.slice(1)});
  }, [publish, limit]);
  const reset = useCallback(rows => publish({rows, past: [], future: []}), [publish]);
  const transaction = useCallback(change => commit(applyTransaction(current.current.rows, getRowId, change)), [commit, getRowId]);
  return {rows: snapshot.rows, onCellEdit, onPasteCells, undo, redo, reset, transaction,
    canUndo: snapshot.past.length > 0, canRedo: snapshot.future.length > 0};
}
