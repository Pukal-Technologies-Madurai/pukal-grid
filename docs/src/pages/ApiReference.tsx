import { Link } from 'react-router-dom';
import PropsTable from '../components/PropsTable';
import { examples, type PropRow } from '../examples/registry';
import { packageVersion } from '../version';

const coreProps: PropRow[] = [
  { name: 'height / rowHeight', type: 'number', description: 'Defaults: 480 / 36. Minimums: 100 / 20 CSS pixels.' },
  { name: 'sort / onSortChange', type: 'Sort[] / callback', description: 'Controlled multi-sort. Omit sort to use internal sorting state.' },
  { name: 'loading / error / onRetry', type: 'boolean / unknown / callback', description: 'Loading, empty, and error overlays with an optional retry action.' },
  { name: 'ariaLabel', type: 'string', description: 'Accessible grid name. Defaults to "Data grid".' },
  { name: 'isRowSelectable', type: '(row: T) => boolean', description: 'Restricts which rows can be selected.' },
  { name: 'cellSelection', type: 'boolean', description: 'Enables rectangular cell selection and clipboard interactions.' },
  { name: 'treeParentId', type: '(row: T) => ID | null | undefined', description: 'Forms a hierarchy from row parent identities.' },
];

export default function ApiReference() {
  const rows = examples.flatMap(example => example.props).filter((row, index, all) => all.findIndex(item => item.name === row.name) === index);
  return <article>
    <div className="breadcrumb"><Link to="/">Documentation</Link><span>/</span><strong>API reference</strong></div>
    <header className="page-heading"><div className="eyebrow">v{packageVersion}</div><h1>The building blocks.</h1><p>A practical reference for the props and exports used in these demos. The package’s TypeScript declarations are the complete source of truth.</p></header>
    <section className="doc-section" id="components"><h2>Components & entry points</h2><PropsTable rows={[
      { name: 'DataGrid', type: '@tablio/react', description: 'Client-side virtualized grid with sorting, filtering, selection, editing, and grouping.' },
      { name: 'RemoteDataGrid', type: '@tablio/react', description: 'Virtualized grid connected to a block datasource.' },
      { name: 'PivotGrid', type: '@tablio/react', description: 'Pivot with rowGroupBy, pivotBy, and aggregated values.' },
      { name: 'Sparkline / Chart', type: '@tablio/react/charts', description: 'Opt-in SVG sparklines and single-series chart primitives.' },
      { name: 'createBlockDatasource', type: '@tablio/react/datasource', description: 'Bounded block cache with cancellation, concurrency limits, and retry support.' },
      { name: 'createGridWorker', type: '@tablio/react/worker', description: 'Optional worker processing for structured-cloneable data.' },
      { name: 'createFormulaEvaluator', type: '@tablio/react/formulas', description: 'Validated numeric formulas with references and arithmetic.' },
    ]} /></section>
    <section className="doc-section" id="props"><h2>Props & options used in the examples</h2><PropsTable rows={rows} /></section>
    <section className="doc-section"><h2>Additional grid props</h2><PropsTable rows={coreProps} /></section>
    <section className="doc-section" id="keyboard"><h2>Keyboard interaction</h2><PropsTable rows={[
      { name: 'Move between cells', type: 'Arrow keys', description: 'Navigate the grid from a focused cell.' },
      { name: 'Jump within the grid', type: 'Home / End / Page Up / Page Down', description: 'Navigate to column edges or move a viewport at a time.' },
      { name: 'Select a row', type: 'Space', description: 'Toggle the focused row when selection is enabled.' },
      { name: 'Edit a cell', type: 'Enter / F2', description: 'Begin editing an editable cell. Enter commits; Escape cancels.' },
      { name: 'Copy / paste', type: 'Ctrl or Cmd + C / V', description: 'Uses cell selection and the clipboard. Paste requires an application callback.' },
      { name: 'Open or close a tree or group row', type: 'Right / Left', description: 'In the first column. Left on a closed row moves to its parent.' },
      { name: 'Move between headers', type: 'Left / Right / Home / End', description: 'The header is one Tab stop. Down moves into the rows.' },
      { name: 'Resize a column', type: 'Shift + Left / Right', description: 'Changes the width of the focused header’s column by 10 pixels.' },
    ]} /></section>
    <section className="doc-section" id="boundaries"><h2>Current boundaries</h2><ul className="prose-list"><li>Remote sorting and filtering belong to your backend. Remote grids do not support client pagination or client grouping.</li><li>Rows have a fixed height. Avoid pinning more columns than the viewport can display.</li><li>CSV is supported; Excel and PDF export are not included.</li><li>Charts are single-series primitives. Formula support is numeric, not Excel formula compatibility.</li><li>The package is a beta. It has not been tested with screen readers or on physical touch devices.</li></ul></section>
  </article>;
}
