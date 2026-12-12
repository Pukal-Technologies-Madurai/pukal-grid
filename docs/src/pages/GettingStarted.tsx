import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import CodeBlock from '../components/CodeBlock';

const minimal = `import { DataGrid, type GridColumn } from 'pukal-grid';
import 'pukal-grid/style.css';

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

export default function App() {
  return <DataGrid rows={rows} columns={columns}
    getRowId={getRowId} height={400}
    showToolbar pagination pageSize={10} />;
}`;

export default function GettingStarted() {
  return <article>
    <div className="breadcrumb"><Link to="/">Documentation</Link><span>/</span><strong>Getting started</strong></div>
    <header className="page-heading"><div className="eyebrow">The essentials</div><h1>Start with a few rows.</h1><p>Set up your local React + Vite playground, render your first grid, and build from there.</p></header>
    <aside className="info-callout"><Info size={21} /><div><strong>You're already in the playground.</strong><p>This app links the package at <code>..</code> as a local dependency. Until a public release is ready, use the local package or a packed tarball.</p></div></aside>
    <section className="doc-section" id="setup"><h2>Run this documentation app</h2><p>From the workspace root, install dependencies and start the Vite development server. Use Node 20.19+ or 22.12+.</p>
      <CodeBlock compact language="bash" title="Terminal" code={'cd docs\nnpm install\nnpm run dev'} />
      <p className="muted">On Windows PowerShell, use <code>npm.cmd</code> if your execution policy blocks <code>npm.ps1</code>.</p>
    </section>
    <section className="doc-section"><h2>Add Pukal Grid to another Vite app</h2><p>Create a React + TypeScript app, then install the local library using the correct relative path from your new app.</p>
      <CodeBlock compact language="bash" title="Terminal" code={'npm create vite@latest my-grid-app -- --template react-ts\ncd my-grid-app\nnpm install\nnpm install ../path/to/table_component'} />
      <p>A linked package may have its own React development dependency. Deduplicate React in your Vite config so hooks use a single React instance.</p>
      <CodeBlock title="vite.config.ts" code={`import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  optimizeDeps: { exclude: ['pukal-grid'] },
});`} />
      <p>For a release-style installation, run <code>npm pack</code> in the library folder, then install the generated <code>.tgz</code> in your app. React 18 and 19 are supported peers.</p>
    </section>
    <section className="doc-section" id="first-grid"><h2>Render your first grid</h2><p>Give the grid records, column definitions, and a stable row identity. Import the package stylesheet once in your app.</p><CodeBlock code={minimal} title="App.tsx" /></section>
    <section className="doc-section"><h2>Keep your inputs stable</h2><ul className="prose-list"><li>Define static rows and columns outside the component, or use <code>useMemo</code> for values derived from state.</li><li>Use unique, stable IDs for rows and columns.</li><li>Update rows immutably when committing edits. The grid proposes changes; your app owns the data.</li><li>Set a fixed <code>height</code> and <code>rowHeight</code>. Grid height includes its header, toolbar, and pagination.</li></ul></section>
    <section className="doc-section" id="testing"><h2>Test and build</h2><p>The playground includes Vitest + Testing Library interaction tests and Playwright browser smoke tests.</p>
      <CodeBlock compact language="bash" title="Terminal" code={'npm test\nnpm run build\nnpm run test:e2e'} />
      <p>Browser tests use installed Microsoft Edge by default. To use Playwright Chromium, run <code>npx playwright install chromium</code> and set <code>PLAYWRIGHT_BROWSER=chromium</code>. See the project README for details.</p>
    </section>
    <div className="next-page"><span>Your first example is ready.</span><Link to="/examples/basic">Explore the basic table</Link></div>
  </article>;
}
