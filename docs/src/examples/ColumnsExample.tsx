import { useState } from 'react';
import { DataGrid, type GridColumnState } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId } from './data';
import { columns } from './columns';

const initialState: GridColumnState[] = [{ id: 'name', pinned: 'left' }];

export default function ColumnsExample() {
  const [columnState, setColumnState] = useState(initialState);
  return <>
    <div className="demo-controls">
      <span>Use <strong>Columns</strong> to hide, move, or pin a column.</span>
      <button className="button subtle push-right" onClick={() => setColumnState(initialState)}>Restore initial columns</button>
    </div>
    <DataGrid rows={employees} columns={columns} getRowId={getRowId}
      columnState={columnState} onColumnStateChange={setColumnState}
      height={520} rowHeight={56} showToolbar pagination pageSize={6} ariaLabel="Customizable columns" />
    <details className="state-inspector"><summary>Inspect column state</summary>
      <pre>{JSON.stringify(columnState, null, 2)}</pre>
    </details>
  </>;
}
