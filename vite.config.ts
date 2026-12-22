import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

const single = !!process.env.SINGLE;
const cut = (html: string, tag: string) => html.replace(new RegExp(`<!-- ${tag} -->.*?<!-- /${tag} -->\\n?`, 's'), '');

/**
 * GitHub Pages serves this folder as it is, where the TypeScript cannot run, so the raw page
 * forwards to the built copy in play/. Vite's own pages are already runnable and drop that line.
 * The single-file build has nothing beside it, so it also drops the icons, manifest and preview.
 */
const pages: Plugin = { name: 'pages', transformIndexHtml: { order: 'pre', handler: (html) => (single ? cut(cut(html, 'source-only'), 'hosted') : cut(html, 'source-only')) } };

/** Fills in tools/sw.js with the exact files of this build, so the game opens without a connection. */
const offline: Plugin = {
  name: 'offline', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    // Not the preview picture: only other sites ever ask for that.
    const files = [...Object.keys(bundle), ...readdirSync('public').filter((f) => f !== 'preview.jpg')].filter((f) => f !== 'index.html').sort(), hash = createHash('sha256').update(readFileSync('index.html'));
    for (const f of Object.values(bundle)) hash.update(f.type === 'chunk' ? f.code : f.source);
    for (const f of readdirSync('public')) hash.update(readFileSync(`public/${f}`));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('tools/sw.js', 'utf8').replace('__FILES__', JSON.stringify(['./', ...files])).replace('__VERSION__', hash.digest('hex').slice(0, 12)) });
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  publicDir: single ? false : 'public',
  define: { __HOSTED__: JSON.stringify(command === 'build' && !single) },
  plugins: [pages, ...(single ? [viteSingleFile()] : [offline])],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
}));
