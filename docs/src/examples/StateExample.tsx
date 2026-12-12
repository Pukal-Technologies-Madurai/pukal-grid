import { useRef, useState } from 'react';
import { DataGrid, type GridApi, type GridState } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId } from './data';
import { columns } from './columns';

export default function StateExample() {
  const api = useRef<GridApi | null>(null);
  const [saved, setSaved] = useState<GridState | null>(null);
  const [message, setMessage] = useState('Sort, filter, resize, or select rows, then save a snapshot.');
  return <>
    <div className="demo-controls">
      <button className="button primary" onClick={() => {
        setSaved(JSON.parse(JSON.stringify(api.current!.getState()))); setMessage('Snapshot saved in memory. Change the grid, then restore it.');
      }}>Save snapshot</button>
      <button className="button subtle" disabled={!saved} onClick={() => {if (saved) {api.current!.restoreState(saved); setMessage('Saved state restored.');}}}>Restore snapshot</button>
      <button className="button subtle" onClick={() => api.current?.autoSizeColumns()}>Auto size</button>
    </div>
    <DataGrid rows={employees} columns={columns} getRowId={getRowId} apiRef={api} height={540} rowHeight={56}
      showToolbar showQuickFilter enableRowSelection pagination pageSizeOptions={[5, 10, 25]} initialState={{pageSize: 5}} ariaLabel="Saved grid state" />
    <p className="demo-feedback" role="status">{message}</p>
    {saved && <details className="state-inspector"><summary>Inspect saved JSON</summary><pre>{JSON.stringify(saved, null, 2)}</pre></details>}
  </>;
}
