import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [
    // GitHub Pages serves this folder as it is, where the TypeScript cannot run, so the raw page
    // forwards to the built copy in play/. Vite's own pages are already runnable and drop that line.
    { name: 'source-only', transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!-- source-only -->.*?<!-- \/source-only -->\n?/s, '') } },
    ...(process.env.SINGLE ? [viteSingleFile()] : []),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
});
