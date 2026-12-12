import { useState } from 'react';
import { DataGrid, useGridHistory, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';

type Project = { id: number; code: string; owner: string };
const initialProjects: Project[] = [
  { id: 1, code: 'ATLAS', owner: 'Asha' }, { id: 2, code: 'BEACON', owner: 'Ben' },
  { id: 3, code: 'COMET', owner: 'Mina' }, { id: 4, code: 'DELTA', owner: 'Omar' },
];
const getRowId = (row: Project) => row.id;

// Stands in for a server request, including cancellation.
function checkReserved(code: string, signal: AbortSignal) {
  return new Promise<string | null>((resolve, reject) => {
    const timer = setTimeout(() => resolve(code === 'ADMIN' ? 'ADMIN is reserved' : null), 700);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });
}

const columns: GridColumn<Project>[] = [
  { id: 'code', header: 'Project code', width: 280, editable: true,
    parse: text => text.trim().toUpperCase(),
    validate: value => value ? null : 'Code is required',
    validateAsync: (value, _row, { signal }) => checkReserved(String(value), signal) },
  { id: 'owner', header: 'Owner', width: 200 },
];

export default function AsyncValidationExample() {
  const history = useGridHistory(initialProjects, { columns, getRowId });
  const [message, setMessage] = useState('Try the code ADMIN, then any other code.');
  return <>
    <div className="demo-controls">
      <span>Double-click a <strong>Project code</strong> to edit it.</span>
      <button className="button subtle push-right" disabled={!history.canUndo} onClick={history.undo}>Undo</button>
    </div>
    <DataGrid rows={history.rows} columns={columns} getRowId={getRowId} height={260} rowHeight={44} ariaLabel="Project codes"
      onCellEdit={change => { history.onCellEdit(change); setMessage(`Saved ${String(change.value)}.`); }}
      onPasteCells={history.onPasteCells}
      onEditError={cause => setMessage(cause instanceof Error ? cause.message : String(cause))} />
    <p className="demo-feedback" role="status">{message}</p>
  </>;
}
