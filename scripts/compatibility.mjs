import {spawnSync} from 'node:child_process';
import {mkdir, mkdtemp, writeFile, readdir, readFile, cp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const base = path.join(root, '.release-smoke');
await mkdir(base, {recursive: true});
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(command, args, cwd, capture = false) {
  if (command === npm) {
    if (!process.env.npm_execpath) throw new Error('Run this script through npm run test:compatibility');
    command = process.execPath; args = [process.env.npm_execpath, ...args];
  }
  const result = spawnSync(command, args, {cwd,
    encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit'});
  if (result.status !== 0) throw new Error(`${command} failed: ${result.stdout ?? ''}\n${result.stderr ?? result.error ?? result.status}`);
  return result.stdout;
}
const packed = JSON.parse(run(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', '.release-smoke'], root, true))[0];
const tarball = path.join(base, packed.filename);
const runDirectory = await mkdtemp(path.join(base, 'run-'));
const results = [];
for (const version of ['18.3.1', '19.3.1']) {
  const cwd = path.join(runDirectory, `react-${version}`);
  await mkdir(cwd, {recursive: true});
  await writeFile(path.join(cwd, 'package.json'), JSON.stringify({name: 'react-tablio-release-smoke', private: true, type: 'module'}));
  run(npm, ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock', `react@${version}`, `react-dom@${version}`, 'jsdom@26.1.0', 'fast-check@4', tarball], cwd);
  // Node's test discovery excludes node_modules. Copy the exact unpacked artifact
  // (not the working tree) into a fixture where the installed React is resolved.
  await cp(path.join(cwd, 'node_modules/@tablio/react'), path.join(cwd, 'artifact'), {recursive: true});
  const tests = (await readdir(path.join(cwd, 'artifact/test'))).filter(file => file.endsWith('.test.js') || file === 'react.integration.mjs').map(file => path.join(cwd, 'artifact/test', file));
  const output = run(process.execPath, ['--test', ...tests], cwd, true);
  const testCount = output.match(/(?:#|ℹ) tests (\d+)/)?.[1] ?? 'unknown';
  await writeFile(path.join(cwd, 'test-output.txt'), output);
  const smoke = `import React from 'react'; import {renderToString} from 'react-dom/server'; import {DataGrid} from '@tablio/react'; import {Sparkline} from '@tablio/react/charts'; import '@tablio/react/core'; import '@tablio/react/models'; import '@tablio/react/datasource'; import '@tablio/react/worker'; import '@tablio/react/formulas';
    const html = renderToString(React.createElement(DataGrid, {rows:[{id:1,name:'SSR'}],columns:[{id:'name'}],getRowId:r=>r.id}));
    if (!html.includes('SSR')) throw new Error('SSR failed');
    if (!renderToString(React.createElement(Sparkline,{values:[1,2,3]})).includes('svg')) throw new Error('Chart export failed');
    console.log('SSR and package subpath imports passed');`;
  await writeFile(path.join(cwd, 'ssr.mjs'), smoke);
  run(process.execPath, ['ssr.mjs'], cwd);
  results.push({react: version, tests: Number(testCount), ssr: 'passed', package: packed.filename});
  console.log(`React ${version}: ${testCount} tests passed from the packed package`);
}
const report = {checkedAt: new Date().toISOString(), node: process.version, results, runDirectory, integrity: packed.integrity,
  packageVersion: JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8')).version};
await writeFile(path.join(base, 'compatibility.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
