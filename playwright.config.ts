import {defineConfig} from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e', timeout: 45_000, workers: 4, reporter: 'list',
  use: {trace: 'off'},
  projects: [
    {name: 'phone', use: {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}},
    {name: 'desktop', use: {viewport: {width: 1280, height: 900}}},
  ],
});
