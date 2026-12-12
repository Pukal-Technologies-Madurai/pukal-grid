import { useState } from 'react';
import { DataGrid, type CellRange, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';

type Order = {id: number; customer: {name: string}; units: number; unitPrice: number};
const orders: Order[] = [
  {id: 101, customer: {name: 'Asha'}, units: 3, unitPrice: 42},
  {id: 102, customer: {name: 'Mina'}, units: 5, unitPrice: 18},
  {id: 103, customer: {name: 'Leo'}, units: 2, unitPrice: 65},
  {id: 104, customer: {name: 'Noah'}, units: 7, unitPrice: 12},
];
const columns: GridColumn<Order>[] = [
  {id: 'customer', field: 'customer.name', header: 'Customer', width: 160},
  {id: 'units', header: 'Units', width: 110},
  {id: 'total', header: 'Total', width: 120, valueGetter: row => row.units * row.unitPrice,
    format: value => `$${Number(value).toFixed(2)}`},
];

export default function ExtensionExample() {
  const [mode, setMode] = useState<'normal' | 'loading' | 'error'>('normal');
  const [activity, setActivity] = useState('Select a cell or row.');
  const onRange = (range: CellRange) => setActivity(`Selected rows ${range.anchor.row + 1} to ${range.focus.row + 1}`);
  return <>
    <div className="demo-controls">
      <button className="button subtle" onClick={() => setMode('normal')}>Show data</button>
      <button className="button subtle" onClick={() => setMode('loading')}>Show loading</button>
      <button className="button subtle" onClick={() => setMode('error')}>Show error</button>
      <span role="status">{activity}</span>
    </div>
    <p className="demo-note">The customer column reads a nested field. Total is calculated by a value getter. Try the search input, drag a cell range, and use the loading and error controls.</p>
    <DataGrid rows={mode === 'loading' ? [] : orders} columns={columns} getRowId={row => row.id}
      height={330} ariaLabel="Extended order grid" cellSelection onCellRangeChange={onRange}
      loading={mode === 'loading'} error={mode === 'error' ? new Error('Orders could not load') : undefined}
      onRetry={() => setMode('normal')}
      showToolbar showQuickFilter localeText={{search: 'Find orders', noRows: 'No matching orders', retry: 'Try again'}}
      renderToolbar={({rowCount}) => <span>{rowCount} order records</span>}
      onRowClick={({rowId}) => setActivity(`Opened order ${rowId}`)}
      onCellClick={({columnId, rowId}) => setActivity(`Selected ${columnId} in order ${rowId}`)} />
  </>;
}
