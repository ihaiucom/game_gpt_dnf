import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';
import sharp from 'sharp';

const mib = (bytes) => (bytes / 1048576).toFixed(2) + ' MiB';
const text = (name) => readFile('src/' + name, 'utf8');

export async function buildWeb({ shell, css, license, options }) {
  const web = 'dist/web/';
  const output = {};
  const files = { art: {}, audio: {} };
  function asset(name, extension, bytes) {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const path = 'assets/' + name + '-' + hash + '.' + extension;
    output[path] = bytes;
    return './' + path;
  }
  const game = await build({
    ...options,
    format: 'esm',
    define: { __WEB__: 'true' },
    loader: { '.png': 'empty', '.mp3': 'empty' },
  });
  const code = Buffer.from(license + game.outputFiles[0].text);
  files.engine = asset('game', 'js', code);
  for (const name of ['keyart', 'icons', 'court', 'crypt', 'forge']) {
    const data = await sharp('art/' + name + '.png')
      .webp({ quality: 92, effort: 5 })
      .toBuffer();
    files.art[name] = { url: asset(name, 'webp', data), size: data.length };
  }
  for (const name of ['foley', 'movement', 'wind', 'tides', 'umbra']) {
    files.audio[name] = asset(name, 'mp3', await readFile('audio/' + name + '.mp3'));
  }
  const preview = await sharp('art/keyart.png').resize(384).webp({ quality: 63 }).toBuffer();
  const style = await transform(css + '\n' + (await text('loading.css')), { loader: 'css', minify: true });
  const loader = await build({
    entryPoints: ['src/web-loader.js'],
    bundle: true,
    minify: true,
    target: 'es2020',
    write: false,
    define: { __FILES__: JSON.stringify(files) },
  });
  const loading = await text('loading.html');
  const html = shell
    .replace('<!--__LOADING__-->', () => loading)
    .replace('__STYLE__', () =>
      style.code.replace('__PREVIEW__', 'data:image/webp;base64,' + preview.toString('base64')),
    )
    .replace('__SCRIPT__', () => loader.outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script'));
  output['index.html'] = Buffer.from(html);
  await mkdir(web + 'assets', { recursive: true });
  await Promise.all(Object.entries(output).map(([path, bytes]) => writeFile(web + path, bytes)));
  // Clean only files owned by this build. Keep unrelated files in the output directory.
  for (const name of await readdir(web + 'assets')) {
    if (
      /^(?:game|court|crypt|forge|keyart|icons|foley|movement|wind|tides|umbra)-[a-f0-9]{12}\.(?:js|webp|mp3)$/.test(
        name,
      ) &&
      !output['assets/' + name]
    )
      await unlink(web + 'assets/' + name);
  }
  const archive = zipSync(output, { level: 6 });
  await writeFile('dist/web.zip', archive);
  const first =
    output['index.html'].length + code.length + Object.values(files.art).reduce((n, item) => n + item.size, 0);
  console.log(
    'Built dist/web/index.html',
    (output['index.html'].length / 1024).toFixed(1),
    'KiB · startup',
    mib(first),
    '· dist/web.zip',
    mib(archive.length),
  );
}
