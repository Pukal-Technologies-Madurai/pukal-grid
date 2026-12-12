import { Link } from 'react-router-dom';
export default function NotFound() {
  return <div className="page-heading"><div className="eyebrow">404</div><h1>Page not found</h1><p>This documentation page does not exist.</p><Link className="button primary" to="/">Back to documentation</Link></div>;
}
