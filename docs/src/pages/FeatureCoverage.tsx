import { Link } from 'react-router-dom';
import inventory from '../../../feature-coverage.json';
import { examples } from '../examples/registry';

const demonstrations: Record<string, string> = {
  'row-virtualization': 'virtualization', 'column-virtualization': 'virtualization',
  'row-identity': 'basic', accessors: 'extension', renderers: 'custom-cells',
  sorting: 'basic', 'quick-filter': 'controls', 'typed-filtering': 'filtering',
  'filter-inputs': 'controls', resize: 'columns', reorder: 'columns',
  visibility: 'columns', pinning: 'columns', autosize: 'state',
  'row-selection': 'selection', 'select-all': 'controls', 'cell-range': 'editing',
  keyboard: 'basic', editing: 'editing', 'typed-editors': 'history',
  validation: 'editing', paste: 'editing', 'edit-history': 'history',
  transactions: 'history', pagination: 'basic', grouping: 'grouping',
  aggregation: 'grouping', tree: 'models', pivot: 'models',
  'block-loading': 'remote', 'remote-query': 'remote', workers: 'worker',
  charts: 'charts', csv: 'selection', appearance: 'controls',
  fullscreen: 'controls', localization: 'extension', state: 'state', 'details-actions': 'details',
  customization: 'extension', overlays: 'extension',
  'row-pinning': 'layout', 'column-groups': 'layout', 'async-validation': 'async-validation',
};

export default function FeatureCoverage() {
  const counts = Object.fromEntries(['implemented', 'partial', 'missing'].map(status => [
    status, inventory.features.filter(feature => feature.status === status).length,
  ]));
  return <article>
    <div className="breadcrumb"><Link to="/">Documentation</Link><span>/</span><strong>Feature coverage</strong></div>
    <header className="page-heading"><div className="eyebrow">Product status</div><h1>What React Tablio supports.</h1>
      <p>This inventory tracks the package against a provisional set of data-grid contracts. It is not an AG Grid compatibility or performance score. Select a live example to try an implemented capability.</p>
    </header>
    <p className="coverage-summary">{counts.implemented} implemented · {counts.partial} partial · {counts.missing} planned</p>
    <div className="coverage-table-wrap"><table className="coverage-table"><thead><tr><th scope="col">Capability</th><th scope="col">Status</th><th scope="col">Try it</th></tr></thead>
      <tbody>{inventory.features.map(feature => {
        const example = examples.find(item => item.id === demonstrations[feature.id]);
        return <tr key={feature.id}><th scope="row">{feature.name}{'limits' in feature && feature.limits ? <small>{feature.limits}</small> : null}</th>
          <td><span className={`coverage-status coverage-${feature.status}`}>{feature.status === 'missing' ? 'Planned' : feature.status}</span></td>
          <td>{feature.status === 'implemented' && example ? <Link to={`/examples/${example.id}`}>{example.shortTitle}</Link> : feature.status === 'implemented' ? <Link to="/api">API reference</Link> : '—'}</td></tr>;
      })}</tbody></table></div>
    <p className="demo-note">The full typed API lives in the package declarations. This page is generated from the package’s tracked feature inventory, so unfinished capabilities remain visible.</p>
  </article>;
}
