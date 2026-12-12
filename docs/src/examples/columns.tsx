import type { GridColumn } from '@tablio/react';
import { money, type Employee } from './data';

export const columns: GridColumn<Employee>[] = [
  { id: 'name', header: 'Employee', width: 238, render: ({ row }) => (
    <span className="person-cell">
      <span className={`avatar avatar-${row.id % 5}`} aria-hidden="true">
        {row.name.split(' ').slice(0, 2).map(part => part[0]).join('')}
      </span>
      <span><strong>{row.name}</strong><small>{row.email}</small></span>
    </span>
  ) },
  { id: 'role', header: 'Role', width: 190 },
  { id: 'department', header: 'Department', width: 145 },
  { id: 'status', header: 'Status', width: 130, render: ({ value }) => (
    <span className={`status-badge status-${String(value).toLowerCase().replaceAll(' ', '-')}`}>
      <span aria-hidden="true" />{value}
    </span>
  ) },
  { id: 'salary', header: 'Salary', width: 130, format: money },
];
