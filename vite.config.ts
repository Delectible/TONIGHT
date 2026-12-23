import fs from 'node:fs';
import {defineConfig} from 'vitest/config';
import {viteSingleFile} from 'vite-plugin-singlefile';
import {stamp} from './src/data/make';
// dist/index.html has everything inside and opens with a double click. dist/hosted/index.html is for the site
// (--mode hosted): it asks for the title list separately, so phones can keep it.
export default defineConfig(({mode}) => ({
  plugins: [viteSingleFile(), ...(mode === 'hosted' ? [{name: 'list-apart', enforce: 'pre' as const, resolveId: (id: string) => id === './catalog.json' ? new URL('./src/data/hosted.ts', import.meta.url).pathname : null}] : [])],
  define: mode === 'hosted' ? {__LIST__: JSON.stringify(stamp(fs.readFileSync('site/list.txt', 'utf8')))} : {},
  build: mode === 'hosted' ? {outDir: 'dist/hosted', target: 'es2022'} : {},
  oxc: {jsx: {runtime: 'automatic', importSource: 'preact'}},
  // Some tests go through the whole list hundreds of times.
  test: {testTimeout: 20_000, include: ['tests/unit/**/*.test.ts']},
}));
