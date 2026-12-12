import type { PropRow } from '../examples/registry';

export default function PropsTable({ rows }: { rows: PropRow[] }) {
  return <div className="props-table-wrap"><table className="props-table">
    <thead><tr><th scope="col">Prop / option</th><th scope="col">Type</th><th scope="col">Description</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.name}><th scope="row"><code>{row.name}</code></th><td><code>{row.type}</code></td><td>{row.description}</td></tr>)}</tbody>
  </table></div>;
}
