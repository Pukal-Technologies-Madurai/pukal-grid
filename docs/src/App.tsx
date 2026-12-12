import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { BookOpen, Code2, ExternalLink, Github, Grid2X2, Layers3, Menu, Search, X, ChevronRight, Terminal } from 'lucide-react';
import Overview from './pages/Overview';
import GettingStarted from './pages/GettingStarted';
import ApiReference from './pages/ApiReference';
import ExamplePage from './pages/ExamplePage';
import NotFound from './pages/NotFound';
import FeatureCoverage from './pages/FeatureCoverage';
import { examples } from './examples/registry';
import { packageVersion, releaseLabel } from './version';

const repo = 'https://github.com/Pukal-Technologies-Madurai/react-tablio';
const pages = [
  { to: '/', title: 'Overview', group: 'Getting started', icon: BookOpen },
  { to: '/getting-started', title: 'Installation & usage', group: 'Getting started', icon: Terminal },
  ...examples.map(example => ({ to: `/examples/${example.id}`, title: example.shortTitle, group: 'Examples', icon: Grid2X2 })),
  { to: '/api', title: 'API reference', group: 'Reference', icon: Code2 },
  { to: '/features', title: 'Feature coverage', group: 'Reference', icon: Layers3 },
];

export default function App() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchDialog = useRef<HTMLDialogElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const initialRoute = useRef(true);
  const currentPage = pages.find(page => page.to === location.pathname);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
    document.title = `${currentPage?.title ?? 'Page not found'} · React Tablio`;
    window.scrollTo({ top: 0 });
    if (!initialRoute.current) main.current?.focus({ preventScroll: true });
    initialRoute.current = false;
  }, [location.pathname, currentPage?.title]);
  useEffect(() => {
    if (searchOpen) { searchDialog.current?.showModal(); searchInput.current?.focus(); }
    else searchDialog.current?.close();
  }, [searchOpen]);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setSearchOpen(open => !open);
      }
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
  const filteredPages = pages.filter(page => `${page.title} ${page.group}`.toLowerCase().includes(query.toLowerCase()));

  return <>
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); main.current?.focus(); }}>Skip to content</a>
    <header className="topbar">
      <button className="icon-button mobile-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="sidebar" onClick={() => setMenuOpen(open => !open)}>{menuOpen ? <X /> : <Menu />}</button>
      <Link to="/" className="brand" aria-label="React Tablio home"><span className="brand-icon"><Grid2X2 size={23} strokeWidth={2.5} /></span><span>react<span className="brand-light">tablio</span></span><span className="version-pill">{releaseLabel}</span></Link>
      <div className="topbar-divider" /><span className="topbar-title">Documentation</span>
      <div className="topbar-actions"><button ref={searchTrigger} className="search-trigger" onClick={() => { setQuery(''); setSearchOpen(true); }}><Search size={17} /><span>Search documentation…</span><kbd>Ctrl K</kbd></button>
        <a href={repo} className="github-link" target="_blank" rel="noreferrer"><Github size={19} /><span>GitHub</span><ExternalLink size={13} /></a>
      </div>
    </header>
    {menuOpen && <button className="sidebar-backdrop" aria-label="Close navigation overlay" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} id="sidebar">
      <div className="sidebar-project"><span className="project-icon"><Layers3 size={20} /></span><div><strong>React data grid</strong><small>v{packageVersion}</small></div><span className="project-label">REACT</span></div>
      <nav aria-label="Documentation navigation">{['Getting started', 'Examples', 'Reference'].map(group => <div className="nav-group" key={group}><h2>{group}{group === 'Examples' && <span>{examples.length}</span>}</h2>{pages.filter(page => page.group === group).map(page => <NavLink key={page.to} to={page.to} end={page.to === '/'} onClick={() => setMenuOpen(false)}><page.icon size={16} /><span>{page.title}</span></NavLink>)}</div>)}</nav>
      <a className="sidebar-bottom" href={repo} target="_blank" rel="noreferrer"><Github size={18} /><span>Built in the open<small>Explore the source on GitHub</small></span><ExternalLink size={14} /></a>
    </aside>
    <div className="workspace"><main ref={main} id="main" tabIndex={-1}><Routes><Route path="/" element={<Overview />} /><Route path="/getting-started" element={<GettingStarted />} /><Route path="/api" element={<ApiReference />} /><Route path="/features" element={<FeatureCoverage />} /><Route path="/examples/:id" element={<ExamplePage />} /><Route path="*" element={<NotFound />} /></Routes>
      <footer className="footer"><span><Grid2X2 size={15} />React Tablio<span className="footer-separator">/</span>Built for the details.</span><span>React data grid · MIT</span></footer>
    </main></div>
    <dialog className="search-dialog" ref={searchDialog} onCancel={() => setSearchOpen(false)} onClose={() => { setSearchOpen(false); searchTrigger.current?.focus(); }} onClick={event => { if (event.target === event.currentTarget) setSearchOpen(false); }} aria-label="Search documentation">
      <div className="search-dialog-input"><Search size={22} /><input ref={searchInput} aria-label="Search pages" placeholder="Find an example or guide…" value={query} onChange={event => setQuery(event.target.value)} /><button className="icon-button" aria-label="Close search" onClick={() => setSearchOpen(false)}><X size={20} /></button></div>
      <div className="search-results">{filteredPages.length ? filteredPages.map(page => <Link key={page.to} to={page.to} onClick={() => setSearchOpen(false)}><page.icon size={18} /><span>{page.title}<small>{page.group}</small></span><ChevronRight size={16} /></Link>) : <p>No pages found. Try “editing” or “filtering”.</p>}</div>
      <div className="search-hint"><kbd>Tab</kbd> to navigate <kbd>Enter</kbd> to open <kbd>Esc</kbd> to close</div>
    </dialog>
  </>;
}
