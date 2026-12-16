import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { Battle } from '../src/combat.js';
import { animate, createActor } from '../src/actors.js';
import { warning, locator } from '../src/ground.js';
import { mapStage, scenery, stageTexture } from '../src/depth.js';
import { World } from '../src/scene.js';

const dt = 1 / 120;
function training() {
  const log = [];
  const b = new Battle({ training: true, rng: () => 0.5, emit: (kind, a) => log.push([kind, a?.x, a?.y]) });
  function go(frames, input = {}) {
    for (let i = 0; i < frames; i++) b.step(dt, input);
  }
  return { b, h: b.hero, go, log };
}

test('起跳蹬地、滞空、加速下落、落地缓冲和惯性连续，起落只通知一次', () => {
  const { b, h, go, log } = training();
  const run = { x: 1, run: true };
  go(17, run);
  b.press('jump');
  go(5, run);
  assert.ok(h.coil > 0 && !h.y);
  go(5, run);
  assert.ok(h.y > 0 && h.vy > 9 && h.travelX > 8.4);
  const start = h.x;
  let peak = 0,
    apex = 0,
    frames = 0;
  while (h.y && frames < 100) {
    go(1);
    if (h.y > peak) {
      peak = h.y;
      apex = frames;
    }
    frames++;
  }
  assert.ok(peak > 1.65 && peak < 1.8);
  assert.ok(frames < 72 && frames - apex < apex);
  assert.ok(h.x - start > 2.5 && h.impact > 0.9 && h.land > 0);
  assert.ok(!h.leap && !h.vy && !h.y);
  const x = h.x;
  go(30);
  assert.ok(h.x > x && h.x < x + 0.3 && !h.land);
  assert.deepEqual(
    log.map(([k]) => k).filter((k) => k === 'jump' || k === 'land'),
    ['jump', 'land'],
  );
});

test('冲刺起步有加速段，瞬步前半程爆发且总位移不变，可取消起跳准备', () => {
  const { b, h, go } = training();
  const run = { x: 1, run: true };
  go(1, run);
  assert.ok(h.travelX > 0 && h.travelX < 4);
  go(12, run);
  assert.ok(h.travelX > 8.4);
  b.press('jump');
  go(2, run);
  const start = h.x;
  b.press('dash');
  go(17, run);
  assert.ok(h.x - start > 2.8 && !h.coil && !h.y);
  go(18, run);
  assert.ok(Math.abs(h.x - start - 3.55) < 1e-6);
});

test('四连斩与跑跳时刀柄固定在掌心，剑尖不穿地，起落不瞬移', () => {
  const { h, b, go } = training();
  const model = createActor('hero'),
    socket = model.b.blade;
  const blade = socket.position.clone();
  let grip, previous;
  const angles = new Set(),
    cuts = new Set();
  const run = { x: 1, run: true };
  h.x = -6.9;
  for (let i = 0; i < 365; i++) {
    if (i === 34) b.press('jump');
    go(1, i < 72 ? run : i < 144 ? {} : { attack: true });
    animate(model, h, b.motionTime);
    model.root.updateMatrixWorld(true);
    const tip = socket.localToWorld(new T.Vector3(1.81, 0.154, 0));
    if (!grip) grip = socket.quaternion.clone();
    assert.ok(tip.y > 0, 'frame ' + i);
    if (i > 0 && i < 144) assert.ok(previous.distanceTo(tip) < 0.63, 'jump frame ' + i);
    if (h.act) cuts.add(h.act.name);
    angles.add(model.b.hand1.rotation.z.toFixed(2));
    assert.ok(socket.position.equals(blade) && socket.quaternion.angleTo(grip) < 1e-6);
    previous = tip;
  }
  assert.ok(angles.size > 40);
  assert.ok(['cut1', 'cut2', 'cut3', 'cut4'].every((n) => cuts.has(n)));
  model.dispose();
});

test('两侧裙片有连续混合权重，腰间剑鞘独立，停帧不推进裙摆惯性', () => {
  const { h, b, go } = training();
  const m = createActor('hero'),
    { skinWeight, skinIndex } = m.mesh.geometry.attributes;
  assert.equal(m.b.sheath.parent, m.b.hips);
  for (const sign of [-1, 1]) {
    const tip = m.b['hem' + sign + 'x3'];
    assert.equal(tip.parent.parent.parent, m.b['tail' + sign]);
    const bone = m.mesh.skeleton.bones.indexOf(tip);
    let blends = 0;
    for (let i = 0; i < skinWeight.count; i++) {
      if (skinIndex.getY(i) !== bone) continue;
      assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 0.000001);
      if (skinWeight.getY(i) > 0.01 && skinWeight.getY(i) < 0.99) blends++;
    }
    assert.ok(blends > 12);
  }
  for (let i = 0; i < 44; i++) {
    go(2, { x: 1, run: true });
    animate(m, h, b.motionTime);
  }
  const tail = m.b.hem1x3.quaternion.clone();
  b.stop = 0.05;
  go(4);
  animate(m, h, b.motionTime);
  assert.ok(m.b.hem1x3.quaternion.equals(tail));
  for (let i = 0; i < 15; i++) {
    go(2);
    animate(m, h, b.motionTime);
  }
  assert.ok(m.b.hem1x3.quaternion.angleTo(tail) > 0.04);
  m.dispose();
});

test('预警外缘匹配实际椭圆，内圈按预警进度扩张，落地点光弧随高度收缩', () => {
  const b = { x: 1.6, z: -2.3, rx: 3.7, rz: 1.23 };
  const maps = { danger: null, pulse: null, glints: null, mark: null };
  const g = warning(maps, b);
  const [edge, fill] = g.children;
  for (const q of [0, 0.25, 0.55, 1]) {
    g.update(q);
    g.updateMatrixWorld();
    const x = edge.localToWorld(new T.Vector3(1, 0, 0));
    const z = edge.localToWorld(new T.Vector3(0, -1, 0));
    assert.ok(Math.abs(x.x - b.x - b.rx) < 1e-6 && Math.abs(z.z - b.z - b.rz) < 1e-6);
    assert.equal(fill.scale.x, q);
    assert.equal(fill.scale.y, q);
  }
  const foot = new T.Group(),
    { h } = training();
  const update = locator(foot, maps, false);
  update(h, 0);
  const radius = foot.children[0].scale.x;
  h.y = 1.5;
  update(h, 0);
  assert.ok(foot.children[0].scale.x < radius);
  for (const group of [g, foot]) for (const obj of group.children) obj.material.dispose();
});

test('小步保持前向持剑，持续奔跑再收剑，手腕和剑尖保留小幅随动', () => {
  for (const [x, run] of [
    [0.42, false],
    [1, false],
    [1, true],
  ]) {
    const { b, h, go } = training(),
      m = createActor('hero');
    const heights = [],
      tips = [];
    for (let i = 0; i < 170; i++) {
      // Center the root so the dash lane is long enough for several cycles.
      h.x = -4;
      go(1, { x, run });
      animate(m, h, b.motionTime);
      m.root.updateMatrixWorld(true);
      const hand = m.b.hand1.getWorldPosition(new T.Vector3());
      const tip = m.b.blade.localToWorld(new T.Vector3(1.81, 0.154, 0));
      if (!run) assert.ok(tip.x - hand.x > 1.55);
      if (i < 65) continue;
      if (run) assert.ok(tip.x - hand.x < -1.45);
      heights.push(hand.y);
      tips.push(tip.y);
    }
    for (const values of [heights, tips]) {
      const span = Math.max(...values) - Math.min(...values);
      assert.ok(span > 0.05 && span < 0.33, 'vertical travel ' + span);
    }
    m.dispose();
  }
});

function stageView(width, height) {
  const scene = new T.Scene();
  const world = Object.assign(Object.create(World.prototype), {
    gpu: { setSize() {} },
    cam: new T.PerspectiveCamera(19.8, 1, 0.1, 160),
    backdrop: scenery(scene),
  });
  world.resize(width, height);
  const ray = new T.Raycaster();
  function sample(x, y) {
    ray.setFromCamera(new T.Vector2(2 * x - 1, 1 - 2 * y), world.cam);
    const hits = ray.intersectObject(world.backdrop, false);
    assert.ok(hits.length, `Missing stage at ${x}, ${y} on ${width} × ${height}`);
    // A ray through a shared triangle edge may hit both faces at the same point.
    assert.ok(hits.every((hit) => hit.distance - hits[0].distance < 1e-5));
    return hits[0].uv;
  }
  return { world, scene, sample };
}

const sizes = [
  [1704, 1208],
  [1200, 592],
  [844, 390],
  [960, 400],
  [1280, 720],
  [1024, 750],
];

test('整幅场景使用单张不透明网格，地面避开原画下角的遮挡物', () => {
  const { world, scene } = stageView(1280, 720);
  assert.equal(scene.children.length, 1);
  assert.equal(world.backdrop.material.transparent, false);
  const { uv, color } = world.backdrop.geometry.attributes;
  assert.equal(color, undefined);
  for (const stage of [0, 1, 2]) {
    mapStage(world.backdrop, world.cam.aspect, stage);
    for (let i = 0; i < uv.count; i++) {
      const x = uv.getX(i),
        y = uv.getY(i);
      if (y < 0.3) assert.ok(x > 0.09 && x < 0.91);
      if (stage !== 0) assert.ok(y > 0.18);
      // Only the first painting has clear paving between the two banks of leaves.
      if (stage === 0 && y < 0.18) {
        assert.ok(y >= 0.079 && x > 0.116 && x < 0.884);
        if (y < 0.12) assert.ok(x > 0.15 && x < 0.85);
      }
    }
  }
});

test('场景按原始图片行序上传，天空、地平线和地面纹章从上到下排列', () => {
  const map = stageTexture(new T.Texture());
  assert.equal(map.flipY, false);
  for (const [w, h] of sizes) {
    const { world, sample } = stageView(w, h);
    world.camera(0, 0, 1.152);
    const row = (y) => sample(0.5, y).applyMatrix3(map.matrix).y;
    const original = world.backdrop.geometry.attributes.uv.array.slice();
    for (const stage of [0, 1, 2, 0]) {
      mapStage(world.backdrop, world.cam.aspect, stage);
      assert.ok(row(0.03) < 0.1);
      assert.ok(Math.abs(row(0.38) - (stage === 0 ? 0.41 : 0.39)) < 0.01);
      assert.ok(Math.abs(row(0.61) - (stage === 0 ? 0.67 : 0.6)) < 0.02);
      assert.ok(row(0.98) > 0.76);
      assert.ok(row(0.98) - row(0.88) > 0.028);
    }
    assert.deepEqual(world.backdrop.geometry.attributes.uv.array, original);
  }
});

test('落日回廊太阳外圈居中，宽屏和窄屏都保留原画比例和上下弧线', () => {
  // Locate the painted outer rim by intersecting the projected mesh, using the
  // original image coordinates instead of the new UV remapping formula.
  function locate(sample, target) {
    let low = 0,
      high = 1;
    for (let i = 0; i < 13; i++) {
      const mid = (low + high) / 2;
      if (sample(mid) < target) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  }
  for (const [w, h] of sizes) {
    const { world, sample } = stageView(w, h);
    world.camera(0, 0, 1.152);
    const row = (y) => 1 - sample(0.5, y).y;
    const top = locate(row, 0.49),
      center = locate(row, 0.62),
      bottom = locate(row, 0.75);
    const col = (x) => sample(x, center).x;
    const left = locate(col, 0.31),
      right = locate(col, 0.79);
    assert.ok(Math.abs((left + right) / 2 - 0.5) < 0.005);
    assert.ok(center > 0.54 && center < 0.57 && bottom < 0.7);
    assert.ok(Math.abs((top + bottom) / 2 - center) < 0.002);
    const ratio = ((right - left) * w) / ((bottom - top) * h);
    const paintedRatio = (0.48 * 1672) / (0.26 * 941);
    assert.ok(Math.abs(ratio / paintedRatio - 1) < 0.02);
  }
});

test('镜头平移和升降时，墙脚两侧始终采样原画的相邻像素，没有重叠或跳行', () => {
  for (const [w, h] of sizes) {
    const { world, sample } = stageView(w, h);
    const { position, uv } = world.backdrop.geometry.attributes;
    let edge = -1;
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(uv.getY(i) - 0.63) < 1e-6) {
        edge = i;
        break;
      }
    }
    assert.ok(edge >= 0);
    const wallFoot = new T.Vector3().fromBufferAttribute(position, edge);
    for (const x of [-1.52, 0, 1.52]) {
      for (const y of [-0.53, 0, 0.88]) {
        for (const zoom of [1.042, 1.152, 1.27]) {
          world.camera(x, y, zoom);
          const line = (1 - wallFoot.clone().project(world.cam).y) / 2;
          for (const u of [0.03, 0.25, 0.5, 0.75, 0.97]) {
            const above = sample(u, line - 0.0001);
            const below = sample(u, line + 0.0001);
            assert.ok(above.y > 0.63 && below.y < 0.63);
            assert.ok((above.y - below.y) * 941 < 1);
            assert.ok(Math.abs(above.x - below.x) * 1672 < 1);
          }
        }
      }
    }
  }
});

test('手机宽屏与窄屏在边界、跳跃、震屏和拉近镜头时，场景覆盖四角', () => {
  for (const [w, h] of sizes) {
    const { world, sample } = stageView(w, h);
    for (const x of [-1.52, 1.52]) {
      for (const y of [-0.53, 0.88]) {
        for (const zoom of [1.042, 1.27]) {
          world.camera(x, y, zoom);
          for (const u of [0, 1]) {
            sample(u, 0);
            sample(u, 0.46);
            sample(u, 1);
          }
        }
      }
    }
  }
});
