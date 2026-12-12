import { useRef, useState } from 'react';
import { DataGrid, toCsv, type GridApi } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId } from './data';
import { columns } from './columns';

export default function SelectionExample() {
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
  const [message, setMessage] = useState('');
  const apiRef = useRef<GridApi | null>(null);

  function exportRows() {
    const csv = selectedIds.size
      ? toCsv(employees.filter(row => selectedIds.has(row.id)), columns)
      : apiRef.current?.exportCsv();
    if (!csv) return;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'react-tablio-employees.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(`Exported ${selectedIds.size || employees.length} employees.`);
  }

  return <>
    <div className="demo-controls">
      <span role="status">{selectedIds.size} of {employees.length} selected</span>
      <button className="button subtle" onClick={() => setSelectedIds(new Set(employees.map(getRowId)))}>Select all</button>
      <button className="button subtle" disabled={!selectedIds.size} onClick={() => setSelectedIds(new Set())}>Clear selection</button>
      <button className="button primary push-right" onClick={exportRows}>Export {selectedIds.size ? 'selected' : 'all'} to CSV</button>
    </div>
    <DataGrid rows={employees} columns={columns} getRowId={getRowId} apiRef={apiRef}
      selectedIds={selectedIds} onSelectionChange={setSelectedIds} ariaLabel="Selectable employees"
      height={520} rowHeight={56} showToolbar pagination pageSize={6} />
    {message && <p className="demo-feedback" role="status">{message}</p>}
  </>;
}
