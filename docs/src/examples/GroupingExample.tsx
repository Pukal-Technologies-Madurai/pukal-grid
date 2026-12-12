import { useState } from 'react';
import { DataGrid, type Aggregation } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId } from './data';
import { columns } from './columns';

const groupBy = ['department'];
const aggregations: Record<string, Aggregation> = { salary: 'sum' };

export default function GroupingExample() {
  const [expanded, setExpanded] = useState<ReadonlySet<string | number> | 'all'>(new Set());
  return <>
    <div className="demo-controls">
      <span>Grouped by <strong>department</strong> · Salary totals per group</span>
      <button className="button subtle push-right" onClick={() => setExpanded('all')}>Expand all</button>
      <button className="button subtle" onClick={() => setExpanded(new Set())}>Collapse all</button>
    </div>
    <DataGrid rows={employees} columns={columns} getRowId={getRowId}
      groupBy={groupBy} aggregations={aggregations} expandedGroupIds={expanded}
      onExpandedGroupIdsChange={setExpanded} ariaLabel="Employees by department"
      height={520} rowHeight={56} showToolbar />
  </>;
}
