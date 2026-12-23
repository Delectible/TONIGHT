import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e', timeout: 45_000, workers: 4, reporter: 'list',
  use: {trace: 'off'},
  // The hosted version with its little server, for Together on two phones. LIVE=https://… tests the real one instead.
  webServer: process.env.APP || process.env.LIVE ? undefined : [
    {command: 'node scripts/dev-tmdb.mjs', env: {NODE_USE_ENV_PROXY: '1'}, url: 'http://localhost:8798', reuseExistingServer: true},
    {command: 'npx wrangler dev --port 8799 --test-scheduled --var TMDB:http://localhost:8798/3 --var YOUTUBE:http://localhost:8798/yt', url: 'http://localhost:8799', reuseExistingServer: true, timeout: 60_000}],
  projects: [
    {name: 'phone', use: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}},
    {name: 'desktop', use: {viewport: {width: 1280, height: 900}}},
  ],
});
