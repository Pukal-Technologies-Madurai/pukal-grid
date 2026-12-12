import { Suspense, useState } from 'react';
import { Code2, Eye, RotateCcw } from 'lucide-react';
import type { Example } from '../examples/registry';
import { sharedSources } from '../examples/registry';
import CodeBlock from './CodeBlock';
import { packageVersion } from '../version';

export default function ExamplePreview({ example }: { example: Example }) {
  const [mode, setMode] = useState<'preview' | 'code'>('preview');
  const [fileIndex, setFileIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const Demo = example.component;
  const files = [{ name: example.file, code: example.source }, ...sharedSources];
  return <section className="example-card" aria-label={`${example.title} playground`}>
    <div className="example-bar">
      <div className="segmented" aria-label="Example view">
        <button aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}><Eye size={16} />Preview</button>
        <button aria-pressed={mode === 'code'} onClick={() => setMode('code')}><Code2 size={16} />View code</button>
      </div>
      <span className="example-language">React + TypeScript</span>
      <button className="icon-button" title="Reset example" aria-label="Reset example" onClick={() => setRevision(value => value + 1)}><RotateCcw size={16} /></button>
    </div>
    <div hidden={mode !== 'preview'}><Suspense fallback={<p role="status">Loading example…</p>}><Demo key={revision} /></Suspense></div>
    {mode === 'code' && <div className="source-panel">
      <div className="file-tabs" aria-label="Source files">{files.map((file, index) => (
        <button key={file.name} aria-pressed={fileIndex === index} onClick={() => setFileIndex(index)}>{file.name}</button>
      ))}</div>
      <CodeBlock key={files[fileIndex].name} code={files[fileIndex].code} title={files[fileIndex].name} />
      <p className="source-note">This is the running example’s source. Copy the example and its shared files into the same folder. Demo styles are in <code>src/styles.css</code>.</p>
    </div>}
    <div className="example-footnote"><span className="live-dot" />Interactive example<span className="push-right">@tablio/react · v{packageVersion}</span></div>
  </section>;
}
