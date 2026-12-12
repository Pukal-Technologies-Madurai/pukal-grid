import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const directory = fileURLToPath(new URL('../test/', import.meta.url));
const files = readdirSync(directory).filter(file => file.endsWith('.test.js') || file === 'react.integration.mjs').map(file => fileURLToPath(new URL(`../test/${file}`, import.meta.url)));
const result = spawnSync(process.execPath, ['--test', ...files], {stdio: 'inherit'});
process.exitCode = result.status ?? 1;
