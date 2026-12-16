import { Gallery } from './gallery.js';
import { World } from './scene.js';
import { loadActors, prepareActor } from './actors.js';
import { bytesFromBase64 } from './binary.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { Battle, skills, traits, stages, modes, clamp } from './combat.js';
import wind from '../audio/wind.mp3';
import tides from '../audio/tides.mp3';
import umbra from '../audio/umbra.mp3';
import reel from '../audio/foley.mp3';
import movement from '../audio/movement.mp3';
import cover from '../art/keyart.png';
import icons from '../art/icons.png';
import court from '../art/court.png';
import crypt from '../art/crypt.png';
import forge from '../art/forge.png';

const $ = (id) => document.getElementById(id),
  game = $('game'),
  ui = $('modal');
const saveKey = 'ashen-oath.v1';
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(saveKey) || '{}') || {};
} catch {}
const prefs = Object.assign(
  { touch: matchMedia('(pointer:coarse)').matches, mode: 1, quality: 1, sound: 70, music: 35, shake: 72 },
  saved.prefs,
);
function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify({ ...saved, prefs }));
  } catch {}
}
const world = new World($('world')),
  fx = new Effects($('fx'), world);
let audio;
let battle = null,
  ready = false,
  panel = '',
  noticeTime = 0,
  hintTime = 0,
  infoTime = 0,
  t = 0,
  accumulator = 0,
  last = 0,
  runUntil = 0;
const keys = new Set(),
  pointers = new Map(),
  buttons = new Map(),
  taps = {};
const keymap = {
  KeyJ: 'attack',
  KeyX: 'attack',
  KeyK: 'jump',
  KeyC: 'jump',
  Space: 'dash',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyL: 'rise',
  KeyZ: 'rise',
  KeyU: 'pierce',
  KeyI: 'spin',
  KeyO: 'quake',
  KeyF: 'ult',
  KeyH: 'heal',
};
let stick = null,
  stickX = 0,
  stickZ = 0,
  vertical = false,
  W = 0,
  H = 0;
// Keep large embedded PNGs out of CSS custom properties, which have a size limit.
function artURL(data) {
  if (!data.startsWith('data:')) return 'url("' + data + '")';
  const bytes = bytesFromBase64(data.slice(data.indexOf(',') + 1));
  return 'url("' + URL.createObjectURL(new Blob([bytes], { type: 'image/png' })) + '")';
}
for (let i = 0; i < 43; i++) {
  const a = document.createElement('i');
  a.style.cssText =
    'left:' +
    Math.random() * 100 +
    '%;bottom:' +
    Math.random() * 56 +
    '%;animation-duration:' +
    (4 + Math.random() * 6) +
    's;animation-delay:-' +
    Math.random() * 12 +
    's';
  $('ash').append(a);
}
function resize() {
  const w = innerWidth,
    h = innerHeight;
  vertical = h > w;
  const wide = Math.max(w, h),
    narrow = Math.min(w, h);
  W = Math.round(Math.min(wide, narrow * 2.4));
  H = Math.round(Math.min(narrow, W / 1.36));
  game.classList.toggle('vertical', vertical);
  game.style.width = W + 'px';
  game.style.height = H + 'px';
  if (ready) {
    const px = Math.min(devicePixelRatio, 1.6, 2304 / W);
    world.resize(W, H, px * prefs.quality);
    fx.resize(W, H, px);
    if (battle) draw(0);
  }
}
window.addEventListener('resize', resize);
resize();
function local(e) {
  const b = game.getBoundingClientRect();
  return vertical ? [e.clientY - b.top, b.right - e.clientX] : [e.clientX - b.left, e.clientY - b.top];
}
const iconStyle = (i) => '--x:' + (i % 3) * 50 + '%;--y:' + Math.floor(i / 3) * 50 + '%;';
const touchPos = [
  [6, 6],
  [24.7, 4],
  [4.4, 24.8],
  [24, 17.5],
  [17, 30],
  [30, 30],
  [37.1, 16.9],
  [42.9, 30],
  [38, 3.7],
];
for (const [i, [key, title, bind, , desc]] of skills.entries()) {
  const b = document.createElement('button');
  b.className = 'skill';
  b.dataset.key = key;
  b.title = title + ' · ' + bind + ' | ' + desc;
  b.setAttribute('aria-label', title);
  b.style.cssText = iconStyle(i) + '--r:' + touchPos[i][0] + 'cqh;--b:' + touchPos[i][1] + 'cqh';
  b.innerHTML = '<span class="cd"></span><kbd>' + bind + '</kbd><span class="num"></span>';
  b.onpointerdown = (e) => {
    if (!playing()) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, key);
    b.classList.add('active');
    battle.press(key);
  };
  b.onlostpointercapture = (e) => release(e.pointerId);
  buttons.set(key, b);
  $('skills').append(b);
}
function stickMove(e) {
  if (e.pointerId !== stick) return;
  const [x, y] = local(e),
    cx = 0.06 * W + 0.125 * H,
    cy = 0.795 * H;
  const dx = x - cx,
    dz = y - cy;
  const r = Math.max(H * 0.095, Math.hypot(dx, dz));
  stickX = dx / r;
  stickZ = dz / r;
  if (Math.hypot(stickX, stickZ) < 0.12) stickX = stickZ = 0;
  $('stick').style.transform = 'translate(' + stickX * 75 + '%,' + stickZ * 75 + '%)';
}
$('joystick').onpointerdown = (e) => {
  if (stick !== null || !playing()) return;
  stick = e.pointerId;
  $('joystick').setPointerCapture(stick);
  stickMove(e);
};
$('joystick').onlostpointercapture = (e) => release(e.pointerId);
window.addEventListener('pointermove', stickMove);
function release(id) {
  if (stick === id) {
    stick = null;
    stickX = stickZ = 0;
    $('stick').style.transform = '';
  }
  const k = pointers.get(id);
  pointers.delete(id);
  if (k) buttons.get(k)?.classList.remove('active');
}
for (const evt of ['pointerup', 'pointercancel']) window.addEventListener(evt, (e) => release(e.pointerId));
$('fx').onpointerdown = (e) => {
  if (!playing() || prefs.touch || e.pointerType !== 'mouse') return;
  const k = e.button === 2 ? 'dash' : 'attack';
  pointers.set(e.pointerId, k);
  battle.press(k);
};
game.oncontextmenu = (e) => e.preventDefault();
function clearInput() {
  keys.clear();
  for (const k of pointers.keys()) release(k);
  if (stick !== null) release(stick);
  runUntil = 0;
  if (battle) battle.buffer = null;
  for (const b of buttons.values()) b.classList.remove('active');
}
function playing() {
  return battle?.state === 'fight' && !panel;
}
function controls() {
  game.classList.toggle('touch', prefs.touch);
  $('controls').textContent = prefs.touch ? '手游操作 ⇄' : '端游操作 ⇄';
  world.shake = prefs.shake / 100;
  $('mode').textContent = modes[prefs.mode];
  const best = saved['best' + prefs.mode];
  $('record').textContent = best ? '最高战绩　' + best.rank + '　·　' + best.score.toLocaleString() : '';
}
function switchControls() {
  clearInput();
  prefs.touch = !prefs.touch;
  controls();
  save();
}
function click() {
  if (!audio) return;
  audio.init();
  audio.event('ui');
}
function mode(d) {
  click();
  prefs.mode = (prefs.mode + 3 + d) % 3;
  controls();
  save();
}
$('controls').onclick = () => {
  click();
  switchControls();
};
$('lower').onclick = () => mode(-1);
$('higher').onclick = () => mode(1);
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('gpu').textContent = '当前浏览器不支持全屏';
  }
}
$('full').onclick = fullscreen;
function dialog(name, title, kicker, body, actions) {
  audio.pause();
  clearInput();
  panel = name;
  ui.hidden = false;
  $('kicker').textContent = kicker;
  $('title').textContent = title;
  $('interior').innerHTML = body;
  $('actions').replaceChildren();
  for (const [label, fn, main] of actions) {
    const b = document.createElement('button');
    b.textContent = label;
    if (main) b.className = 'gold';
    b.onclick = () => {
      click();
      fn();
    };
    $('actions').append(b);
  }
}
function close() {
  panel = '';
  ui.hidden = true;
  last = performance.now();
  clearInput();
}
let gallery;
$('models').onclick = () => {
  if (!ready) return;
  click();
  gallery ??= new Gallery(world, $('gallery'), local, home);
  game.classList.add('play', 'exhibit');
  panel = 'gallery';
  gallery.open();
};
function home() {
  gallery?.close();
  game.classList.remove('exhibit');
  audio.pause(true);
  battle = null;
  world.clear();
  fx.reset();
  close();
  game.classList.remove('play');
  controls();
}
function back() {
  if (battle) pause();
  else close();
}
function pause() {
  if (!battle || battle.state !== 'fight') return;
  const body = battle.training
    ? '修炼场　·　自动回血　·　无限剑意　·　冷却缩短<div class="practice">' +
      ['连招木桩', '精英混战', '首领对练']
        .map(
          (label, i) =>
            '<button data-arena="' + i + '" aria-pressed="' + (battle.stage === i) + '">' + label + '</button>',
        )
        .join('') +
      '</div>'
    : '第 ' +
      (battle.stage + 1) +
      ' 幕　' +
      stages[battle.stage] +
      '　／　' +
      modes[prefs.mode] +
      '<br>已获祝福　' +
      (battle.traits.map((i) => traits[i][0]).join(' · ') || '无');
  dialog('pause', '暂停', 'PAUSED', body, [
    ['继续', close, true],
    ['操作指南', manual],
    ['设置', settings],
    ['重开', () => start(battle.training, battle.training ? battle.stage : 0)],
    ['主界面', home],
  ]);
  for (const b of ui.querySelectorAll('[data-arena]')) b.onclick = () => start(true, +b.dataset.arena);
}
function manual() {
  const bind = ['J / X / 左键', 'K / C', '空格 / Shift / 右键', 'L / Z', 'U', 'I', 'O', 'F', 'H'];
  const body = skills
    .map(
      ([k, name, , , desc], i) =>
        '<div class="guide"><i style="' +
        iconStyle(i) +
        '"></i><b>' +
        name +
        '</b><kbd>' +
        bind[i] +
        '</kbd><span>' +
        desc +
        '</span></div>',
    )
    .join('');
  dialog(
    'manual',
    '操作指南',
    'MOVE LIST',
    body +
      '<div class="keyhelp">方向键或 WASD 移动，双击方向奔跑，Esc 暂停。手游使用左摇杆，右侧点按或长按普攻。<br>推荐连段　挑月 → 连斩 → 星涡 → 焚地　·　瞬步躲过红圈可刷新瞬步并获得剑意。</div>',
    [
      ['返回', back, true],
      [
        '切换至' + (prefs.touch ? '端游' : '手游'),
        () => {
          switchControls();
          manual();
        },
      ],
    ],
  );
}
function settings() {
  const body =
    [
      ['sound', '音效'],
      ['music', '音乐'],
      ['shake', '震屏'],
    ]
      .map(
        ([k, n]) =>
          '<label class="setting">' +
          n +
          '<input type="range" id="' +
          k +
          '" value="' +
          prefs[k] +
          '" min="0" max="100"><span id="' +
          k +
          'Val">' +
          prefs[k] +
          '%</span></label>',
      )
      .join('') +
    '<div class="setting">操作方式<button id="toggle">' +
    (prefs.touch ? '手游 · 触屏' : '端游 · 键鼠') +
    ' ⇄</button></div>' +
    '<label class="setting">渲染精度<select id="quality"><option value="0.65">流畅 65%</option><option value="0.85">均衡 85%</option><option value="1">精细 100%</option></select></label><div class="keyhelp">' +
    (world.backend || '初始化中') +
    '　·　本地存档</div>';
  dialog('settings', '游戏设置', 'OPTIONS', body, [
    ['返回', back, true],
    ['切换全屏', fullscreen],
  ]);
  for (const k of ['sound', 'music', 'shake'])
    $(k).oninput = (e) => {
      prefs[k] = +e.target.value;
      $(k + 'Val').textContent = prefs[k] + '%';
      audio.set(prefs);
      world.shake = prefs.shake / 100;
      save();
    };
  $('quality').value = prefs.quality;
  $('quality').onchange = (e) => {
    prefs.quality = +e.target.value;
    resize();
    save();
  };
  $('toggle').onclick = () => {
    switchControls();
    settings();
  };
}
$('options').onclick = () => {
  click();
  settings();
};
$('pause').onclick = pause;
$('manual').onclick = () => {
  click();
  manual();
};
function duration() {
  const s = Math.floor(battle.elapsed);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function stats() {
  return (
    '<div class="stats">' +
    [
      ['得分', battle.score.toLocaleString()],
      ['击破', battle.kills],
      ['最高连击', battle.best],
      ['时间', duration()],
    ]
      .map(([n, v]) => '<div>' + n + '<strong>' + v + '</strong></div>')
      .join('') +
    '</div>'
  );
}
function reward() {
  const body =
    '选择一项祝福进入「' +
    stages[battle.stage + 1] +
    '」，同时恢复 300 点生命。<div class="flex">' +
    battle.options
      .map(
        (i) =>
          '<button class="perk" data-idx="' +
          i +
          '"><i style="' +
          iconStyle([6, 0, 2, 8, 7, 1][i]) +
          '"></i><b>' +
          traits[i][0] +
          '</b><span>' +
          traits[i][1] +
          '</span></button>',
      )
      .join('') +
    '</div>';
  dialog('reward', '日轮赐福', 'STAGE CLEAR', body, []);
  document.querySelectorAll('.perk').forEach(
    (b) =>
      (b.onclick = () => {
        click();
        close();
        battle.choose(+b.dataset.idx);
        draw(0);
      }),
  );
}
function finish(win) {
  const rank =
    battle.taken < 350 && battle.elapsed < 110
      ? 'SS'
      : battle.taken < 920
        ? 'S'
        : battle.taken < 1700
          ? 'A'
          : 'B';
  if (win) {
    const k = 'best' + prefs.mode;
    if (!saved[k] || saved[k].score < battle.score) {
      saved[k] = { rank, score: battle.score };
      save();
    }
  }
  const body = win
    ? '黑日崩解，晨光重回圣城。　评价　<strong>' + rank + '</strong>'
    : '倒在「' + stages[battle.stage] + '」。试试用瞬步避开即将填满的红圈。';
  dialog('result', win ? '誓约已成' : '余烬未熄', win ? 'VICTORY' : 'DEFEAT', body + stats(), [
    ['再战一局', () => start(false), true],
    ['主界面', home],
  ]);
}
function notice(str, life = 1.43) {
  $('notice').textContent = str;
  noticeTime = life;
}
function hint(str) {
  $('hint').textContent = str;
  hintTime = 1.19;
}
function emit(type, p) {
  world.event(type, p);
  fx.event(type, p);
  audio.event(type, p, battle?.hero);
  if (type === 'stage') {
    notice(p.training ? ['修炼场', '精英混战', '首领对练'][p.n] : stages[p.n]);
    hintTime = 0;
    infoTime = p.n === 0 ? 7 : 3.5;
  }
  if (type === 'wave') notice('第 ' + (p + 1) + ' 波', 0.9);
  if (type === 'hint') hint(p);
  if (type === 'ultimate') noticeTime = 0;
  if (type === 'rage') notice('黑日降临 · 狂暴', 1.3);
  if (type === 'reward') reward();
  if (type === 'end') finish(p);
}
function start(training, arena = 0) {
  if (!ready) return;
  click();
  close();
  game.classList.add('play');
  t = 0;
  accumulator = 0;
  battle = new Battle({ mode: prefs.mode, training, emit, arena });
  draw(0);
}
$('start').onclick = () => start(false);
$('train').onclick = () => start(true);
const pressed = (key) => keys.has(key);
function input() {
  const x = +!!(pressed('KeyD') || pressed('ArrowRight')) - !!(pressed('KeyA') || pressed('ArrowLeft'));
  const z = +!!(pressed('KeyS') || pressed('ArrowDown')) - !!(pressed('KeyW') || pressed('ArrowUp'));
  return {
    x: x + stickX,
    z: z + stickZ,
    run: performance.now() < runUntil || Math.hypot(stickX, stickZ) > 0.94,
    attack: pressed('KeyJ') || pressed('KeyX') || [...pointers.values()].includes('attack'),
  };
}
window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (k === 'Escape' || k === 'KeyP') {
    if (e.repeat) return;
    if (panel === 'gallery') home();
    else if (panel === 'pause') close();
    else if (panel === 'settings' || panel === 'manual') back();
    else if (playing()) pause();
    return;
  }
  if (panel) return;
  if (!battle) {
    if (k === 'Enter' && !e.repeat) {
      e.preventDefault();
      start(false);
    }
    return;
  }
  if (!playing() || e.repeat) return;
  if (keymap[k] || k.startsWith('Arrow')) e.preventDefault();
  keys.add(k);
  if (keymap[k]) {
    battle.press(keymap[k]);
    buttons.get(keymap[k]).classList.add('active');
  } else if (/^(Arrow|Key[WASD])/.test(k)) {
    const now = performance.now();
    if (now - taps[k] < 265) runUntil = Infinity;
    taps[k] = now;
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  buttons.get(keymap[e.code])?.classList.remove('active');
  if (/^(Arrow|Key[WASD])/.test(e.code)) runUntil = 0;
});
window.addEventListener('blur', () => {
  clearInput();
  if (playing()) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing()) pause();
});
const lastFill = new Map();
function fill(id, v) {
  v = clamp(v);
  if (lastFill.get(id) === v) return;
  lastFill.set(id, v);
  $(id).style.transform = 'scaleX(' + v + ')';
}
const cooldowns = new Map();
function label(el, value) {
  const str = String(value);
  if (el.textContent !== str) el.textContent = str;
}
function updateUI(dt) {
  const h = battle.hero,
    boss = battle.foes.find((e) => e.boss);
  const banner = $('cutin'),
    elapsed = 2.38 - fx.ult;
  if (banner.hidden !== elapsed >= 0.88) banner.hidden = elapsed >= 0.88;
  if (!banner.hidden) {
    const v = clamp(elapsed / 0.14),
      out = clamp((elapsed - 0.65) / 0.23);
    banner.style.opacity = Math.min(v * 2, 1 - out);
    banner.style.transform = 'translateX(' + ((1 - v) ** 3 * 85 - out ** 2 * 64) + '%) skewY(-3deg)';
    banner.style.backgroundPosition = 'center,' + (74 + elapsed * 6) + '% 15%';
  }
  if ($('boss').hidden !== !boss) $('boss').hidden = !boss;
  if (boss) {
    label(
      $('phase'),
      (boss.broken > 0 ? '破韧' : boss.phase === 2 ? '狂暴' : 'Ⅰ') +
        '　' +
        Math.ceil((100 * boss.hp) / boss.max) +
        '%',
    );
    fill('blood', boss.hp / boss.max);
    fill('poise', boss.poise / boss.guard);
  }
  fill('health', h.hp / h.max);
  fill('hplag', h.hp / h.max);
  fill('energy', h.energy / 100);
  label($('hptext'), h.hp + ' / ' + h.max);
  label($('sptext'), '剑意　' + Math.floor(h.energy) + ' / 100');
  label($('place'), battle.training ? '修炼场' : '0' + (battle.stage + 1) + '　' + stages[battle.stage]);
  label(
    $('wave'),
    (battle.training ? '自由练习' : boss ? '首领战' : '第 ' + (battle.wave + 1) + ' / 3 波') +
      '　' +
      duration(),
  );
  let behind = false;
  if (prefs.touch) {
    const [hx, hy] = world.screen(h.x, h.y + 1, h.z);
    behind = hx > W - H * 0.52 && hy > H * 0.52;
  }
  for (const [key, , , cd] of skills) {
    const b = buttons.get(key),
      counter = b.firstElementChild,
      recall = key === 'pierce' && h.anchor && h.anchor.left <= 0.91,
      remaining = recall ? 0 : h.cd[key] || 0,
      ult = key === 'ult';
    const ratio = ult
      ? 1 - h.energy / 100
      : key === 'heal' && !h.potions
        ? 1
        : remaining > 0
          ? clamp(remaining / (key === 'heal' ? cd : cd * (battle.training ? 0.28 : h.haste)))
          : 0;
    label(
      counter,
      recall
        ? '回'
        : ult && ratio
          ? Math.floor(h.energy) + '%'
          : remaining > 0
            ? remaining >= 1
              ? Math.ceil(remaining)
              : remaining.toFixed(1)
            : '',
    );
    const degrees = Math.ceil(ratio * 360);
    if (cooldowns.get(key) !== degrees) {
      cooldowns.set(key, degrees);
      counter.style.background = degrees ? 'conic-gradient(#05091add ' + degrees + 'deg,transparent 0)' : '';
      b.classList.toggle('ready', !ratio);
    }
    const alpha = key !== 'heal' && behind ? '0.54' : '';
    if (b.style.opacity !== alpha) b.style.opacity = alpha;
    if (key === 'pierce') {
      b.classList.toggle('recall', !!recall);
      if (recall) b.style.setProperty('--mark', Math.ceil(clamp(h.anchor.left / 0.91) * 360) + 'deg');
    }
    if (key === 'heal') label(b.lastElementChild, h.potions);
  }
  if (battle.combo > 1) label($('count'), battle.combo);
  $('combo').style.opacity = battle.combo > 1 ? 1 : 0;
  label($('style'), battle.combo >= 36 ? 'EXQUISITE' : battle.combo >= 15 ? 'BRILLIANT' : 'CHAIN');
  fill('life', battle.comboLife / 2.25);
  noticeTime -= dt;
  hintTime -= dt;
  infoTime -= dt;
  $('notice').style.opacity = noticeTime > 0 ? 1 : 0;
  $('hint').style.opacity = hintTime > 0 ? 1 : 0;
  $('quest').style.opacity = infoTime > 0 && hintTime <= 0 ? 0.97 : 0;
  label(
    $('quest'),
    battle.training
      ? '无限剑意 · 暂停可切换对手'
      : battle.stage === 2
        ? '击碎韧性，再释放日蚀'
        : battle.stage === 1
          ? '避开术式，优先击败祭司'
          : prefs.touch
            ? '左摇杆移动 · 长按大剑连斩'
            : 'WASD 移动　长按 J 连斩　L 挑月　空格闪避',
  );
}
function draw(dt) {
  world.draw(battle, dt);
  fx.draw(battle, dt, t);
  updateUI(dt);
}
function loop(now) {
  const dt = clamp((now - last) / 1000, 0, 0.069);
  last = now;
  if (panel === 'gallery') gallery.draw(dt);
  if (playing()) {
    accumulator += dt;
    t += dt;
    const sample = input();
    while (accumulator >= 1 / 120 && playing()) {
      battle.step(1 / 120, sample);
      accumulator -= 1 / 120;
    }
    draw(dt);
    audio.update(true, battle.stage);
  }
  requestAnimationFrame(loop);
}
controls();
$('train').disabled = true;
// Prime the actual rigs, effects and pipelines while the field is hidden.
// One scene per idle period. Never touch an active game, gallery or dialog.
function prepareTitle() {
  if (!window.requestIdleCallback) return;
  const scenes = [
    [false, 0, 'pierce'],
    [true, 0, 'spin'],
    [true, 1, 'quake'],
    [true, 2, 'attack'],
  ];
  const next = () => {
    if (battle || panel || document.hidden) return;
    const [training, arena, skill] = scenes.shift();
    try {
      const preview = new Battle({ training, arena, emit: (type, p) => world.event(type, p) });
      preview.press(skill);
      const frames = skill === 'quake' ? 65 : 24;
      for (let i = 0; i < frames; i++) preview.step(1 / 120);
      world.draw(preview, 0);
    } finally {
      world.clear();
    }
    if (scenes.length) requestAnimationFrame(() => requestIdleCallback(next));
  };
  requestIdleCallback(next);
}
export async function prepareModels(progress) {
  const kinds = ['guard', 'hero', 'rogue', 'dummy', 'knight', 'mage', 'boss'];
  for (const [i, kind] of kinds.entries()) {
    await new Promise(requestAnimationFrame);
    prepareActor(kind);
    progress((i + 1) / kinds.length);
  }
}
export async function boot(art, sounds, rigs) {
  game.style.setProperty('--cover', artURL(art.keyart));
  game.style.setProperty('--icons', artURL(art.icons));
  audio = new Sound([sounds.wind, sounds.tides, sounds.umbra], sounds.foley, sounds.movement);
  audio.set(prefs);
  await Promise.all([world.init([art.court, art.crypt, art.forge]), rigs]);
  ready = true;
  resize();
  $('gpu').textContent = world.backend + '　/　1.5.0';
  $('start').textContent = '开始征战';
  $('models').disabled = $('start').disabled = $('train').disabled = false;
  requestAnimationFrame(loop);
  requestAnimationFrame(prepareTitle);
}

// The hosted entry point calls boot after its progress screen loads external art.
if (typeof __WEB__ === 'undefined') {
  const rigs =
    typeof __RIGS__ === 'undefined'
      ? null
      : loadActors(__RIGS__).catch((error) => console.warn('模型解压失败，改用实时生成', error));
  boot(
    { keyart: cover, icons, court, crypt, forge },
    { wind, tides, umbra, foley: reel, movement },
    rigs,
  ).catch((error) => {
    console.error(error);
    $('start').textContent = '图形设备不可用';
    $('record').textContent = '请在新版 Chrome 或 Edge 中启用硬件加速后刷新。';
    $('gpu').textContent = String(error).slice(0, 120);
  });
}
