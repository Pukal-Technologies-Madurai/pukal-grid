import { useEffect, useState } from 'react';
import { RemoteDataGrid, buildRowModel, type Sort } from '@tablio/react';
import { createBlockDatasource, type BlockDatasource } from '@tablio/react/datasource';
import '@tablio/react/style.css';
import { makeEmployees, getRowId, type Employee } from './data';
import { columns } from './columns';

type Query = { sort: Sort[] };

// Simulates an API delay and respects cancellation. Replace with fetch in your app.
function delay(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Aborted', 'AbortError')); return; }
    const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, 450);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export default function RemoteExample() {
  const [source, setSource] = useState<BlockDatasource<Employee, Query> | null>(null);
  const [sort, setSort] = useState<Sort[]>([]);
  const [requests, setRequests] = useState(0);
  useEffect(() => {
    let active = true;
    const serverRows = makeEmployees(5000);
    // Construct in the effect so Strict Mode can safely dispose and recreate it.
    const datasource = createBlockDatasource<Employee, Query>({
      blockSize: 50, maxBlocks: 10, maxConcurrent: 2, query: { sort: [] },
      load: async ({ startRow, endRow, query, signal }) => {
        await delay(signal);
        if (active) setRequests(previous => previous + 1);
        const result = buildRowModel(serverRows, columns, { sort: query.sort });
        return { rows: result.slice(startRow, endRow), rowCount: result.length };
      },
    });
    setSource(datasource);
    return () => { active = false; datasource.dispose(); };
  }, []);

  return <>
    <div className="demo-controls">
      <span className="label-chip">Simulated API</span>
      <span>5,000 rows · 50 per block · 450 ms delay</span>
      <span className="push-right" role="status">{requests} blocks loaded</span>
      <button className="button subtle" onClick={() => { setRequests(0); source?.reset({ sort }); }}>Reload data</button>
    </div>
    {source ? <RemoteDataGrid datasource={source} columns={columns} getRowId={getRowId}
      sort={sort} onSortChange={next => { setSort(next); source.reset({ sort: next }); }}
      totalRowCount={5000} height={520} rowHeight={56} showToolbar ariaLabel="Remote employees" />
      : <p role="status">Preparing datasource…</p>}
  </>;
}
