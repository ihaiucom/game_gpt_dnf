import { build } from 'esbuild';
import { bakeActors } from './bake.mjs';
import { buildWeb } from './web-build.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const file = (name) => readFile(name, 'utf8');
const options = {
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
};
const css = await file('src/style.css');
const shell = await file('src/shell.html');
const license = '/*! ' + (await file('node_modules/three/LICENSE')) + ' */\n';
await mkdir('dist', { recursive: true });
if (!process.argv.includes('--web')) {
  const bundle = await build({
    ...options,
    define: { __RIGS__: JSON.stringify(bakeActors()) },
    loader: { '.png': 'dataurl', '.mp3': 'base64' },
  });
  const js = license + bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
  const html = shell
    .replace('<!--__LOADING__-->', '')
    .replace('__STYLE__', () => css)
    .replace('__SCRIPT__', () => js);
  await writeFile('dist/index.html', html);
  console.log('Built dist/index.html', (Buffer.byteLength(html) / 1048576).toFixed(1), 'MiB');
}
await buildWeb({ shell, css, license, options });
