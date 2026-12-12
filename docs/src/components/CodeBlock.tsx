import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Highlight, themes } from 'prism-react-renderer';

export default function CodeBlock({ code, language = 'tsx', title = 'TypeScript', compact = false }: {
  code: string; language?: string; title?: string; compact?: boolean;
}) {
  const [copyState, setCopyState] = useState('Copy code');
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyState('Copied!');
    } catch {
      setCopyState('Select and copy the code below');
    }
  }
  return <div className={`code-block ${compact ? 'compact' : ''}`}>
    <div className="code-heading"><span>{title}</span>
      <button onClick={copy} aria-label="Copy code">{copyState === 'Copied!' ? <Check size={15} /> : <Copy size={15} />}<span aria-live="polite">{copyState}</span></button>
    </div>
    <Highlight theme={themes.vsDark} code={code.trim()} language={language}>
      {({ className, tokens, getLineProps, getTokenProps }) => (
        <pre className={className} tabIndex={0} aria-label={`${title} source code`}><code>
          {tokens.map((line, index) => <div key={index} {...getLineProps({ line })}>
            {!compact && <span className="line-number" aria-hidden="true">{index + 1}</span>}
            {line.map((token, key) => <span key={key} {...getTokenProps({ token })} />)}
          </div>)}
        </code></pre>
      )}
    </Highlight>
  </div>;
}
