import { DataGrid, type GridColumn } from '@tablio/react';
import { Sparkline } from '@tablio/react/charts';
import '@tablio/react/style.css';
import { employees, getRowId, type Employee } from './data';
import { columns } from './columns';

const customColumns: GridColumn<Employee>[] = [
  columns[0], columns[2], columns[3],
  { id: 'progress', header: 'Quarterly target', width: 180, render: ({ value }) => (
    <span className="progress-cell"><progress value={value} max={100} aria-label="Quarterly target completion" />{value}%</span>
  ) },
  { id: 'activity', header: 'Activity trend', width: 180, sortable: false, render: ({ row }) => (
    <Sparkline values={row.activity} color="#087f6b" width={140} height={30} label={`${row.name} monthly activity`} />
  ) },
];

export default function CustomCellsExample() {
  return <DataGrid rows={employees} columns={customColumns} getRowId={getRowId}
    ariaLabel="Employee activity" height={520} rowHeight={56} showToolbar pagination pageSize={6} />;
}
