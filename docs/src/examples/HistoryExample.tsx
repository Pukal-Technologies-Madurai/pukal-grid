import { DataGrid, useGridHistory, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId, type Employee } from './data';
import { columns } from './columns';

const editable: GridColumn<Employee>[] = columns.map(column => ({...column,
  ...(column.id === 'salary' && {editable: true, editor: 'number' as const, validate: (value: unknown) => Number(value) >= 0 && value !== null ? null : 'Enter a nonnegative salary'}),
  ...(column.id === 'status' && {editable: true, editor: 'select' as const, editorOptions: ['Active', 'On leave', 'Contract']}),
}));

export default function HistoryExample() {
  const history = useGridHistory(employees, {columns: editable, getRowId, limit: 50});
  return <>
    <div className="demo-controls"><span>Edit <strong>Salary</strong> or <strong>Status</strong>. Each paste is one history entry.</span>
      <button className="button subtle" disabled={!history.canUndo} onClick={history.undo}>Undo</button>
      <button className="button subtle" disabled={!history.canRedo} onClick={history.redo}>Redo</button>
      <button className="button subtle" disabled={history.rows.some(row => row.id === 1000)}
        onClick={() => history.transaction({add: [{...employees[0], id: 1000, name: 'New teammate', email: 'new.teammate@example.com'}]})}>Add sample row</button>
      <button className="button subtle" onClick={() => history.reset(employees)}>Reset history</button>
    </div>
    <DataGrid rows={history.rows} columns={editable} getRowId={getRowId} onCellEdit={history.onCellEdit}
      onPasteCells={history.onPasteCells} cellSelection height={520} rowHeight={56} showToolbar
      pagination pageSize={6} ariaLabel="Edit history" />
  </>;
}
