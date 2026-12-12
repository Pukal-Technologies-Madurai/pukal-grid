import { useMemo, useState } from 'react';
import { DataGrid, type FilterExpression } from '@tablio/react';
import '@tablio/react/style.css';
import { departments, employees, getRowId } from './data';
import { columns } from './columns';

export default function FilteringExample() {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [page, setPage] = useState(0);
  const filterExpression = useMemo<FilterExpression>(() => ({
    type: 'and', conditions: [
      ...(department ? [{ type: 'text' as const, columnId: 'department', operator: 'equals' as const, value: department }] : []),
      ...(activeOnly ? [{ type: 'text' as const, columnId: 'status', operator: 'equals' as const, value: 'Active' }] : []),
    ],
  }), [department, activeOnly]);

  return <>
    <div className="demo-controls">
      <label className="search-field">Search employees
        <input type="search" placeholder="Search any column…" value={query}
          onChange={event => { setQuery(event.target.value); setPage(0); }} />
      </label>
      <label>Department<select value={department}
        onChange={event => { setDepartment(event.target.value); setPage(0); }}>
        <option value="">All departments</option>
        {departments.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label className="checkbox-label"><input type="checkbox" checked={activeOnly}
        onChange={event => { setActiveOnly(event.target.checked); setPage(0); }} />Active only</label>
      <button className="button subtle" onClick={() => { setQuery(''); setDepartment(''); setActiveOnly(false); setPage(0); }}>Clear filters</button>
    </div>
    <DataGrid rows={employees} columns={columns} getRowId={getRowId}
      query={query} filterExpression={filterExpression} ariaLabel="Filtered employees"
      height={500} rowHeight={56} showToolbar pagination pageSize={6} page={page} onPageChange={setPage} />
  </>;
}
