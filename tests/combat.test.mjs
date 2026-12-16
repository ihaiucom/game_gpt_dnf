import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle, modes } from '../src/combat.js';
import { createActor, animate } from '../src/actors.js';

const dt = 1 / 120;
function tick(b, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / dt); i++) b.step(dt, input);
}
function rig(opts = {}) {
  const events = [];
  const b = new Battle({ rng: () => 0.5, ...opts, emit: (type, p) => events.push([type, p]) });
  return { b, h: b.hero, e: b.foes[0], events };
}

test('侧移能躲开近战，挥空不产生停顿。命中会冻结攻击与位移', () => {
  for (const z of [0, 3]) {
    const { b, h, e } = rig({ training: true });
    h.x = -1.5;
    h.z = z;
    b.press('attack');
    tick(b, 0.125);
    if (z) {
      assert.equal(b.hits, 0);
      assert.equal(b.stop, 0);
      assert.equal(e.hp, e.max);
    } else {
      assert.equal(b.hits, 1);
      assert.ok(b.stop > 0);
      assert.ok(e.hp < e.max);
      const [t, x] = [h.act.t, h.x];
      b.step(dt, { x: 1 });
      assert.equal(h.act.t, t);
      assert.equal(h.x, x);
    }
  }
});
test('按住普攻走完四段，第三段双击，停手后连击超时', () => {
  const { b, h, events } = rig({ training: true });
  h.x = -1.3;
  tick(b, 1.73, { attack: true });
  tick(b, 3);
  assert.deepEqual(
    events
      .filter(([name]) => name === 'swing')
      .slice(0, 5)
      .map(([, p]) => p.name),
    ['cut1', 'cut2', 'cut3', 'cut3', 'cut4'],
  );
  assert.ok(b.best >= 4);
  assert.equal(b.combo, 0);
});
test('上挑产生浮空，冷却期间不能重复释放。跳跃中有独立追击动作', () => {
  const { b, h, e } = rig({ training: true });
  h.x = -1.4;
  b.press('rise');
  tick(b, 0.34);
  assert.ok(e.y > 0);
  assert.ok(h.cd.rise > 0);
  b.press('rise');
  assert.equal(b.buffer, null);
  tick(b, 0.45);
  b.press('jump');
  tick(b, 0.16);
  assert.ok(h.y > 0);
  b.press('attack');
  tick(b, 0.05);
  assert.equal(h.act.name, 'air');
});
test('普通敌人蓄力被打断会清除预警，重叠判定只结算一次受伤', () => {
  const { b, h, e } = rig();
  h.x = 0.2;
  b.windup(e);
  assert.equal(b.areas.length, 1);
  b.press('attack');
  tick(b, 0.18);
  assert.equal(b.areas.length, 0);
  assert.equal(e.act, null);
  b.windup(e);
  const hit = b.areas[0];
  b.impact(hit);
  b.impact(hit);
  assert.equal(h.hp, h.max - 72);
  assert.equal(b.combo, 0);
});
test('完美瞬步刷新冷却，奖励一次剑意，且可以沿纵深移动', () => {
  const { b, h, e, events } = rig();
  h.x = 0.2;
  b.windup(e);
  const hit = b.areas[0];
  hit.left = 0.04;
  b.areas.push({ ...hit });
  b.press('dash');
  tick(b, 0.1, { z: 1 });
  assert.equal(h.hp, h.max);
  assert.equal(h.cd.dash, 0);
  assert.equal(h.energy, 52);
  assert.ok(h.z > 0);
  assert.equal(events.filter(([k]) => k === 'perfect').length, 1);
});
test('灵药次数、生命上限及独立冷却', () => {
  const { b, h } = rig();
  b.press('heal');
  assert.equal(h.potions, 3);
  h.hp = 100;
  b.press('heal');
  assert.equal(h.hp, 580);
  assert.equal(h.potions, 2);
  b.press('heal');
  assert.equal(h.potions, 2);
  assert.equal(h.hp, 580);
  assert.equal(h.cd.heal, 9);
});
test('终式有剑意门槛、八次全场判定和终结暴击', () => {
  const { b, h, events } = rig();
  b.press('ult');
  b.step(dt);
  assert.equal(h.act, null);
  h.energy = 100;
  b.press('ult');
  tick(b, 3.5);
  assert.equal(h.energy, 0);
  assert.equal(events.filter(([k, p]) => k === 'swing' && p.name === 'ult').length, 8);
  const { b: room, events: captured } = rig({ training: true, arena: 2 });
  room.press('ult');
  tick(room, 3.5);
  assert.ok(captured.some(([k, p]) => k === 'hit' && p.last && p.crit && p.dmg > 800));
});
test('首领破韧中断出招，回复韧性后进入狂暴，修炼场击破自动重生', () => {
  const { b, h, e, events } = rig({ training: true, arena: 2 });
  e.poise = 1;
  e.hp = Math.floor(e.max * 0.5) + 5;
  h.x = 1.5;
  b.windup(e);
  b.press('attack');
  tick(b, 0.25);
  assert.ok(e.broken > 0);
  assert.equal(e.poise, 0);
  assert.equal(b.areas.length, 0);
  tick(b, 2.1);
  assert.equal(e.phase, 2);
  assert.equal(e.poise, e.guard);
  assert.ok(events.some(([name]) => name === 'rage'));
  e.hp = 1;
  b.press('ult');
  tick(b, 3.6);
  assert.ok(b.foes[0].boss);
  assert.notEqual(b.foes[0].id, e.id);
  assert.equal(b.state, 'fight');
  assert.equal(h.hp, h.max);
});
test('无输入会失败，结算后不能继续推进或接受攻击指令', () => {
  const { b, h, events } = rig();
  tick(b, 60);
  assert.equal(b.state, 'lost');
  assert.equal(h.hp, 0);
  assert.equal(events.filter(([name]) => name === 'end').length, 1);
  const t = b.elapsed;
  b.press('attack');
  tick(b, 2);
  assert.equal(b.elapsed, t);
});
test('所有角色姿态变换、蒙皮权重与关节矩阵有效', () => {
  const { b, h } = rig();
  for (const kind of ['hero', 'guard', 'dummy', 'rogue', 'knight', 'mage', 'boss']) {
    const a = createActor(kind),
      actor = kind === 'hero' ? h : { ...b.foes[0], kind };
    assert.equal(a.mesh.skeleton.bones.length, kind === 'rogue' ? 26 : kind === 'hero' ? 33 : 32);
    const g = a.mesh.geometry.attributes;
    assert.equal(g.skinWeight.count, g.position.count);
    assert.ok(g.position.count > 4000);
    for (const name of ['', 'dash', 'rise', 'spin', 'ult', 'cleave']) {
      actor.act = name ? { name, dur: 1, t: 0.28, wind: 0.5 } : null;
      animate(a, actor, 1.25);
      a.root.updateMatrixWorld(true);
      a.mesh.skeleton.update();
      assert.ok(a.mesh.skeleton.boneMatrices.every(Number.isFinite));
    }
    a.dispose();
  }
});

for (const [mode, label] of modes.entries())
  test(label + ' 难度能从首波连续打到首领结算', () => {
    const { b, h, events } = rig({ mode });
    // Use only normal player commands and the first offered blessing.
    for (let i = 0; i < 120 * 200; i++) {
      if (b.state === 'reward') {
        assert.equal(new Set(b.options).size, 3);
        assert.ok(b.options.every((x) => !b.traits.includes(x)));
        b.choose(b.options[0]);
      }
      if (b.state !== 'fight') break;
      const e = b.foes.filter((e) => !e.dead).sort((a, c) => b.dist(a) - b.dist(c))[0];
      if (h.hp < h.max * 0.6) b.press('heal');
      if (e && b.dist(e) < 3 && i % 21 === 0) {
        const action = ['ult', 'quake', 'spin', 'rise'].find((k) => (k !== 'ult' || h.energy >= 100) && !h.cd[k]);
        if (action) b.press(action);
      }
      b.step(dt, {
        x: e && Math.abs(e.x - h.x) > 1.33 ? Math.sign(e.x - h.x) : 0,
        z: e && Math.abs(e.z - h.z) > 0.4 ? Math.sign(e.z - h.z) : 0,
        attack: e && b.dist(e) < 2.2,
      });
    }
    assert.equal(b.state, 'won');
    assert.equal(b.stage, 2);
    assert.equal(b.traits.length, 2);
    assert.equal(b.kills, 23);
    assert.equal(events.filter(([name]) => name === 'end').length, 1);
    assert.ok(b.best > 10 && h.hp > 0 && b.taken > 0);
  });
