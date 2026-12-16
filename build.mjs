import { build } from 'esbuild';
import { bakeActors } from './bake.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const file = (name) => readFile(name, 'utf8');
const bundle = await build({
  entryPoints: ['src/main.js'],
  define: { __RIGS__: JSON.stringify(bakeActors()) },
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  loader: { '.png': 'dataurl', '.mp3': 'base64' },
});
const css = await file('src/style.css');
const js =
  '/*! ' +
  (await file('node_modules/three/LICENSE')) +
  ' */\n' +
  bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const html = (await file('src/shell.html')).replace('__STYLE__', () => css).replace('__SCRIPT__', () => js);
await mkdir('dist', { recursive: true });
await writeFile('dist/index.html', html);
console.log('Built dist/index.html', (Buffer.byteLength(html) / 1048576).toFixed(1), 'MiB');
