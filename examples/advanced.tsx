import {useRef, useState} from 'react';
import {DataGrid, useGridHistory, type GridApi, type GridColumn, type GridState} from '../src/index.js';

type Invoice = {id: number; customer: {name: string}; amount: number; paid: boolean};
const initialRows: Invoice[] = [{id: 1, customer: {name: 'Example company'}, amount: 125, paid: false}];
const getRowId = (row: Invoice) => row.id;
const columns: GridColumn<Invoice>[] = [
  {id: 'customer', field: 'customer.name', header: 'Customer', pinned: 'left', editable: true,
    valueSetter: ({row, value}) => ({...row, customer: {...row.customer, name: String(value)}})},
  {id: 'amount', header: 'Amount', editor: 'number', editable: true, filterType: 'number',
    validate: value => Number(value) >= 0 ? null : 'Amount must be nonnegative'},
  {id: 'paid', header: 'Paid', editor: 'checkbox', editable: true},
];

export function AdvancedExample() {
  const history = useGridHistory(initialRows, {columns, getRowId, limit: 30});
  const apiRef = useRef<GridApi | null>(null);
  const [saved, setSaved] = useState<GridState | null>(null);
  return <DataGrid rows={history.rows} columns={columns} getRowId={getRowId} apiRef={apiRef}
    onCellEdit={history.onCellEdit} onPasteCells={history.onPasteCells} cellSelection
    showToolbar showQuickFilter showColumnFilters showDensitySelector enableFullscreen
    enableRowSelection selectAllMode="filtered" pagination pageSizeOptions={[10, 25, 50]}
    initialState={{pageSize: 10, density: 'comfortable'}}
    renderDetailPanel={({row}) => <p>Invoice for {row.customer.name}</p>}
    renderRowActions={({rowId}) => <button onClick={() => history.transaction({remove: [rowId]})}>Remove</button>}
    renderToolbar={() => <>
      <button onClick={history.undo} disabled={!history.canUndo}>Undo</button>
      <button onClick={history.redo} disabled={!history.canRedo}>Redo</button>
      <button onClick={() => setSaved(apiRef.current!.getState())}>Save view</button>
      <button disabled={!saved} onClick={() => saved && apiRef.current!.restoreState(saved)}>Restore view</button>
    </>}
  />;
}
