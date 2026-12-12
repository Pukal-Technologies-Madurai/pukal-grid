import { useState } from 'react';
import { DataGrid, type CellEdit, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId, type Employee } from './data';
import { columns } from './columns';

const editableColumns: GridColumn<Employee>[] = columns.map(column => {
  if (column.id === 'role') return { ...column, editable: true,
    parse: text => text.trim(), validate: value => String(value).length ? null : 'Role is required' };
  if (column.id === 'salary') return { ...column, editable: true,
    parse: text => {
      if (!text.trim() || !Number.isFinite(Number(text))) throw new Error('Enter a valid salary');
      return Number(text);
    },
    validate: value => Number(value) >= 0 ? null : 'Salary must be nonnegative',
  };
  return column;
});

export default function EditingExample() {
  const [rows, setRows] = useState(employees);
  const [message, setMessage] = useState('Changes stay in this demo.');
  function commit(changes: CellEdit<Employee>[]) {
    setRows(previous => previous.map(row => changes.reduce((next, change) =>
      change.id === row.id ? { ...next, [change.columnId]: change.value } : next, row)));
    setMessage(`Saved ${changes.length} cell ${changes.length === 1 ? 'change' : 'changes'}.`);
  }

  return <>
    <div className="demo-controls">
      <span>Double-click a <strong>Role</strong> or <strong>Salary</strong> cell to edit.</span>
      <button className="button subtle push-right" onClick={() => { setRows(employees); setMessage('Original data restored.'); }}>Reset data</button>
    </div>
    <DataGrid rows={rows} columns={editableColumns} getRowId={getRowId}
      ariaLabel="Editable employees" height={520} rowHeight={56} showToolbar pagination pageSize={6}
      cellSelection onCellEdit={change => commit([change])} onPasteCells={commit}
      onEditError={cause => setMessage(cause instanceof Error ? cause.message : String(cause))} />
    <p className="demo-feedback" role="status">{message}</p>
  </>;
}
