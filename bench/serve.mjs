// Run from the repository root with node bench/serve.mjs [port].
import { build } from 'esbuild';
import { bakeActors } from '../bake.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';

const port = Number(process.argv[2] || 4174);
// Optional local revision using the same art, audio, dependencies and workload.
const rev = process.argv[3];
if (rev && !/^[0-9a-f]{7,40}$/.test(rev)) throw Error('Pass a Git commit hash');
const source = (path) =>
  rev && path.startsWith('src/')
    ? execFileSync('git', ['show', rev + ':' + path], { encoding: 'utf8' })
    : readFile(path, 'utf8');
const [main, benchmark, shell, css] = await Promise.all(
  ['src/main.js', 'bench/replay.js', 'src/shell.html', 'src/style.css'].map(source),
);
// Keep the game bundle untouched. Only replace the first scheduled callback at boot.
const first = main.lastIndexOf('requestAnimationFrame(loop)');
if (first < 0) throw Error('Missing game loop');
const bundle = await build({
  define: main.includes('__RIGS__') ? { __RIGS__: JSON.stringify(bakeActors()) } : {},
  stdin: {
    contents:
      main.slice(0, first) +
      main.slice(first).replace('requestAnimationFrame(loop)', 'requestAnimationFrame(runBenchmark)') +
      '\n' +
      benchmark,
    resolveDir: 'src',
  },
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  write: false,
  loader: { '.png': 'dataurl', '.mp3': 'base64' },
  plugins: rev
    ? [
        {
          name: 'revision',
          setup(builder) {
            builder.onLoad({ filter: /\.js$/ }, async ({ path }) => {
              const file = relative('.', path).replaceAll('\\', '/');
              if (file.startsWith('src/')) return { contents: await source(file), loader: 'js' };
            });
          },
        },
      ]
    : [],
});
const html = shell
  .replace('__STYLE__', () => css)
  .replace('__SCRIPT__', () => bundle.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script'));
createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html);
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'));
