import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const web = process.argv.includes('--web');
const port = Number(process.env.PORT || (web ? 4175 : 4173));
const root = new URL(web ? './dist/web/' : './dist/', import.meta.url);
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
};
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const index = path === '/' || path === '/index.html';
  const asset = web && /^\/assets\/[a-z]+-[a-f0-9]{12}\.(js|webp|mp3)$/.exec(path);
  if (!index && !asset) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(index ? 'index.html' : path.slice(1), root));
    res.writeHead(200, {
      'Content-Type': types[index ? 'html' : asset[1]],
      'Cache-Control': index ? 'no-cache' : 'public, max-age=31536000, immutable',
      'Content-Length': data.length,
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'));
