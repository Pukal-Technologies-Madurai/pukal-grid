import { useState } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { DataGrid, useGridHistory, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';

type Task = { id: number; task: string; due: string; status: number };
const initialTasks: Task[] = [
  { id: 1, task: 'Confirm supplier list', due: '2026-03-04', status: 1 }, { id: 2, task: 'Count warehouse stock', due: '2026-03-11', status: 0 },
  { id: 3, task: 'Review price changes', due: '2026-03-18', status: 2 }, { id: 4, task: 'Send monthly report', due: '2026-03-31', status: 0 },
];
const statuses = [{ value: 0, label: 'Not started' }, { value: 1, label: 'In progress' }, { value: 2, label: 'Done' }];
const getRowId = (row: Task) => row.id;

// Dates are stored as plain yyyy-mm-dd text, read and written in local time.
const toDate = (value: unknown) => new Date(`${String(value)}T00:00`);
const toText = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');

const columns: GridColumn<Task>[] = [
  { id: 'task', header: 'Task', width: 260, editable: true },
  { id: 'due', header: 'Due', width: 180, editable: true,
    format: value => toDate(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    validate: value => toDate(value).getDay() === 0 ? 'Choose a working day, not a Sunday' : null,
    renderEditor: ({ value, onChange, onCommit }) => <DatePicker
      autoFocus ariaLabelledBy="due-editor-label" portalId="grid-date-picker" dateFormat="yyyy-MM-dd" selected={toDate(value)}
      onChange={(date: Date | null) => { if (date) onChange(toText(date)); }}
      onSelect={() => onCommit()} /> },
  { id: 'status', header: 'Status', width: 170, editable: true, editor: 'select', editorOptions: statuses,
    format: value => statuses.find(option => option.value === value)?.label },
];

export default function CustomEditorExample() {
  const history = useGridHistory(initialTasks, { columns, getRowId });
  const [message, setMessage] = useState('Nothing saved yet.');
  return <>
    <div className="demo-controls">
      <span>Double-click a <strong id="due-editor-label">Due date</strong> to open the calendar.</span>
      <button className="button subtle push-right" disabled={!history.canUndo} onClick={history.undo}>Undo</button>
    </div>
    <DataGrid rows={history.rows} columns={columns} getRowId={getRowId} height={280} rowHeight={44} ariaLabel="Task list"
      onCellEdit={change => { history.onCellEdit(change); setMessage(`Saved ${change.columnId}: ${JSON.stringify(change.value)}`); }} />
    <p className="demo-feedback" role="status">{message}</p>
  </>;
}
