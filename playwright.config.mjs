import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir: './browser-tests', testMatch: '*.spec.mjs', workers: 1, reporter: 'list',
  use: {baseURL: 'http://127.0.0.1:4175',
    viewport: {width: 1280, height: 900}, screenshot: 'only-on-failure', trace: 'retain-on-failure'},
  projects: process.env.GRID_BROWSER_MATRIX ? [
    {name: 'chromium', use: {browserName: 'chromium'}},
    {name: 'firefox', use: {browserName: 'firefox'}},
    {name: 'webkit', use: {browserName: 'webkit'}},
  ] : [{name: 'desktop', use: {browserName: 'chromium', channel: process.env.PLAYWRIGHT_BROWSER === 'chromium' || process.env.CI ? undefined : 'msedge'}}],
  webServer: {command: 'node browser-tests/serve.mjs', url: 'http://127.0.0.1:4175', reuseExistingServer: false},
});
