import { Link, useParams } from 'react-router-dom';
import { BookOpen, CheckCircle2 } from 'lucide-react';
import { examples } from '../examples/registry';
import ExamplePreview from '../components/ExamplePreview';
import PropsTable from '../components/PropsTable';
import NotFound from './NotFound';

export default function ExamplePage() {
  const { id } = useParams();
  const example = examples.find(item => item.id === id);
  if (!example) return <NotFound />;
  const next = examples[(examples.indexOf(example) + 1) % examples.length];
  return <article key={example.id}>
    <div className="breadcrumb"><Link to="/">Documentation</Link><span>/</span><span>Examples</span><span>/</span><strong>{example.shortTitle}</strong></div>
    <header className="page-heading"><div className="eyebrow">{example.category} example</div>
      <h1>{example.title}</h1><p>{example.description}</p>
      <div className="tag-list">{example.tags.map(tag => <span key={tag}><CheckCircle2 size={13} />{tag}</span>)}</div>
    </header>
    <div className="section-heading" id="playground"><h2>Try it out</h2><span>Explore the grid, then take a look at the code.</span></div>
    <ExamplePreview example={example} />
    <section className="doc-section" id="how-it-works"><h2>Things to try</h2>
      <ul className="try-list">{example.instructions.map(instruction => <li key={instruction}><CheckCircle2 size={18} /><span>{instruction}</span></li>)}</ul>
    </section>
    <section className="doc-section" id="key-props"><div className="section-heading"><h2>Key props</h2><Link to="/api">Full API reference</Link></div><PropsTable rows={example.props} /></section>
    <div className="next-page"><div><BookOpen size={20} /><span>Keep exploring</span></div><Link to={`/examples/${next.id}`}>{next.title}</Link></div>
  </article>;
}
