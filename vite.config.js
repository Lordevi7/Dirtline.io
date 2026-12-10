import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const notices = {
  name: 'dirtline-third-party-notices',
  apply: 'build',
  transformIndexHtml() {
    const packages = ['three/LICENSE', 'trystero/LICENSE', '@fontsource/barlow/LICENSE', '@fontsource/barlow-condensed/LICENSE'];
    const text = [...packages.map((file) => readFileSync(new URL(`node_modules/${file}`, import.meta.url), 'utf8').trim()),
      readFileSync(new URL('src/assets/audio/ATTRIBUTION.txt', import.meta.url), 'utf8').trim()].join('\n\n');
    return [{ tag: 'script', attrs: { type: 'text/plain', id: 'third-party-notices' }, children: `\n${text}\n`, injectTo: 'head' }];
  },
};

export default defineConfig({
  root: 'src',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true, target: 'esnext' },
  plugins: [notices, viteSingleFile()],
});
