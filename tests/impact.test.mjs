import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Battle, impactTiming } from '../src/combat.js';
import { createActor, animate } from '../src/actors.js';
import { Kinetics } from '../src/kinetics.js';
import { Effects } from '../src/effects.js';
import { Sound } from '../src/audio.js';
import { World } from '../src/scene.js';

const dt = 1 / 120;
test('受伤、治疗与闪避不会把角色暴击率当作暴击标记', () => {
  const events = [];
  const b = new Battle({ emit: (k, p) => events.push([k, p]) });
  const h = b.hero;
  const area = { x: h.x, z: h.z, rx: 1, rz: 1, damage: 50, owner: b.foes[0] };
  b.impact(area);
  b.press('heal');
  b.press('dash');
  for (let i = 0; i < 10; i++) b.step(dt);
  b.impact(area);
  for (const type of ['hurt', 'heal', 'perfect']) {
    const event = events.find(([k]) => k === type);
    assert.ok(event);
    assert.ok(!event[1].crit);
  }
});
test('连击中间、轻斩、重斩、破韧、终式与首领击破的顿帧依次递增', () => {
  const values = [
    impactTiming('spin', false),
    impactTiming('cut1', true),
    impactTiming('cut4', true),
    impactTiming('cut1', true, false, true),
    impactTiming('ult', true, true),
    impactTiming('ult', true, true, false, true, true),
  ];
  for (let i = 1; i < values.length; i++) assert.ok(values[i].pause > values[i - 1].pause);
  assert.ok(impactTiming('cut4', true, true).weight > impactTiming('cut4', true).weight);
});
test('多目标攻击只触发一次重音和镜头脉冲，顿帧内骨骼保持命中瞬间的姿态', () => {
  const hits = [],
    beats = [];
  const b = new Battle({
    rng: () => 0.55,
    emit: (k, p) => {
      if (k === 'hit') hits.push(p);
      if (k === 'beat') beats.push(p);
    },
  });
  const h = b.hero;
  Object.assign(b.foes[0], { x: h.x + 1, z: 0 });
  Object.assign(b.foes[1], { x: h.x + 1.6, z: 0.1, hp: 1 });
  b.press('attack');
  for (let i = 0; i < 25 && !b.stop; i++) b.step(dt);
  assert.equal(hits.length, 2);
  assert.equal(beats.length, 1);
  assert.equal(beats[0].kill, true);
  assert.equal(b.stop, beats[0].pause);
  const model = createActor('hero');
  const pose = () => {
    animate(model, h, b.motionTime);
    model.root.updateMatrixWorld(true);
    model.mesh.skeleton.update();
    return Array.from(model.mesh.skeleton.boneMatrices);
  };
  const time = b.motionTime,
    contact = pose();
  b.step(dt);
  assert.equal(b.motionTime, time);
  assert.deepEqual(pose(), contact);
  const world = { kinetics: { event() {} }, flare: new T.PointLight(), jolt: 0, zoom: 0 };
  World.prototype.event.call(world, 'beat', beats[0]);
  assert.ok(world.jolt > 0 && world.kick > 0 && world.flare.intensity > 0);
  model.dispose();
});
test('左右转向的剑尖轨迹镜像一致，衣料、金属与发光区域使用不同参数', () => {
  const m = createActor('hero'),
    { hero } = new Battle();
  const tip = (face) => {
    hero.face = face;
    hero.act = { name: 'cut1', times: [0.11], t: 0.11, dur: 0.34 };
    animate(m, hero, 0);
    m.root.updateMatrixWorld(true);
    return m.b.blade.localToWorld(new T.Vector3(1.81, 0.154, 0));
  };
  const a = tip(1),
    b = tip(-1);
  assert.ok(a.x > hero.x + 1.7);
  assert.ok(Math.abs(a.x + b.x - hero.x * 2) < 0.0001);
  assert.ok(Math.abs(a.y - b.y) < 0.0001 && Math.abs(a.z - b.z) < 0.0001);
  const { position, finish } = m.mesh.geometry.attributes;
  assert.equal(finish.count, position.count);
  assert.ok(finish.array.every(Number.isFinite));
  assert.ok(finish.array.some((v) => v > 1));
  m.dispose();
});
test('连续生成 200 次冲击不增加绘制对象，所有碎石、裂纹和剑弧按时回收', () => {
  const scene = new T.Scene(),
    fx = new Kinetics(scene);
  const count = scene.children.length;
  for (let i = 0; i < 200; i++) {
    const p = { name: i % 2 ? 'spin' : 'quake', face: i % 3 ? 1 : -1, x: 1, y: 0, z: 0, i: 0 };
    fx.event('swing', p);
    fx.draw(dt);
    assert.ok(fx.stones.count <= 140 && fx.cracks.count <= 270);
  }
  assert.equal(scene.children.length, count);
  for (const r of fx.ribbons)
    for (const att of Object.values(r.geometry.attributes)) assert.ok(att.array.every(Number.isFinite));
  for (const m of [fx.stones, fx.cracks]) assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  for (let i = 0; i < 180; i++) fx.draw(dt);
  assert.equal(fx.stones.count + fx.cracks.count, 0);
  assert.ok(fx.ribbons.every((r) => !r.visible));
});
test('流星拖尾的两端透明，亮点靠前，残光随时间衰减并回收', () => {
  const layers = [];
  const c = {
    canvas: {},
    setTransform() {},
    clearRect() {},
    save() {},
    restore() {},
    scale() {},
    translate() {},
    beginPath() {},
    moveTo() {},
    quadraticCurveTo() {},
    fillRect() {},
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient(x0, _, x1) {
      const stops = [];
      const layer = { x0, x1, stops, alpha: 0 };
      layers.push(layer);
      return { layer, addColorStop: (t, color) => stops.push([t, parseInt(color.slice(-2), 16)]) };
    },
    fill() {
      const layer = this.fillStyle.layer;
      layer.alpha = Math.max(layer.alpha, this.globalAlpha);
    },
  };
  const effects = new Effects({ getContext: () => c }, { screen: () => [500, 250] });
  effects.resize(1000, 500, 1);
  effects.dust = [];
  const game = { stage: 2, hero: { dead: true }, foes: [] };
  effects.event('swing', { name: 'pierce', face: -1, x: 0, z: 0 });
  effects.draw(game, 0.02, 0.02);
  effects.draw(game, 0.14, 0.16);
  const [early, late] = layers;
  assert.ok(early.x0 < late.x0 && early.x1 < late.x1);
  assert.ok(early.alpha > late.alpha && late.alpha > 0);
  assert.deepEqual(early.stops[0], [0, 0]);
  assert.deepEqual(early.stops.at(-1), [1, 0]);
  assert.ok(early.stops.some(([t, a]) => t > 0.6 && a > 200));
  effects.draw(game, 0.2, 0.36);
  assert.equal(effects.fx.length, 0);
});
test('挥空不触发打击音，重击增加低频层并暂时降低音乐增益', () => {
  const calls = [],
    levels = [],
    s = new Sound();
  s.voice = (...args) => calls.push(args);
  s.ctx = { currentTime: 1 };
  s.duck = {
    gain: {
      cancelScheduledValues() {},
      setTargetAtTime(v) {
        levels.push(v);
      },
    },
  };
  s.event('wind', { wait: 0.11, force: 0.27 });
  s.event('swing', {});
  assert.equal(levels.length, 0);
  calls.length = 0;
  s.event('beat', impactTiming('cut1', true));
  const light = calls.length;
  assert.equal(levels.length, 0);
  calls.length = 0;
  s.event('beat', impactTiming('cut4', true));
  assert.ok(calls.length > light);
  assert.ok(calls.some(([type, , end]) => type === 'sine' && end <= 31));
  assert.ok(levels[0] < 1 && levels.at(-1) === 1);
});
