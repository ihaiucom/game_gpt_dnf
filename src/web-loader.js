import { byteProgress, download } from './download.js';

const files = __FILES__;
const $ = (id) => document.getElementById(id);
const game = $('game');
let failed = false;
let percent = -1;
function display(value, message) {
  if (failed) return;
  if ($('loadStatus').textContent !== message) $('loadStatus').textContent = message;
  value = Math.floor(value);
  if (value <= percent) return;
  percent = value;
  $('percent').textContent = value + '%';
  $('loadTrack').setAttribute('aria-valuenow', value);
  $('loadFill').style.width = value + '%';
}
function fail(message, error) {
  if (failed) return;
  if (error) console.error(error);
  display(percent, '启动未完成');
  failed = true;
  $('loadError').hidden = false;
  $('loadError').textContent = message;
  $('retry').hidden = false;
  $('retry').onclick = () => location.reload();
}

async function bounded(work, ms) {
  let timer;
  try {
    return await Promise.race([
      work,
      new Promise((_, reject) => (timer = setTimeout(() => reject(Error('Startup timeout')), ms))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function loadArt(update, retry) {
  const art = {};
  const queue = Object.entries(files.art);
  const progress = byteProgress(files.art, update);
  async function worker() {
    while (queue.length && !failed) {
      const [name, file] = queue.shift();
      const data = await download(file.url, (bytes) => progress(name, bytes), retry);
      const url = URL.createObjectURL(data);
      const image = new Image();
      image.src = url;
      await bounded(image.decode(), 15000);
      progress(name, file.size);
      if (name === 'keyart' || name === 'icons') {
        art[name] = url;
        if (name === 'keyart') game.style.setProperty('--cover', 'url("' + url + '")');
      } else {
        art[name] = image;
        URL.revokeObjectURL(url);
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return art;
}

function audioSources() {
  const sources = {};
  const warm = {};
  for (const [name, url] of Object.entries(files.audio)) {
    sources[name] = async () => {
      const pending = warm[name];
      delete warm[name];
      const blob = (await pending) || (await download(url));
      return blob.arrayBuffer();
    };
  }
  // Effect reels warm up after the title is interactive. Music stays on demand.
  function preloadEffects() {
    for (const name of ['foley', 'movement']) warm[name] = download(files.audio[name]).catch(() => null);
  }
  return { sources, preloadEffects };
}

async function start() {
  if (location.protocol === 'file:') {
    fail('请通过网站访问，或双击单文件离线版。');
    return;
  }
  let images = 0,
    engine = 0,
    models = 0;
  // The download, module evaluation, model creation and device setup are distinct work.
  const update = () =>
    display(
      65 * images + 20 * engine + 10 * models,
      images < 1 ? '正在加载场景' : !engine ? '正在载入引擎' : models < 1 ? '正在准备角色' : '正在准备画面',
    );
  update();
  let message = '资源加载失败，请检查网络后重试。';
  try {
    const [api, art] = await Promise.all([
      bounded(import(files.engine), 90000).then(async (api) => {
        engine = 1;
        update();
        await api.prepareModels((value) => {
          models = value;
          update();
        });
        return api;
      }),
      loadArt(
        (value) => {
          images = value;
          update();
        },
        () => display(percent, '正在重试下载'),
      ),
    ]);
    message = '图形初始化失败，请换用支持 WebGPU 或 WebGL 2 的浏览器。';
    display(95, '正在初始化画面');
    const { sources, preloadEffects } = audioSources();
    await bounded(api.boot(art, sources), 45000);
    display(100, '准备就绪');
    // Finish the bar without delaying the menu on a cached visit.
    $('loadFill').style.transition = 'none';
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    $('loading').remove();
    preloadEffects();
  } catch (error) {
    fail(message, error);
  }
}
start();
