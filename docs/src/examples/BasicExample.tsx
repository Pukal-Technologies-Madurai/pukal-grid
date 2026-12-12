import { DataGrid } from '@tablio/react';
import '@tablio/react/style.css';
import { employees, getRowId } from './data';
import { columns } from './columns';

export default function BasicExample() {
  return <DataGrid rows={employees} columns={columns} getRowId={getRowId}
    ariaLabel="Employee directory" height={520} rowHeight={56}
    showToolbar pagination pageSize={6} />;
}
