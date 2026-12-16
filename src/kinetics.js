import * as T from 'three/webgpu';
import { clamp } from './combat.js';
const rand = (l, h) => l + Math.random() * (h - l),
  tau = Math.PI * 2;
const colors = [
  ['#251588', '#0655fb', '#18ddff', '#e7ffff'],
  ['#45108d', '#8242ff', '#4de6ff', '#fcfaff'],
  ['#922451', '#ff6128', '#ffd74b', '#fffce2'],
  ['#620124', '#ef163d', '#ff782e', '#fff9c1'],
].map((set) => set.map((c) => new T.Color(c)));
// Across a slash: indigo shadow, luminous core, fine fringe, and isolated filaments.
const cross = [
  [-1.18, 0, 0],
  [-0.67, 0, 0.42],
  [-0.43, 1, 0.76],
  [-0.19, 2, 0.89],
  [-0.057, 3, 1],
  [0.018, 3, 1],
  [0.06, 2, 0.86],
  [0.24, 1, 0.11],
  [0.34, 1, 0],
  [0.376, 2, 0],
  [0.39, 2, 0.95],
  [0.43, 3, 0.66],
  [0.46, 2, 0],
  [0.59, 2, 0],
  [0.611, 2, 0.71],
  [0.652, 2, 0],
];
const segments = 48,
  verts = (segments + 1) * cross.length;
function ribbon() {
  const geo = new T.BufferGeometry(),
    index = [];
  for (let i = 1; i <= segments; i++)
    for (let j = 1; j < cross.length; j++) {
      const q = i * cross.length + j,
        p = q - cross.length;
      index.push(p - 1, p, q, q, q - 1, p - 1);
    }
  geo.setIndex(index);
  for (const [name, width] of [
    ['position', 3],
    ['color', 4],
  ])
    geo.setAttribute(
      name,
      new T.BufferAttribute(new Float32Array(width * verts), width).setUsage(T.DynamicDrawUsage),
    );
  const mat = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  mat.forceSinglePass = true;
  const r = new T.Mesh(geo, mat);
  r.frustumCulled = false;
  r.renderOrder = 40;
  r.visible = false;
  return r;
}
function paintRibbon(r, q) {
  const a = r.strike,
    n = a.name,
    spin = n === 'spin',
    rise = n === 'rise',
    reverse = n === 'cut2' || (n === 'cut3' && a.i === 1);
  const up = rise || reverse,
    enemy = n === 'cleave',
    wide = n === 'cut4';
  const palette = colors[enemy ? 3 : wide ? 2 : spin || n === 'cut3' ? 1 : 0];
  const width = (wide ? 1.11 : rise ? 1.06 : spin ? 0.95 : 0.745) * (1 - q * 0.44);
  const easing = 1 - (1 - q) ** 3;
  const length = (spin ? 3.84 : rise ? 3.66 : 3.23) * (1 - 0.7 * q * q);
  const head = spin ? a.i * 2.132 + q * 4.15 : 1.93 * easing + 0.095;
  const radius =
    (enemy ? a.rx * 1.04 : spin ? 3.39 : wide ? 2.49 : rise ? 2.4 : 2.17) * (0.87 + 0.18 * easing) * r.offset;
  const { position, color } = r.geometry.attributes;
  let k = 0;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments,
      alpha = Math.sin(u * Math.PI) ** 0.46,
      ang = head - (1 - u) * length + r.phase;
    const waviness = 0.061 * Math.sin(ang * 8 + q * 21) + 0.033 * Math.sin(ang * 18 - q * 13);
    const gap = width * alpha * (0.4 + 0.75 * u + waviness),
      c = Math.cos(ang),
      s = Math.sin(ang);
    for (const [j, [dist, tint, opacity]] of cross.entries()) {
      const rad = radius + gap * (dist + (j >= 9 ? 0.92 * waviness : j < 3 ? 0.62 * waviness : 0));
      const dx = c * rad,
        side = s * rad;
      let y = spin
        ? 0.91 + 0.47 * Math.sin(ang + a.i * 1.2) + r.phase * 0.082
        : rise
          ? 1.5 + side * 0.91
          : wide
            ? 1.45 - side * 0.67
            : up
              ? 1.273 + side * 0.42
              : 1.16 - side * 0.32;
      const z = spin ? side * 0.87 : rise ? 0.285 * side : wide ? 0.39 * side : up ? -0.71 * side : 0.81 * side;
      position.setXYZ(k, (dx + (spin ? 0 : 0.16)) * a.face, Math.max(0.04, y), z);
      const col = palette[tint];
      const flicker = j > 8 ? 0.69 + 0.31 * Math.sin(ang * 12 + j + q * 32) : 1;
      color.setXYZW(k++, col.r, col.g, col.b, clamp(1.23 * alpha * opacity * (1 - q * q) * flicker));
    }
  }
  position.needsUpdate = color.needsUpdate = true;
}
// All bursts share two instanced draws. Stones rotate, fall, bounce once and shrink.
// The ground cracks are flattened shards and follow the actual ground plane.
export class Kinetics {
  constructor(scene) {
    this.ribbons = Array.from({ length: 8 }, () => ribbon());
    this.next = 0;
    const geo = new T.DodecahedronGeometry(1),
      mat = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.95 });
    this.stones = new T.InstancedMesh(geo, mat, 140);
    this.cracks = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 270);
    this.cracks.renderOrder = 2;
    this.transform = new T.Object3D();
    this.paint = new T.Color();
    for (const m of [this.stones, this.cracks]) {
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.count = 0;
      m.setColorAt(0, this.paint);
    }
    scene.add(this.stones, this.cracks, ...this.ribbons);
    this.clear();
  }
  clear() {
    this.fragments = [];
    this.faults = [];
    this.stones.count = this.cracks.count = 0;
    for (const r of this.ribbons) r.visible = false;
  }
  slash(p, phase = 0, offset = 1) {
    const r = this.ribbons[this.next++ % this.ribbons.length];
    r.visible = true;
    r.age = 0;
    r.strike = p;
    r.phase = phase;
    r.offset = offset;
    r.life = p.name === 'spin' ? 0.243 : p.name === 'cut4' || p.name === 'rise' ? 0.353 : 0.242;
    r.position.set(p.x, p.y, p.z);
  }
  erupt(p, scale, flaming) {
    const count = flaming ? 43 : Math.round(9 + scale * 8);
    for (let j = 0; j < count; j++) {
      const angle = rand(0, tau),
        speed = rand(1.2, 5.63) * scale;
      this.fragments.push({
        x: p.x,
        y: 0.074,
        z: p.z,
        vx: Math.cos(angle) * speed,
        vy: rand(1.6, 6.66) * Math.sqrt(scale),
        vz: Math.sin(angle) * speed * 0.78,
        spin: rand(-15, 15),
        size: rand(0.027, 0.135) * Math.sqrt(scale),
        t: 0,
        life: rand(0.46, 0.92),
        tone: j % 5 === 0 && flaming ? 0xff6724 : j % 2 ? 0x352c3a : 0x594536,
      });
    }
    this.fragments = this.fragments.slice(-this.stones.instanceMatrix.count);
    const spokes = flaming ? 15 : 8;
    for (let j = 0; j < spokes; j++) {
      const a = (tau * j) / spokes + rand(-0.17, 0.17);
      let x = p.x,
        z = p.z;
      for (let i = 0; i < 5; i++) {
        const b = a + rand(-0.61, 0.61),
          len = rand(0.185, 0.55) * scale;
        const dx = len * Math.cos(b),
          dz = len * Math.sin(b);
        this.faults.push({
          x: x + dx * 0.5,
          z: z + dz * 0.5,
          angle: b,
          len,
          width: (5 - i) * 0.018 * scale,
          t: -i * 0.016,
          flaming,
        });
        x += dx;
        z += dz;
      }
    }
    this.faults = this.faults.slice(-135);
  }
  event(type, p) {
    if (type === 'swing') {
      if (p.name === 'return') {
        this.slash({ ...p, name: 'cut2' });
        this.slash({ ...p, name: 'cut3' }, 0.26, 0.87);
      }
      if (p.name === 'spin') {
        this.slash(p);
        this.slash(p, Math.PI, 0.83);
      } else if (p.name === 'quake' && p.i === 0) this.erupt(p, 1.46, true);
      else if (p.name === 'ult' && p.last) this.erupt(p, 1.64, true);
      else if (p.name.startsWith('cut') || p.name === 'rise' || p.name === 'air') this.slash(p);
    }
    if (type === 'beat' && (p.breaks || p.name === 'cut4' || p.name === 'rise' || (p.kill && p.boss)))
      this.erupt(p, p.breaks ? 1.26 : 0.87, false);
    if (type === 'impact' && p.pattern === 'cleave')
      this.slash({
        x: p.x - p.owner.face * p.rx * 0.42,
        z: p.z,
        y: 0,
        face: p.owner.face,
        name: p.pattern,
        rx: p.rx,
      });
    if (type === 'rage') this.erupt(p, 2.42, true);
    if (type === 'impact' && p.pattern === 'crash') this.erupt(p, p.rx > 2 ? 1.61 : 0.76, true);
    if (type === 'impact' && p.pattern === 'nova') this.erupt(p, 1.93, true);
  }
  draw(dt) {
    for (const r of this.ribbons)
      if (r.visible) {
        r.age += dt;
        if (r.age >= r.life) r.visible = false;
        else paintRibbon(r, r.age / r.life);
      }
    const o = this.transform,
      rocks = this.stones,
      cracks = this.cracks;
    rocks.count = 0;
    cracks.count = 0;
    for (const f of this.fragments) {
      f.t += dt;
      f.vy -= 21 * dt;
      f.x += dt * f.vx;
      f.y += dt * f.vy;
      f.z += dt * f.vz;
      if (f.y < 0.018) {
        f.y = 0.018;
        f.vy = Math.abs(f.vy) * 0.28;
        f.vx *= 0.41;
        f.vz *= 0.41;
        f.spin *= 0.52;
      }
      const size = f.size * clamp((f.life - f.t) * 6);
      o.scale.set(size, size * 0.53, size * 0.78);
      o.position.set(f.x, f.y, f.z);
      o.rotation.set(f.t * f.spin, 1 + f.spin, f.spin * f.t * 0.79);
      o.updateMatrix();
      rocks.setMatrixAt(rocks.count, o.matrix);
      rocks.setColorAt(rocks.count++, this.paint.set(f.tone));
    }
    for (const f of this.faults) {
      f.t += dt;
      if (f.t <= 0) continue;
      const opacity = clamp((1 - f.t) * 2.2),
        w = f.width * opacity;
      o.position.set(f.x, 0.009, f.z);
      o.rotation.set(0, -f.angle, 0);
      o.scale.set(f.len * 0.84, 0.003, w);
      o.updateMatrix();
      cracks.setMatrixAt(cracks.count, o.matrix);
      cracks.setColorAt(cracks.count++, this.paint.set(0x2a1922));
      if (f.flaming) {
        o.position.y = 0.015;
        o.scale.set(f.len * 0.738, 0.004, w * 0.45);
        o.updateMatrix();
        cracks.setMatrixAt(cracks.count, o.matrix);
        cracks.setColorAt(cracks.count++, this.paint.set(0xff861e).multiplyScalar(opacity * 1.7));
      }
    }
    this.fragments = this.fragments.filter((f) => f.t < f.life);
    this.faults = this.faults.filter((f) => f.t < 1);
    for (const m of [rocks, cracks]) {
      m.visible = !!m.count;
      if (m.visible) {
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor.needsUpdate = true;
      }
    }
  }
}
