import { Link } from 'react-router-dom';
import { Braces, Layers3, SlidersHorizontal, Code2, Zap, Check } from 'lucide-react';
import ExamplePreview from '../components/ExamplePreview';
import { examples } from '../examples/registry';
import { packageVersion } from '../version';

export default function Overview() {
  return <article>
    <div className="breadcrumb"><span>Documentation</span><span>/</span><strong>Overview</strong></div>
    <header className="hero">
      <div className="hero-copy"><div className="release-badge"><span />Meet Pukal Grid <span className="release-version">v{packageVersion}</span></div>
        <h1>Make room for<br /><span>better data.</span></h1>
        <p>A flexible React data grid for the way you build.<br className="desktop-break" /> Explore live examples, learn the API, and make it yours.</p>
        <div className="hero-actions"><Link className="button primary" to="/getting-started">Get started</Link><Link className="button secondary" to="/examples/basic"><Code2 size={17} />Explore examples</Link></div>
        <div className="hero-meta"><span><Check size={14} />React 18 & 19</span><span><Check size={14} />TypeScript ready</span><span><Check size={14} />MIT licensed</span></div>
      </div>
      <div className="hero-art" aria-hidden="true"><div className="art-label"><Layers3 size={15} />Your data. Your way.</div><div className="mini-grid"><div className="mini-head"><i /><i /><i /></div>{[0, 1, 2, 3, 4].map(row => <div className={`mini-row mini-row-${row}`} key={row}><b /><span /><em /></div>)}</div><span className="art-tag"><Zap size={14} />Virtualized by design</span></div>
    </header>
    <div className="feature-strip">
      <div><Zap /><span><strong>Built to scroll</strong><small>Virtual rows and columns</small></span></div>
      <div><SlidersHorizontal /><span><strong>You're in control</strong><small>Compose the features you need</small></span></div>
      <div><Braces /><span><strong>Made for React</strong><small>Simple props. Familiar patterns.</small></span></div>
    </div>
    <section id="live-example" className="overview-demo"><div className="section-heading"><div><div className="eyebrow">Less setup. More building.</div><h2>A real grid. Ready to explore.</h2></div><Link to="/examples/basic">Open full example</Link></div>
      <p className="section-description">Sort a column, flip through pages, or open the source. This is the actual Pukal Grid component.</p>
      <ExamplePreview example={examples.find(example => example.id === 'basic')!} />
    </section>
    <section className="doc-section" id="examples"><div className="section-heading"><h2>Find your starting point</h2><span>{examples.length} focused, working examples</span></div>
      <div className="example-links">{[
        { id: 'filtering', icon: SlidersHorizontal, text: 'Find exactly what matters with search and typed filters.' },
        { id: 'editing', icon: Braces, text: 'Edit cells with parsing, validation, and React state.' },
        { id: 'virtualization', icon: Zap, text: 'Explore up to 100,000 rows in a virtualized viewport.' },
        { id: 'remote', icon: Layers3, text: 'Load data on demand with caching and cancellation.' },
      ].map(item => <Link to={`/examples/${item.id}`} className="example-link" key={item.id}><item.icon size={21} /><h3>{examples.find(example => example.id === item.id)!.title}</h3><p>{item.text}</p><span>View example</span></Link>)}</div>
    </section>
    <aside className="info-callout"><BookIcon /><div><strong>Small package, plenty to explore.</strong><p>This documentation runs against your local <code>pukal-grid</code> package, version {packageVersion}. See the feature coverage page for supported features and boundaries.</p></div></aside>
  </article>;
}
function BookIcon() { return <Code2 size={21} />; }
