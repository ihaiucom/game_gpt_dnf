import * as T from 'three/webgpu';
import {
  int,
  attribute,
  positionGeometry,
  uniform,
  uniformArray,
  varying,
  vec3,
  vec4,
  sin as wave,
  cos as cosine,
} from 'three/tsl';
import { clamp } from './combat.js';
import { metalwork } from './ornament.js';

const { sin, cos, PI } = Math,
  tau = 2 * PI;
const dark = 0x10081e,
  ember = 0xff4b13,
  amethyst = 0x5631ce,
  ice = 0x49eaff;

function surface(coords, colors, indices, animated = false) {
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  for (const [name, data, size] of [
    ['position', coords, 3],
    ['color', colors, 4],
  ]) {
    const a = new T.Float32BufferAttribute(data, size);
    g.setAttribute(name, a);
  }
  const mat = new T.MeshBasicNodeMaterial({
    vertexColors: !animated,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  mat.forceSinglePass = true;
  const o = new T.Mesh(g, mat);
  o.frustumCulled = false;
  return o;
}
// One uneven pool with a thin cooling rim and detached droplets.
// Its material fades independently of the active damage warning.
function stain() {
  const coords = [],
    colors = [],
    idx = [];
  function point(x, z, tint, a) {
    const i = coords.length / 3;
    coords.push(x, 0, z);
    colors.push(...new T.Color(tint).toArray(), a);
    return i;
  }
  for (let i = 0; i <= 192; i++) {
    const a = (tau * i) / 192;
    const uneven =
      0.76 +
      0.079 * sin(7 * a) +
      0.086 * sin(13 * a + 2.4) +
      0.053 * sin(a * 32) +
      0.038 * sin(a * 51) +
      0.26 * (0.5 + 0.5 * cos(a * 21)) ** 12;
    for (const [j, [r, tint, alpha]] of [
      [0, dark, 0.69],
      [0.53, 0x200e32, 0.93],
      [0.81, dark, 1],
      [0.87, 0xa21236, 0.95],
      [0.886, 0xff7842, 0.9],
      [0.91, dark, 0.94],
      [1, dark, 0],
    ].entries()) {
      const k = point(uneven * r * cos(a), uneven * r * sin(a), tint, alpha);
      if (i && j) idx.push(k - 8, k - 7, k, k, k - 1, k - 8);
    }
  }
  for (let j = 0; j < 98; j++) {
    const a = j * 2.4,
      r = 0.77 + 0.38 * (0.5 + 0.5 * sin(j * 31));
    const w = 0.01 + 0.061 * (0.5 + 0.5 * sin(j * 13)) ** 4;
    const k = point(cos(a) * r, sin(a) * r, j % 5 ? dark : ember, 0.94);
    for (let i = 0; i <= 9; i++) {
      const u = (tau * i) / 9,
        l = cos(u) * w * (1.34 + 0.69 * sin(j)),
        d = sin(u) * w * 0.73;
      const id = point((r + l) * cos(a) - d * sin(a), (r + l) * sin(a) + d * cos(a), dark, 0.4);
      if (i) idx.push(k, id - 1, id);
    }
  }
  const o = surface(coords, colors, idx);
  o.renderOrder = 1;
  o.visible = false;
  return o;
}

const strips = 4,
  steps = 72;
const band = [
  [-0.64, 0, 0],
  [-0.47, 0, 0.51],
  [-0.24, 1, 0.74],
  [-0.097, 2, 0.9],
  [0, 3, 1],
  [0.047, 3, 1],
  [0.121, 2, 0.74],
  [0.21, 1, 0],
  [0.3, 1, 0],
  [0.332, 2, 0.9],
  [0.38, 2, 0],
];
const tints = [
  [0x110836, amethyst, ice, 0xe9ffff],
  [0x3a0025, 0xf52118, 0xff8d13, 0xfff58d],
  [0x040712, 0x2a102a, 0xd51c31, 0xffb05c],
].map((row) => row.map((c) => new T.Color(c)));
function helix() {
  const idx = [],
    n = band.length;
  for (let i = 0; i < strips; i++)
    for (let j = 1; j <= steps; j++)
      for (let k = 1; k < n; k++) {
        const p = (i * (steps + 1) + j) * n + k;
        idx.push(p - n - 1, p - n, p, p, p - 1, p - n - 1);
      }
  const coords = [],
    paint = [];
  for (let i = 0; i < strips; i++) {
    for (let j = 0; j <= steps; j++) {
      const u = j / steps,
        sweep = Math.max(0, sin(u * PI)) ** 0.68;
      for (const [d, c, alpha] of band) {
        coords.push(u, i, d);
        paint.push(c, sweep, alpha * (i % 2 ? 0.66 : 0.96) * sweep, u ** 1.44);
      }
    }
  }
  const o = surface(coords, paint, idx, true);
  const curve = uniform(new T.Vector4()),
    shape = uniform(new T.Vector4());
  const palette = uniformArray(tints[0], 'color');
  const p = positionGeometry,
    tone = attribute('color', 'vec4');
  const q = curve.x,
    power = curve.y;
  const theta = p.y
    .mul(tau / strips)
    .add(curve.z)
    .add(p.x.mul(curve.w));
  const rough = wave(theta.mul(8).add(q.mul(23)))
    .mul(0.078)
    .add(wave(theta.mul(17).sub(q.mul(13))).mul(0.038))
    .mul(shape.x);
  const r = p.x
    .mul(shape.z)
    .add(shape.y)
    .mul(wave(theta.mul(3)).mul(0.07).add(rough.mul(0.36)).add(1));
  const y = tone.w
    .mul(shape.w)
    .add(wave(theta.mul(2.12)).mul(0.23))
    .add(rough)
    .add(0.09);
  const w = tone.y.mul(wave(theta.mul(3.15).add(p.y)).mul(0.27).add(power.mul(0.26)).add(0.58)).mul(p.z);
  const radius = r.add(w.mul(0.71));
  o.material.positionNode = vec3(
    radius.mul(cosine(theta)),
    y.add(w.mul(rough.add(1.18))).max(0.05),
    radius.mul(wave(theta)).mul(0.89),
  );
  o.material.colorNode = varying(vec4(palette.element(int(tone.x)), power.mul(tone.z)));
  o.curve = curve.value;
  o.shape = shape.value;
  o.palette = palette;
  o.renderOrder = 36;
  o.visible = false;
  return o;
}
function twirl(o, dt) {
  const q = clamp((o.age += dt) / o.life);
  if (q === 1) {
    o.visible = false;
    return;
  }
  const spin = o.variant === 0,
    power = clamp(q * 9) * clamp((1 - q) * 3);
  const radius = o.r * (0.56 + 0.44 * power);
  o.palette.array = tints[o.variant];
  o.curve.set(q, power, q * (spin ? 14 : 7), spin ? 4.73 : 3.1);
  o.shape.set(
    spin ? 0.48 : 1,
    radius * (spin ? 0.97 : 0.54),
    radius * (spin ? -0.56 : 0.34),
    power * (spin ? 2.44 : o.variant === 1 ? 3.44 : 2.28),
  );
}
function mote(parent) {
  return metalwork(
    parent,
    ({ gem }) => {
      gem(0x1148ab, 0, 0.01, 0, 0.086, 0.48, 0.044);
      gem(ice, 0, 0.047, 0.016, 0.066, 0.479, 0.026);
      gem(0xf5ffff, 0, 0.089, 0.033, 0.024, 0.389, 0.016);
      gem(0xffca74, 0, -0.197, 0, 0.162, 0.052, 0.052);
      gem(0xfff4c6, 0, -0.334, 0, 0.037, 0.27, 0.039);
    },
    true,
  );
}

export class Spellcraft {
  constructor(scene) {
    const first = stain();
    this.pool = Array.from({ length: 13 }, (_, i) => {
      const o = i ? new T.Mesh(first.geometry, first.material.clone()) : first;
      o.frustumCulled = false;
      o.renderOrder = first.renderOrder;
      scene.add(o);
      return o;
    });
    this.swirls = Array.from({ length: 3 }, () => {
      const o = helix();
      scene.add(o);
      return o;
    });
    this.seal = metalwork(
      scene,
      ({ gem, ring }) => {
        ring(ice, 0.65, 0.014);
        ring(0xccefff, 0.52, 0.009);
        for (let i = 0; i < 12; i++) {
          const a = (i * PI) / 6;
          gem(
            i % 3 ? ice : 0xffe0a2,
            -0.64 * sin(a),
            0.64 * cos(a),
            0,
            i % 3 ? 0.026 : 0.059,
            i % 3 ? 0.061 : 0.17,
            0.029,
            a,
          );
        }
      },
      true,
    );
    this.seal.rotation.x = -PI / 2;
    this.swords = Array.from({ length: 3 }, () => mote(scene));
    this.mark = mote(scene);
    this.meteors = Array.from({ length: 8 }, () =>
      metalwork(
        scene,
        ({ gem, ring }) => {
          gem(0xff7023, 0, 0.03, 0, 0.215, 0.46, 0.214);
          gem(0xffdb83, 0, -0.056, 0.014, 0.167, 0.52, 0.167);
          for (let i = 0; i < 6; i++) {
            const a = (i * PI) / 3;
            gem(
              i % 2 ? 0xff5721 : 0xffbf65,
              0.21 * cos(a),
              0.48,
              0.21 * sin(a),
              0.045,
              0.56 + 0.27 * cos(i * 4),
              0.045,
            );
          }
          ring(0xffad3a, 0.26, 0.014);
        },
        true,
      ),
    );
    this.clear();
  }
  clear() {
    this.index = 0;
    this.next = 0;
    for (const o of [...this.pool, ...this.swirls, ...this.swords, ...this.meteors, this.seal, this.mark])
      o.visible = false;
  }
  swirl(type, p, r, life) {
    const o = this.swirls[this.next++ % this.swirls.length];
    Object.assign(o, { visible: true, age: 0, life, r, variant: type });
    o.position.set(p.x, 0, p.z);
  }
  stain(p, life, size) {
    const o = this.pool[this.index++ % this.pool.length];
    o.visible = true;
    o.age = 0;
    o.life = life;
    o.radius = size;
    o.position.set(p.x, 0.003, p.z);
    o.rotation.y = this.index * 2.41;
  }
  event(type, p) {
    if (type === 'swing') {
      if (p.name === 'spin' && !p.i) this.swirl(0, p, 3.41, 1.37);
      if (p.name === 'quake' && !p.i) {
        this.swirl(1, p, 2.21, 0.62);
        this.stain(p, 2.3, 2.61);
      }
      if (p.name === 'ult' && p.last) this.swirl(1, p, 3.65, 0.74);
    }
    if (type === 'impact' && p.owner.boss) {
      if (p.pattern !== 'rush') this.stain(p, 6.7, p.rx * 1.16);
      if (p.pattern === 'nova' || p.pattern === 'crash') this.swirl(2, p, p.rx, 0.79);
    }
    if (type === 'rage') {
      this.swirl(2, p, 4.71, 1.12);
      this.stain(p, 8.91, 5.47);
    }
  }
  draw(game, dt) {
    const h = game.hero,
      t = game.motionTime;
    for (const o of this.pool)
      if (o.visible) {
        o.age += dt;
        o.material.opacity = 0.91 * clamp((o.life - o.age) * 0.67);
        o.scale.setScalar(o.radius * (1 - (1 - clamp(o.age / 0.33)) ** 3));
        if (o.age > o.life) o.visible = false;
      }
    for (const o of this.swirls)
      if (o.visible) {
        if (!o.variant && h.act?.name === 'spin') o.position.set(h.x, 0, h.z);
        if (!o.variant && h.act?.name !== 'spin') o.age = Math.max(o.age, o.life - 0.26);
        twirl(o, dt);
      }
    this.mark.visible = this.seal.visible = !!h.anchor;
    if (h.anchor) {
      const a = h.anchor;
      this.seal.position.set(a.x, 0.045, a.z);
      this.seal.rotation.z = t * 3.7;
      this.mark.position.set(a.x, 0.68 + 0.12 * cos(t * 8), a.z);
      this.mark.rotation.set(0, t * 5, PI);
    }
    this.swords.forEach((s, i) => {
      const q = clamp((h.energy - i * 30 - 20) / 20);
      s.visible = q > 0 && h.act?.name !== 'ult';
      if (!s.visible) return;
      const angle = i * 0.41 - 0.49;
      const spin = h.act?.name === 'spin';
      const a = (i * tau) / 3 + t * 9.74;
      s.position.set(
        h.x + h.face * (spin ? 1.75 * cos(a) : -1.08 + 0.19 * i),
        h.y + 1.39 + 0.37 * i + 0.102 * sin(4.2 * t + 1.7 * i),
        h.z + (spin ? 1.75 * sin(a) : -0.29 - 0.12 * i),
      );
      s.rotation.set(0.23 * cos(t + i), t * 1.6, spin ? 1.7 : h.face * (0.68 - angle + 0.091 * sin(t * 3 + i)));
      s.scale.setScalar(q * (spin ? 0.97 : 0.62));
    });
    let count = 0;
    for (const b of game.areas) {
      if (b.pattern !== 'meteor' || count >= this.meteors.length) continue;
      const o = this.meteors[count++];
      const u = clamp(b.left / 0.61);
      o.visible = u < 1;
      o.position.set(b.x + 0.43 * u, 0.17 + 4.36 * (1 - (1 - u) ** 2), b.z);
      o.rotation.set(0.14, t * 4.86, -0.095);
      o.scale.setScalar(clamp((1 - u) * 4) * 1.28);
    }
    for (; count < this.meteors.length; count++) this.meteors[count].visible = false;
  }
}
