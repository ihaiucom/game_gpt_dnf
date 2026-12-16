import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Battle } from '../src/combat.js';
import { placement, Sound } from '../src/audio.js';
import { World } from '../src/scene.js';
import { Arena } from '../src/arena.js';
import { Spellcraft } from '../src/spells.js';
import { createActor, animate } from '../src/actors.js';

const dt = 1 / 120;
function go(b, t, input = {}) {
  for (let i = 0; i < Math.round(t / dt); i++) b.step(dt, input);
}
function training(arena = 0) {
  const events = [];
  const battle = new Battle({ training: true, arena, rng: () => 0.5, emit: (type, p) => events.push([type, p]) });
  return { battle, hero: battle.hero, foe: battle.foes[0], events };
}
test('流星折返按实际斜线路径判定，沿途各命中一次并保留首段冷却', () => {
  const { battle, hero, foe, events } = training();
  const start = hero.x;
  battle.press('pierce');
  go(battle, 0.73, { z: 1 });
  assert.ok(hero.anchor && hero.x > start + 5 && hero.z > 2);
  const cd = hero.cd.pierce;
  const second = battle.foes[1];
  for (const [i, e] of [foe, second].entries()) {
    const q = 0.22 + i * 0.56;
    Object.assign(e, { x: start + q * (hero.x - start), z: hero.z * q, stun: 1, vx: 0, vz: 0 });
  }
  battle.press('pierce');
  go(battle, 0.5);
  assert.equal(hero.anchor, null);
  assert.ok(Math.abs(hero.x - start) < 1e-5 && Math.abs(hero.z) < 1e-5);
  assert.ok(hero.cd.pierce > 0 && hero.cd.pierce < cd);
  assert.equal(events.filter(([k, p]) => k === 'hit' && p.name === 'return').length, 2);
  assert.equal(events.filter(([k]) => k === 'recall').length, 1);
});
test('流星标记超时、受伤或切换房间时回收，不能在冷却期间二次折返', () => {
  for (const end of ['timeout', 'hurt', 'stage']) {
    const { battle, hero, foe } = training();
    battle.press('pierce');
    go(battle, 0.74);
    assert.ok(hero.anchor);
    if (end === 'timeout') go(battle, 1);
    if (end === 'stage') battle.begin();
    if (end === 'hurt') battle.impact({ x: hero.x, z: hero.z, rx: 1, rz: 1, owner: foe, damage: 20 });
    assert.equal(hero.anchor, null);
    battle.press('pierce');
    assert.notEqual(battle.buffer?.key, 'return');
  }
});
test('夜魇獒从地面蓄力后扑向锁定点，中途受击会清除起跳高度及预警', () => {
  const { battle } = training(1),
    hound = battle.foes.find((e) => e.kind === 'rogue');
  battle.windup(hound);
  assert.equal(hound.act.name, 'pounce');
  go(battle, 0.51);
  assert.ok(hound.arc > 0.64);
  battle.cancel(hound);
  assert.equal(hound.arc, 0);
  assert.ok(!battle.areas.some((a) => a.owner === hound));
});
test('首领跳砸锁定起手位置，玩家可移出判定，狂暴后两侧追加延时爆破', () => {
  const { battle, foe, hero } = training(2);
  hero.x = 0;
  battle.windup(foe);
  assert.equal(foe.act.name, 'crash');
  go(battle, 0.65, { z: 1 });
  assert.ok(foe.arc > 1.2);
  go(battle, 0.53, { z: 1 });
  assert.equal(foe.arc, 0);
  assert.equal(battle.taken, 0);
  assert.equal(foe.z, 0);
  battle.cancel(foe);
  foe.seq = 0;
  foe.phase = 2;
  battle.windup(foe);
  assert.equal(battle.areas.length, 3);
  assert.ok(battle.areas[1].total > battle.areas[0].total + 0.4);
  battle.cancel(foe);
  assert.equal(battle.areas.length, 0);
});
test('夜魇獒有独立四肢、颌骨及尾链，主角披巾随停步回弹并在顿帧内定格', () => {
  const wolf = createActor('rogue'),
    hero = createActor('hero');
  for (const name of ['jaw', 'pawf1', 'pawb-1', 'tip4']) assert.ok(wolf.b[name]);
  const { battle } = training();
  const h = battle.hero;
  for (let i = 0; i < 42; i++) {
    h.gait = 1;
    animate(hero, h, i / 60);
  }
  const moving = hero.spring.flow;
  h.gait = 0;
  animate(hero, h, 0.73);
  const angle = hero.b.cloth1x1.rotation.z;
  animate(hero, h, 0.73);
  assert.equal(hero.b.cloth1x1.rotation.z, angle);
  for (let i = 0; i < 42; i++) animate(hero, h, 0.75 + i / 60);
  assert.ok(moving > 0.7 && hero.spring.flow < 0.05);
  wolf.dispose();
  hero.dispose();
});
test('三幕环境对剑风和脚步做出反应，持续战斗不会增加绘制对象，离场自动释放', () => {
  for (const n of [0, 1, 2]) {
    const scene = new T.Scene(),
      arena = new Arena(scene, n, null, () => 0.5),
      { battle } = training(n);
    const count = arena.root.children.length;
    const f = arena.items[0];
    f.x = 0.48;
    f.z = 0;
    f.y = 0.019;
    arena.event('swing', { x: 0, z: 0, name: 'spin', face: 1 });
    assert.ok(f.vy > 0);
    for (let j = 0; j < 80; j++) {
      arena.event('swing', { x: 0, z: 0, name: 'quake', face: 1 });
      arena.draw(battle, 1 / 60);
    }
    assert.equal(arena.root.children.length, count);
    for (const mesh of arena.pools) {
      assert.ok(mesh.count <= mesh.instanceMatrix.count);
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    }
    if (n === 1) assert.ok(arena.waves.count > 0);
    assert.ok(arena.puffs.length <= 86);
    arena.dispose();
    assert.equal(scene.children.length, 0);
  }
});
test('实战事件可驱动星涡、火旋与首领残痕，重复施放后特效池仍有界', () => {
  const scene = new T.Scene(),
    spells = new Spellcraft(scene);
  const world = { spells, kinetics: { event() {} }, flare: new T.PointLight(), jolt: 0, zoom: 0 };
  const { battle } = training(2);
  battle.emit = (type, p) => World.prototype.event.call(world, type, p);
  const n = scene.children.length;
  battle.press('spin');
  go(battle, 0.28);
  spells.draw(battle, 0.04);
  assert.ok(spells.swirls.some((o) => o.visible && o.variant === 0));
  go(battle, 1.02);
  battle.press('quake');
  go(battle, 0.66);
  spells.draw(battle, 0.04);
  assert.ok(spells.swirls.some((o) => o.visible && o.variant === 1));
  go(battle, 0.74);
  assert.ok(spells.pool.some((o) => o.visible && o.life > 6));
  for (let i = 0; i < 40; i++) battle.emit('rage', battle.foes[0]);
  spells.draw(battle, 0.04);
  for (const o of [...spells.pool, ...spells.swirls]) {
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(o.geometry.attributes.color.array.every(Number.isFinite));
  }
  assert.equal(scene.children.length, n);
  spells.draw(battle, 10);
  assert.ok([...spells.pool, ...spells.swirls].every((o) => !o.visible));
});
test('脚步取决于实际位移，碰墙和停顿不会原地踏步。冲刺步幅大于慢行', () => {
  const count = (x) => {
    const { battle, hero, events } = training();
    go(battle, 0.9, { x });
    const steps = events.filter(([k]) => k === 'foot');
    for (let i = 1; i < steps.length; i++) assert.equal(steps[i][1].side, -steps[i - 1][1].side);
    assert.ok(steps.every(([, p]) => p.kind === 'hero' && p.stage === 0));
    const old = hero.step;
    go(battle, 0.21);
    assert.equal(hero.step, old);
    assert.ok(hero.gait < 0.06);
    go(battle, 3, { x: 1 });
    const wall = hero.step;
    go(battle, 1, { x: 1 });
    assert.equal(hero.step, wall);
    return steps.length;
  };
  assert.ok(count(1) > count(0.42));
});
test('前后景声音有距离差，左右声像镜像对称，突进时声像从左移到右', () => {
  const left = placement({ x: -4, z: -1 }, { x: 1, z: 0 });
  const right = placement({ x: 4, z: -1 }, { x: -1, z: 0 });
  const far = placement({ x: -4, z: -3 }, { x: 1, z: 2 });
  assert.ok(left.pan < -0.6 && left.pan === -right.pan);
  assert.ok(far.volume < left.volume && far.cutoff < left.cutoff);
  assert.ok(Math.abs(placement({ x: 70 }).pan) < 1);
  const calls = [];
  const audio = new Sound();
  const node = () => ({
    connect: (n) => n,
    gain: {},
    Q: {},
    frequency: {},
    playbackRate: {},
    start() {},
    pan: { setValueAtTime: (v) => calls.push(v), linearRampToValueAtTime: (v) => calls.push(v) },
  });
  audio.ctx = {
    currentTime: 2,
    createBufferSource: node,
    createGain: node,
    createBiquadFilter: node,
    createStereoPanner: node,
  };
  audio.settings = { sound: 70 };
  audio.bus = node();
  audio.clips = {};
  audio.voice = () => {};
  audio.event('dash', { x: 0, z: 0, act: { dx: 1 } }, { x: 0, z: 0 });
  assert.ok(calls[0] < 0 && calls[1] > 0);
});
test('配乐暂停后从原播放位置继续，退出时不保留房间音轨', () => {
  const audio = new Sound(['wind']);
  const calls = [];
  const node = () => ({
    connect: (n) => n,
    gain: { cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} },
    start: (t, offset) => calls.push(offset),
    stop() {
      calls.push('stop');
    },
  });
  audio.ctx = { currentTime: 2, createBufferSource: node, createGain: node };
  audio.stage = 0;
  audio.settings = { music: 40 };
  audio.buffer = { duration: 64 };
  audio.update(true, 0);
  audio.ctx.currentTime = 11;
  audio.pause();
  audio.ctx.currentTime = 34;
  audio.update(true, 0);
  assert.deepEqual(calls, [0, 'stop', 9]);
  audio.pause(true);
  assert.equal(audio.buffer, null);
  assert.equal(audio.track, null);
});
