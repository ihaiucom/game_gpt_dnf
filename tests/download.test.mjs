import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byteProgress, download } from '../src/download.js';

test('下载进度按文件字节数计算，重试和重复片段不会回退或超过 100%', () => {
  const steps = [];
  const progress = byteProgress({ a: { size: 20 }, b: { size: 80 } }, (v) => steps.push(v));
  progress('b', 40);
  progress('a', 20);
  progress('b', 12);
  progress('b', 40);
  progress('b', 67);
  progress('b', 82);
  assert.deepEqual(steps, [0.4, 0.6, 0.87, 1]);
});

test('没有 Content-Length 的分块响应也逐块推进并保留每个字节', async (t) => {
  const progress = [];
  t.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array([1, 2]));
            controller.enqueue(new Uint8Array([3, 4, 5]));
            controller.close();
          },
        }),
        { headers: { 'Content-Type': 'image/webp' } },
      ),
  );
  const blob = await download('/game/assets/scene.webp', (bytes) => progress.push(bytes));
  assert.deepEqual(progress, [2, 5]);
  assert.equal(blob.type, 'image/webp');
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [1, 2, 3, 4, 5]);
});

test('中断的下载在超时后重新请求，成功后交给游戏', async (t) => {
  const attempts = [];
  let retries = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    attempts.push(options.cache);
    if (attempts.length === 1)
      return new Promise((_, reject) => {
        options.signal.addEventListener('abort', () => reject(options.signal.reason));
      });
    return new Response('ok');
  });
  const blob = await download('/audio.mp3', undefined, () => retries++, 20);
  assert.equal(await blob.text(), 'ok');
  assert.deepEqual(attempts, ['default', 'reload']);
  assert.equal(retries, 1);
});

test('拒绝误返回的 HTML 和错误响应，最多重试一次', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return calls === 1
      ? new Response('<html></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      : new Response('unknown file', { status: 404 });
  });
  await assert.rejects(download('./assets/scene.webp'), /404/);
  assert.equal(calls, 2);
});
