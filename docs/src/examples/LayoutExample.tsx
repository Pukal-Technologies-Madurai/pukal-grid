import { useMemo, useState } from 'react';
import { DataGrid, type GridColumn, type GridColumnGroup } from '@tablio/react';
import '@tablio/react/style.css';

type Sales = { id: string; region: string; manager: string; q1: number; q2: number; q3: number; q4: number };
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const quarters = ['q1', 'q2', 'q3', 'q4'] as const;
const yearTotal = (row: Sales) => quarters.reduce((sum, quarter) => sum + row[quarter], 0);
const getRowId = (row: Sales) => row.id;

const sales: Sales[] = ['North', 'South', 'East', 'West', 'Central', 'Coastal', 'Highlands', 'Islands'].map((region, index) => ({
  id: region, region, manager: ['Asha', 'Ben', 'Mina', 'Omar'][index % 4]!,
  q1: 42000 + index * 1500, q2: 47000 + index * 900, q3: 39000 + index * 2100, q4: 52000 + index * 1200,
}));
const target: Sales[] = [{ id: 'target', region: 'Regional target', manager: '', q1: 45000, q2: 48000, q3: 45000, q4: 55000 }];

const columns: GridColumn<Sales>[] = [
  { id: 'region', header: 'Region', width: 180, pinned: 'left' },
  { id: 'manager', header: 'Manager', width: 140 },
  ...quarters.map((quarter): GridColumn<Sales> => ({
    id: quarter, header: quarter.toUpperCase(), width: 120, groupShow: 'open', format: value => currency.format(Number(value)),
  })),
  { id: 'year', header: 'Full year', width: 140, valueGetter: yearTotal, format: value => currency.format(Number(value)) },
];
const columnGroups: GridColumnGroup[] = [
  { id: 'territory', header: 'Territory', children: ['region', 'manager'] },
  { id: 'revenue', header: 'Revenue', children: [...quarters, 'year'] },
];

export default function LayoutExample() {
  const [query, setQuery] = useState('');
  const totals = useMemo<Sales[]>(() => {
    const sum = (quarter: typeof quarters[number]) => sales.reduce((total, row) => total + row[quarter], 0);
    return [{ id: 'total', region: 'All regions', manager: '', q1: sum('q1'), q2: sum('q2'), q3: sum('q3'), q4: sum('q4') }];
  }, []);
  return <>
    <div className="demo-controls">
      <label>Search regions <input value={query} onChange={event => setQuery(event.target.value)} /></label>
      <span>Select <strong>Revenue</strong> to show the quarters.</span>
    </div>
    <DataGrid rows={sales} columns={columns} getRowId={getRowId} query={query}
      columnGroups={columnGroups} pinnedTopRows={target} pinnedBottomRows={totals}
      height={420} ariaLabel="Regional revenue" />
  </>;
}
