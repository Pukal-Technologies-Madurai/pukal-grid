import {useEffect, useState} from 'react';
import {RemoteDataGrid, type Sort} from '@tablio/react';
import {createBlockDatasource, type BlockDatasource} from '@tablio/react/datasource';
import '@tablio/react/style.css';

type RecordRow = {id: number; name: string; amount: number};
type Query = {sort: Sort[]};
const columns = [{id: 'name', width: 240}, {id: 'amount'}];
const getRowId = (row: RecordRow) => row.id;
export function RemoteExample() {
  const [datasource, setDatasource] = useState<BlockDatasource<RecordRow, Query> | null>(null);
  const [sort, setSort] = useState<Sort[]>([]);
  useEffect(() => {
    // Creating the resource in the effect also handles Strict Mode's setup/cleanup cycle.
    const source = createBlockDatasource<RecordRow, Query>({
      query: {sort: []}, blockSize: 200, maxBlocks: 30, maxConcurrent: 4,
      load: async ({startRow, endRow, query, signal}) => {
        const response = await fetch('/api/records', {
          method: 'POST', signal, headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({startRow, endRow, ...query}),
        });
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        return response.json();
      },
    });
    setDatasource(source);
    return () => source.dispose();
  }, []);
  if (!datasource) return <p role="status">Preparing datasource…</p>;
  return <RemoteDataGrid datasource={datasource} columns={columns} getRowId={getRowId}
    height={560} sort={sort} onSortChange={next => {
      setSort(next); datasource.reset({sort: next});
    }} />;
}
