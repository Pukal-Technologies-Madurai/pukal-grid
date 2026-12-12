export type Employee = {
  id: number;
  name: string;
  email: string;
  role: string;
  department: string;
  status: 'Active' | 'On leave' | 'Contract';
  salary: number;
  progress: number;
  activity: number[];
};

const people = [
  ['Olivia Rhye', 'Product Designer', 'Design', 'Active'],
  ['Phoenix Baker', 'Engineering Lead', 'Engineering', 'Active'],
  ['Lana Steiner', 'People Partner', 'People', 'On leave'],
  ['Demi Wilkinson', 'Frontend Engineer', 'Engineering', 'Active'],
  ['Drew Cano', 'Growth Manager', 'Marketing', 'Contract'],
  ['Natali Craig', 'Product Manager', 'Product', 'Active'],
  ['Orlando Diggs', 'UX Researcher', 'Design', 'Active'],
  ['Andi Lane', 'Backend Engineer', 'Engineering', 'On leave'],
  ['Kate Morrison', 'Content Strategist', 'Marketing', 'Active'],
  ['Arjun Kumar', 'Data Engineer', 'Engineering', 'Active'],
  ['Priya Sharma', 'Brand Designer', 'Design', 'Contract'],
  ['Noah Williams', 'Talent Specialist', 'People', 'Active'],
  ['Mia Chen', 'Product Analyst', 'Product', 'Active'],
  ['James Wilson', 'DevOps Engineer', 'Engineering', 'Active'],
  ['Sofia Martinez', 'Campaign Manager', 'Marketing', 'On leave'],
  ['Ethan Park', 'UI Designer', 'Design', 'Active'],
  ['Isabella Rossi', 'QA Engineer', 'Engineering', 'Contract'],
  ['Lucas Silva', 'Product Lead', 'Product', 'Active'],
  ['Amara Okafor', 'People Operations', 'People', 'Active'],
  ['Leo Fischer', 'Security Engineer', 'Engineering', 'Active'],
  ['Ava Thompson', 'Visual Designer', 'Design', 'On leave'],
  ['Ravi Patel', 'Software Engineer', 'Engineering', 'Active'],
  ['Emma Davis', 'SEO Specialist', 'Marketing', 'Contract'],
  ['Oliver Brown', 'Research Lead', 'Product', 'Active'],
] as const;

// Deterministic, fictional data: refreshing a demo keeps the same values.
export const employees: Employee[] = people.map(([name, role, department, status], index) => ({
  id: index + 1, name, role, department, status,
  email: `${name.toLowerCase().replaceAll(' ', '.')}@example.com`,
  salary: 68000 + ((index * 7300) % 65000),
  progress: 35 + ((index * 17) % 66),
  activity: Array.from({ length: 12 }, (_, month) => 12 + ((index * 7 + month * 11) % 31) + month * 3),
}));

export const departments = ['Design', 'Engineering', 'Marketing', 'People', 'Product'];
export const getRowId = (row: Employee) => row.id;
export const money = (value: unknown) => typeof value === 'number'
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
  : '';

export function makeEmployees(count: number): Employee[] {
  return Array.from({ length: count }, (_, index) => ({
    ...employees[index % employees.length],
    id: index + 1,
    name: `${employees[index % employees.length].name} ${index + 1}`,
    email: `employee.${index + 1}@example.com`,
  }));
}
