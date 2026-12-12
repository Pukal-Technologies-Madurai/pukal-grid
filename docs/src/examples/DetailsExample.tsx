import { useState } from 'react';
import { DataGrid } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId, money, type Employee } from './data';
import { columns } from './columns';

const detail = ({row}: {row: Employee}) => <div className="employee-detail">
  <h3>{row.name}</h3><p>{row.role} · {row.department}</p>
  <dl><dt>Email</dt><dd>{row.email}</dd><dt>Annual salary</dt><dd>{money(row.salary)}</dd><dt>Status</dt><dd>{row.status}</dd></dl>
</div>;

export default function DetailsExample() {
  const [message, setMessage] = useState('Use + to expand an employee profile.');
  return <>
    <DataGrid rows={employees} columns={columns} getRowId={getRowId} height={580} rowHeight={56} pagination pageSize={6}
      showToolbar renderDetailPanel={detail} detailRowHeight={200} ariaLabel="Employee detail panels"
      renderRowActions={({row}) => <button className="button subtle" onClick={() => setMessage(`Review requested for ${row.name}. This is a local demo action.`)}>Review</button>} />
    <p className="demo-feedback" role="status">{message}</p>
  </>;
}
