import { useMemo, useRef, useState } from 'react';
import { DataGrid, type GridApi, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';
import { makeEmployees, getRowId, type Employee } from './data';
import { columns } from './columns';

const virtualColumns: GridColumn<Employee>[] = [
  { id: 'id', header: 'Row ID', width: 100, pinned: 'left' }, ...columns,
];

export default function VirtualizationExample() {
  const [count, setCount] = useState(10000);
  const rows = useMemo(() => makeEmployees(count), [count]);
  const apiRef = useRef<GridApi | null>(null);
  return <>
    <div className="demo-controls">
      <label>Dataset size<select value={count} onChange={event => setCount(Number(event.target.value))}>
        <option value={1000}>1,000 rows</option><option value={10000}>10,000 rows</option><option value={100000}>100,000 rows</option>
      </select></label>
      <span>Only the visible window and overscan are rendered.</span>
      <button className="button subtle push-right" onClick={() => apiRef.current?.scrollToRow(0)}>First row</button>
      <button className="button subtle" onClick={() => apiRef.current?.scrollToRow(count - 1)}>Last row</button>
    </div>
    <DataGrid rows={rows} columns={virtualColumns} getRowId={getRowId} apiRef={apiRef}
      ariaLabel="Virtualized employees" height={520} rowHeight={56} overscan={5} showToolbar />
  </>;
}
