import {defineConfig} from 'vitest/config';
import {viteSingleFile} from 'vite-plugin-singlefile';
// One self-contained dist/index.html: opens with a double click, and can be hosted as is.
export default defineConfig({
  plugins: [viteSingleFile()],
  oxc: {jsx: {runtime: 'automatic', importSource: 'preact'}},
  test: {include: ['tests/unit/**/*.test.ts']},
});
