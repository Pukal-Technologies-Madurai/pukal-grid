import { useEffect, useState } from 'react';
import { DataGrid, type GridColumn } from '@tablio/react';
import { createGridWorker } from '@tablio/react/worker';
import '@tablio/react/style.css';

type Row = { id: number; name: string; score: number };
const allRows: Row[] = Array.from({length: 20_000}, (_, id) => ({
  id, name: `Record ${id.toString().padStart(5, '0')}`, score: (id * 7919) % 10_000,
}));
const columns: GridColumn<Row>[] = [
  {id: 'id', header: 'ID', width: 100}, {id: 'name', header: 'Name', width: 190},
  {id: 'score', header: 'Score', width: 130},
];
const workerColumns = columns.map(({id}) => ({id}));
const getRowId = (row: Row) => row.id;

export default function WorkerExample() {
  const [query, setQuery] = useState('');
  const [descending, setDescending] = useState(false);
  const [rows, setRows] = useState<Row[]>(allRows);
  const [status, setStatus] = useState('Ready');
  useEffect(() => {
    const worker = createGridWorker({maxPending: 2});
    const controller = new AbortController();
    setStatus('Processing in a worker…');
    const timer = setTimeout(() => worker.run({rows: allRows, columns: workerColumns, query,
      sort: [{id: 'score', direction: descending ? 'desc' : 'asc'}]},
    {signal: controller.signal, timeoutMs: 15_000})
      .then(result => {setRows(result); setStatus(`${result.length.toLocaleString()} matching rows`);})
      .catch(error => {if (error.name !== 'AbortError') setStatus(`Worker error: ${error.message}`);}), 120);
    return () => {clearTimeout(timer); controller.abort(); worker.dispose();};
  }, [query, descending]);

  return <>
    <div className="demo-controls">
      <label htmlFor="worker-search">Search records</label>
      <input id="worker-search" type="search" value={query} onChange={event => setQuery(event.target.value)} />
      <button className="button subtle" onClick={() => setDescending(value => !value)}>
        Score: {descending ? 'highest first' : 'lowest first'}
      </button>
    </div>
    <p className="demo-note" role="status">{status}. Sorting and filtering run off the main thread; the grid virtualizes the results.</p>
    <DataGrid rows={rows} columns={columns} getRowId={getRowId}
      height={390} ariaLabel="Worker processed records" />
  </>;
}
