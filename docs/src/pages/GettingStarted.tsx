import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import CodeBlock from '../components/CodeBlock';
import { packageName, packageVersion, releaseLabel } from '../version';

const target = releaseLabel === 'stable' ? packageName : `${packageName}@${releaseLabel}`;
const minimal = `import { DataGrid, type GridColumn } from '${packageName}';
import '${packageName}/style.css';

type Person = { id: number; name: string; role: string };

const rows: Person[] = [
  { id: 1, name: 'Olivia Rhye', role: 'Designer' },
  { id: 2, name: 'Phoenix Baker', role: 'Engineer' },
];
const columns: GridColumn<Person>[] = [
  { id: 'name', header: 'Name', width: 220 },
  { id: 'role', header: 'Role', width: 180 },
];
const getRowId = (row: Person) => row.id;

export default function People() {
  return <DataGrid rows={rows} columns={columns}
    getRowId={getRowId} height={400} ariaLabel="People" />;
}`;
const options = `<DataGrid rows={rows} columns={columns} getRowId={getRowId}
  height={400} ariaLabel="People"
  showToolbar showQuickFilter showColumnFilters
  pagination pageSize={25} />`;
const editing = `import { DataGrid, useGridHistory, type GridColumn } from '${packageName}';

const columns: GridColumn<Person>[] = [
  { id: 'name', header: 'Name', width: 220, editable: true },
  { id: 'role', header: 'Role', width: 180 },
];

export default function EditablePeople() {
  const history = useGridHistory(rows, { columns, getRowId });
  return <DataGrid rows={history.rows} columns={columns}
    getRowId={getRowId} height={400} ariaLabel="People"
    onCellEdit={history.onCellEdit} />;
}`;

export default function GettingStarted() {
  return <article>
    <div className="breadcrumb"><Link to="/">Documentation</Link><span>/</span><strong>Getting started</strong></div>
    <header className="page-heading"><div className="eyebrow">The essentials</div><h1>Start with a few rows.</h1><p>Install the package, import one stylesheet, and render your first grid.</p></header>
    {releaseLabel !== 'stable' && <aside className="info-callout"><Info size={21} /><div><strong>Version {packageVersion} is a {releaseLabel} release.</strong><p>The API can still change before 1.0. It has not been tested with screen readers or on physical touch devices.</p></div></aside>}
    <section className="doc-section" id="install"><h2>Install</h2><p>You need a React 18 or 19 app. TypeScript types are included.</p>
      <CodeBlock compact language="bash" title="npm" code={`npm install ${target}`} />
      <CodeBlock compact language="bash" title="pnpm" code={`pnpm add ${target}`} />
      <CodeBlock compact language="bash" title="yarn" code={`yarn add ${target}`} />
    </section>
    <section className="doc-section" id="first-grid"><h2>Render your first grid</h2><p>Give the grid your rows, column definitions, and a function that returns a unique ID for each row. Import the stylesheet once in your app.</p><CodeBlock code={minimal} title="People.tsx" /></section>
    <section className="doc-section" id="features"><h2>Turn on built-in features</h2><p>Click a header to sort; that works by default. Search, filters, and paging are props.</p><CodeBlock code={options} title="People.tsx" /></section>
    <section className="doc-section" id="editing"><h2>Make cells editable</h2><p>The grid proposes each change and your app saves it. <code>useGridHistory</code> handles the rows for you and adds undo and redo. Double-click a cell, or press Enter, to edit.</p><CodeBlock code={editing} title="EditablePeople.tsx" />
      <p>See <Link to="/examples/history">Editing with undo &amp; redo</Link> for a working version.</p></section>
    <section className="doc-section" id="stable-inputs"><h2>Good to know</h2><ul className="prose-list">
      <li><strong>Keep props stable.</strong> Define columns and callbacks outside the component, or use <code>useMemo</code> and <code>useCallback</code>.</li>
      <li><strong>Update rows immutably.</strong> Pass a new array when data changes.</li>
      <li><strong>Set a height.</strong> Only visible rows are rendered, so the grid needs a fixed <code>height</code>. It includes the header, toolbar, and paging.</li>
      <li><strong>Using Next.js App Router?</strong> Add <code>'use client'</code> at the top of the file that renders the grid.</li>
      <li><strong>Looks unstyled?</strong> Check that <code>{packageName}/style.css</code> is imported.</li>
    </ul></section>
    <div className="next-page"><span>Your first grid is ready.</span><Link to="/examples/basic">Explore the examples</Link></div>
  </article>;
}
