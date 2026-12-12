import { useMemo, useState } from 'react';
import { DataGrid, type GridColumn } from '@tablio/react';
import { Chart, aggregateChartData, type ChartDatum } from '@tablio/react/charts';
import '@tablio/react/style.css';
import { employees, type Employee } from './data';

const columns: GridColumn<Employee>[] = [
  { id: 'name', header: 'Employee', width: 190 },
  { id: 'department', header: 'Department', width: 160 },
  { id: 'salary', header: 'Salary', width: 140, format: value => `$${Number(value).toLocaleString()}` },
];
const chartTypes = ['bar', 'line', 'pie'] as const;

export default function ChartsExample() {
  const [type, setType] = useState<(typeof chartTypes)[number]>('bar');
  const [department, setDepartment] = useState('');
  const data = useMemo<ChartDatum[]>(() => aggregateChartData(employees, {
    category: row => row.department, value: row => row.salary, operation: 'mean',
  }), []);
  const filtered = useMemo(() => department ? employees.filter(row => row.department === department) : employees, [department]);

  return <>
    <div className="demo-controls">
      <label htmlFor="chart-type">Chart type</label>
      <select id="chart-type" value={type} onChange={event => setType(event.target.value as typeof type)}>
        {chartTypes.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
      <button className="button subtle" disabled={!department} onClick={() => setDepartment('')}>Show all departments</button>
    </div>
    <p className="demo-note">Average salary by department. Select a chart mark with a click, Enter, or Space to filter the grid.</p>
    <div style={{maxWidth: '100%', overflowX: 'auto'}}>
      <Chart type={type} data={data} width={560} height={260} label="Average salary by department"
        onDatumClick={datum => setDepartment(String(datum.x))} />
    </div>
    <p aria-live="polite" className="demo-note">{department ? `Showing ${department}` : 'Showing all departments'}</p>
    <DataGrid rows={filtered} columns={columns} getRowId={row => row.id}
      height={330} pagination pageSize={6} ariaLabel="Chart selection results" />
  </>;
}
