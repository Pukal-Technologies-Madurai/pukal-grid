import {useMemo, useState} from 'react';
import {DataGrid, type GridColumn, type CellEdit} from '@tablio/react';
import {Chart, aggregateChartData} from '@tablio/react/charts';
import '@tablio/react/style.css';

type Sale = {id: number; region: string; year: number; sales: number};
const getRowId = (row: Sale) => row.id;
const columns: GridColumn<Sale>[] = [
  {id: 'region', pinned: 'left', width: 180},
  {id: 'year', width: 100},
  {id: 'sales', editable: true, parse: text => {
    const value = Number(text);
    if (!Number.isFinite(value)) throw new Error('Enter a finite value');
    return value;
  }},
];
const groups = ['region'];
const aggregations = {sales: 'sum' as const};
export function SalesExample({initialRows}: {initialRows: Sale[]}) {
  const [rows, setRows] = useState(initialRows);
  const [error, setError] = useState('');
  const chart = useMemo(() => aggregateChartData(rows, {
    category: row => row.region, value: row => row.sales, operation: 'sum',
  }), [rows]);
  const commit = (changes: CellEdit<Sale>[]) => {
    const byId = new Map<number, Partial<Sale>>();
    for (const change of changes) byId.set(Number(change.id), {
      ...byId.get(Number(change.id)), [change.columnId]: change.value,
    });
    setRows(previous => previous.map(row => byId.has(row.id) ? {...row, ...byId.get(row.id)} : row));
    setError('');
  };
  return <section aria-label="Sales analysis">
    <DataGrid rows={rows} columns={columns} getRowId={getRowId}
      height={500} showToolbar cellSelection groupBy={groups} aggregations={aggregations}
      onCellEdit={change => commit([change])} onPasteCells={commit}
      onEditError={cause => setError(String(cause))} />
    {error && <p role="alert">{error}</p>}
    <Chart type="bar" data={chart} label="Total sales by region" />
  </section>;
}
