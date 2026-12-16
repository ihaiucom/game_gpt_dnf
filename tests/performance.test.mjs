import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { bakeActors } from '../bake.mjs';
import { createActor, animate, sculpt, loadActors } from '../src/actors.js';
import { Battle } from '../src/combat.js';
import { World } from '../src/scene.js';
import { shadowFloor } from '../src/shadows.js';
import { Arena } from '../src/arena.js';
import { Kinetics } from '../src/kinetics.js';
import { Spellcraft } from '../src/spells.js';

test('离线模型逐字节保留原始网格、配色、蒙皮权重与索引', async () => {
  const pack = bakeActors();
  await loadActors(pack);
  for (const kind of Object.keys(pack.models)) {
    const expected = sculpt(kind);
    const actor = createActor(kind);
    const actual = actor.mesh.geometry;
    assert.deepEqual(actual.index.array, expected.geometry.index.array);
    for (const [name, a] of Object.entries(expected.geometry.attributes)) {
      assert.equal(actual.attributes[name].itemSize, a.itemSize);
      assert.deepEqual(actual.attributes[name].array, a.array);
    }
    for (const j of expected.joints) {
      const bone = actor.b[j.name];
      assert.deepEqual(bone.position.toArray(), j.offset);
      assert.equal(bone.parent, j.parent ? actor.b[j.parent] : actor.mesh);
    }
    actor.dispose();
    expected.geometry.dispose();
  }
});

test('同场重开时角色、地面标记和预警复用，手腕和衣摆回到初始状态', () => {
  const world = Object.assign(Object.create(World.prototype), {
    scene: new T.Scene(),
    mapsFX: { glints: null, mark: null, pulse: null, danger: null },
    soft: null,
    spareModels: new Map(),
    spareAreas: [],
    models: new Map(),
    areas: new Map(),
  });
  const { hero } = new Battle();
  const shared = world.actor(hero);
  hero.gait = 1;
  hero.gaitSpeed = 7;
  for (let i = 0; i < 45; i++) animate(shared, hero, i / 60);
  world.releaseActor(shared);
  world.models.clear();
  assert.equal(world.scene.children.length, 0);
  const fresh = new Battle().hero;
  const again = world.actor(fresh);
  assert.equal(again, shared);
  const reference = createActor('hero');
  for (const rig of [again, reference]) {
    animate(rig, fresh, 0);
    rig.root.updateMatrixWorld(true);
    rig.mesh.skeleton.update();
  }
  assert.deepEqual(again.mesh.skeleton.boneMatrices, reference.mesh.skeleton.boneMatrices);
  const area = world.telegraph({ x: 4, z: -2, rx: 2, rz: 1 });
  area.update(0.82);
  world.releaseArea(area);
  world.areas.clear();
  const recycled = world.telegraph({ x: -3, z: 1, rx: 4, rz: 3 });
  assert.equal(area, recycled);
  assert.deepEqual(recycled.position.toArray(), [-3, 0, 1]);
  assert.deepEqual(recycled.scale.toArray(), [4, 1, 3]);
  assert.equal(recycled.children[1].scale.x, 0);
  world.removeGround(recycled);
  again.dispose();
  reference.dispose();
});

test('转身、跳跃、攻击与多人重叠时，投影覆盖全部蒙皮顶点且地面不会重复混色', () => {
  const light = new T.DirectionalLight();
  light.position.set(-9, 14, -8);
  light.shadow.mapSize.set(1536, 1536);
  light.shadow.radius = 2.6;
  light.shadow.camera.left = -11;
  light.shadow.camera.right = 11;
  const game = new Battle({ training: true, arena: 1 });
  const models = new Map([game.hero, ...game.foes].map((a) => [a, createActor(a.kind)]));
  const floor = shadowFloor(models, light),
    p = new T.Vector3();
  const pos = floor.geometry.attributes.position;
  game.press('spin');
  for (let step = 0; step < 90; step++) {
    game.step(1 / 120);
    if (step % 15 !== 0) continue;
    game.hero.face = step % 30 === 0 ? 1 : -1;
    game.hero.y = step / 50;
    game.hero.x = game.foes[0].x;
    for (const [a, m] of models) {
      animate(m, a, game.motionTime);
      m.root.updateMatrixWorld(true);
    }
    floor.updateFootprint();
    const strips = [];
    for (let i = 0; i < floor.geometry.drawRange.count / 6; i++) {
      const j = 4 * i;
      const rect = { left: pos.getX(j), right: pos.getX(j + 2), front: pos.getZ(j), back: pos.getZ(j + 1) };
      if (i) assert.ok(rect.left >= strips.at(-1).right);
      strips.push(rect);
    }
    assert.ok(strips.length > 0);
    for (const { mesh } of models.values()) {
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
        const x = p.x + (9 / 14) * (p.y - floor.position.y),
          z = p.z + (8 / 14) * (p.y - floor.position.y);
        if (Math.abs(x) <= 15 && Math.abs(z) <= 9.5) {
          assert.ok(strips.some((s) => x >= s.left && x <= s.right && z >= s.front && z <= s.back));
        }
      }
    }
  }
  for (const m of models.values()) m.dispose();
  floor.geometry.dispose();
  floor.material.dispose();
});

test('风场与技能推进时只更改着色器参数，换场清除旧战斗的余波', () => {
  const scene = new T.Scene(),
    game = new Battle({ training: true });
  const arena = new Arena(scene, 0, null, () => 0.5),
    fx = new Kinetics(scene),
    spells = new Spellcraft(scene);
  const strike = { name: 'spin', i: 0, x: 0, y: 0, z: 0, face: 1 };
  for (const object of [arena, fx, spells]) object.event('swing', strike);
  const arc = fx.ribbons[0],
    swirl = spells.swirls[0];
  for (let i = 0; i < 10; i++) {
    arena.draw(game, 1 / 60);
    fx.draw(1 / 60);
    spells.draw(game, 1 / 60);
  }
  assert.ok(arc.shape.sweep.x > 0 && swirl.curve.x > 0);
  for (const mesh of [arc, swirl, ...arena.root.children.filter((o) => o.material?.positionNode)]) {
    assert.ok(mesh.material.positionNode);
    assert.equal(mesh.geometry.attributes.position.version, 0);
    assert.equal(mesh.geometry.attributes.color.version, 0);
  }
  const before = arena.root.children.length;
  arena.ripple(0, 0, 1);
  arena.reset();
  assert.equal(arena.root.children.length, before);
  assert.equal(arena.puffs.length + arena.ripples.length + arena.rage + arena.force + arena.t, 0);
  arena.dispose();
});
