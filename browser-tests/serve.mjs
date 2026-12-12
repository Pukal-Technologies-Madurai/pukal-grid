import {build} from 'esbuild';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';

const result = await build({entryPoints: [fileURLToPath(new URL('./fixture.jsx', import.meta.url))], bundle: true, format: 'esm',
  platform: 'browser', write: false, outfile: 'fixture.js', define: {'process.env.NODE_ENV': '"development"'}});
const js = result.outputFiles.find(file => file.path.endsWith('.js')).text;
const css = result.outputFiles.find(file => file.path.endsWith('.css')).text;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Grid release validation</title><link rel="stylesheet" href="/fixture.css"><style>
body{font:16px system-ui;margin:0;background:#f4f7fa;color:#17212f}main{max-width:1100px;margin:auto;padding:20px;box-sizing:border-box}h1{font-size:22px}nav[aria-label="Fixture controls"]{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px}button,select{font:inherit;padding:5px 8px}button{cursor:pointer}.sg-grid{font-size:14px}button:focus-visible{outline:2px solid #265ad9}
</style></head><body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>`;
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const body = path === '/fixture.js' ? js : path === '/fixture.css' ? css : html;
  response.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html');
  response.end(body);
});
server.listen(4175, '127.0.0.1', () => console.log('Grid fixture: http://127.0.0.1:4175'));
process.on('SIGTERM', () => server.close());
process.on('SIGINT', () => server.close());
