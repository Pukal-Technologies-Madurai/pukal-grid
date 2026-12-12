import { useState } from 'react';
import { DataGrid, type GridColumn } from '@tablio/react';
import '@tablio/react/style.css';
import { departments, employees, getRowId, type Employee } from './data';
import { columns } from './columns';

const filterColumns: GridColumn<Employee>[] = columns.map(column => ({...column,
  ...(column.id === 'department' && {filterType: 'select' as const, filterOptions: departments}),
  ...(column.id === 'status' && {filterType: 'select' as const, filterOptions: ['Active', 'On leave', 'Contract']}),
  ...(column.id === 'salary' && {filterType: 'number' as const}),
}));

export default function ControlsExample() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  return <>
    <div className="demo-controls"><span>All controls below are provided by the package.</span>
      <button className="button subtle" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}>Toggle theme</button>
    </div>
    <DataGrid rows={employees} columns={filterColumns} getRowId={getRowId} ariaLabel="Built-in controls"
      height={580} showToolbar showQuickFilter showColumnFilters enableRowSelection showDensitySelector
      enableFullscreen theme={theme} pagination pageSizeOptions={[5, 10, 25]} initialState={{pageSize: 5}}
      renderToolbar={({clearFilters}) => <button onClick={clearFilters}>Clear filters</button>} />
  </>;
}
