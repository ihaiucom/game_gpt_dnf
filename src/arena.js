import * as T from 'three/webgpu';
import { attribute, positionGeometry, uniform, vec3, sin as wave, cos as cosine } from 'three/tsl';
import { metalwork, disposeGroup } from './ornament.js';
import { clamp } from './combat.js';
const { sin, cos, PI } = Math,
  tau = PI * 2;
const brass = 0xc18441,
  edge = 0xffd88c,
  iron = 0x281d29,
  blue = 0x73ecff,
  ruby = 0xff441e;
const dummy = new T.Object3D(),
  paint = new T.Color();
function instances(root, geo, mat, n) {
  const o = new T.InstancedMesh(geo, mat, n);
  o.frustumCulled = false;
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);
  o.setColorAt(0, paint);
  o.count = 0;
  root.add(o);
  return o;
}
function stamp(mesh, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
  if (mesh.count >= mesh.instanceMatrix.count) return;
  dummy.position.set(x, y, z);
  dummy.scale.set(w, h, d);
  dummy.rotation.set(rx, ry, rz);
  dummy.updateMatrix();
  mesh.setMatrixAt(mesh.count, dummy.matrix);
  mesh.setColorAt(mesh.count++, paint.set(c));
}
function wash(root, soft, x, y, z, w, h, color, alpha, floor = false) {
  const m = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({
      map: soft,
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      opacity: alpha * 0.49,
    }),
  );
  m.rotation.x = floor ? -PI / 2 : -0.36;
  m.position.set(x, y, z);
  m.scale.set(w, h, 1);
  m.renderOrder = 2;
  root.add(m);
  return m;
}
// The mesh and per-vertex parameters stay on the GPU. Only the simulation
// clock, impact force and boss rage change from frame to frame.
function movingSurface(root, coords, colors, indices, deform, params, fire = false) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, fire ? 4 : 3));
  if (params) g.setAttribute('motion', new T.Float32BufferAttribute(params, 4));
  g.setIndex(indices);
  const mat = new T.MeshBasicNodeMaterial({ vertexColors: true, side: T.DoubleSide });
  const clock = uniform(new T.Vector3());
  mat.positionNode = deform(positionGeometry, clock.x, clock.y, clock.z);
  const m = new T.Mesh(g, mat);
  if (fire) {
    mat.transparent = mat.forceSinglePass = true;
    mat.depthWrite = false;
    mat.blending = T.AdditiveBlending;
    mat.opacity = 0.59;
    m.renderOrder = 6;
  }
  m.frustumCulled = false;
  root.add(m);
  return (t, force, rage) => clock.value.set(t, force, rage);
}
// Each blade bends around its anchored root. A moving gust crosses the two banks.
function meadow(root, random) {
  const points = [],
    rgb = [],
    idx = [],
    params = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 670; i++) {
      const x = side * (2.6 + random() * 7.8);
      const z = -5.74 + random() * 0.96;
      const density = clamp((Math.abs(x) - 2.6) * 0.41) * clamp((10.4 - Math.abs(x)) * 0.67);
      const tall =
        (0.08 + 0.66 * random() ** 1.55) * density * (0.78 + 0.3 * sin(x * 4.2) + 0.15 * sin(z * 25 + x));
      const w = 0.012 + random() * 0.031;
      const bend = (random() - 0.5) * 0.9;
      const first = points.length / 3;
      const seed = random();
      const base = new T.Color(0x452330);
      const tip = new T.Color(seed < 0.4 ? 0xd37623 : seed < 0.8 ? 0xffb233 : 0xffec94);
      for (let j = 0; j < 5; j++) {
        const f = j < 2 ? 0 : j < 4 ? 0.57 : 1;
        points.push(x + (j === 4 ? 0 : w * (j % 2 ? 1 : -1)), f * tall, z + f * 0.08);
        params.push(x, z, bend, j < 2 ? 0 : j < 4 ? 0.22 / 0.57 : 1);
        rgb.push(
          ...base
            .clone()
            .lerp(tip, f * f)
            .toArray(),
        );
      }
      idx.push(first, first + 1, first + 2, first + 2, first + 1, first + 3, first + 2, first + 3, first + 4);
    }
  return movingSurface(
    root,
    points,
    rgb,
    idx,
    (p, t, force) => {
      const blade = attribute('motion', 'vec4');
      const gust = wave(t.mul(3.4).sub(blade.x.mul(1.68)).add(blade.y))
        .mul(0.25)
        .add(wave(t.mul(6).sub(blade.x.mul(3.4))).mul(0.11))
        .add(force.mul(0.32))
        .add(0.18)
        .add(blade.z);
      const height = blade.w.greaterThan(0.95).select(p.y.mul(gust.abs().min(1).mul(-0.3).add(1)), p.y);
      return vec3(p.x.add(p.y.mul(blade.w).mul(gust)), height, p.z);
    },
    params,
  );
}
function pennant(root, x, side) {
  const coords = [],
    rgb = [],
    idx = [];
  const nx = 42,
    ny = 24;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= ny; j++) {
      const u = i / nx,
        v = j / ny,
        k = coords.length / 3;
      const motif = Math.abs(u - 0.31) * 1.72 + Math.abs(v - 0.5);
      const trim = j === 1 || j === ny - 1 || i === 2 || Math.abs(motif - 0.268) < 0.028 || motif < 0.13;
      const c = new T.Color(trim ? 0xdb9945 : j === 0 || j === ny ? 0x53162a : 0x8d2022);
      coords.push(u, v, u - (1 - Math.abs(v - 0.5) * 2) * u ** 5 * 0.29);
      rgb.push(...c.multiplyScalar(0.7 + 0.29 * cos(14 * u + v * 3)).toArray());
      if (i && j) idx.push(k - ny - 2, k - 1, k, k, k - ny - 1, k - ny - 2);
    }
  return movingSurface(root, coords, rgb, idx, (p, t, force) => {
    const u = p.x,
      v = p.y;
    const a = t.mul(5.4).sub(u.mul(10)).add(v.mul(1.5)).add(x);
    const lift = wave(a)
      .mul(0.176)
      .add(force.mul(0.17))
      .add(wave(t.mul(2)).mul(0.1))
      .sub(0.29);
    const fold = wave(a.add(1.55))
      .mul(0.38)
      .add(cosine(a.mul(2)).mul(0.131))
      .add(side * 0.18);
    return vec3(
      p.z.mul(wave(t.mul(2).add(x)).mul(0.12).add(1.72)).add(x),
      u.mul(lift).add(2.99).sub(v.mul(0.96)),
      u.mul(fold).sub(5.39),
    );
  });
}
// Layered, tapered plumes with a hot base, translucent sides and a curling tip.
function firelight(root, vents) {
  const idx = [],
    cols = [],
    points = [],
    params = [];
  for (const { x, z, y, r } of vents) {
    for (let k = 0; k < 7; k++) {
      const phi = k * 2.4 + x;
      const dx = 0.305 * sin(phi) * r,
        dz = 0.23 * cos(phi) * r;
      const warm = new T.Color(k % 3 ? 0xff4a0c : 0xffb32c);
      const tip = new T.Color(0xd30f04);
      for (let i = 0; i <= 12; i++) {
        const u = i / 12,
          first = points.length / 3;
        for (let j = 0; j < 5; j++) {
          const id = first + j;
          const c = warm.clone().lerp(tip, Math.sqrt(u));
          points.push(x + dx, y, z + dz);
          params.push(phi, u, k, j - 2);
          cols.push(c.r, c.g, c.b, Math.sin(j * PI * 0.25) * (0.89 - 0.56 * u) * (1 - u ** 4));
          if (i && j) idx.push(id - 6, id - 1, id, id, id - 5, id - 6);
        }
      }
    }
  }
  return movingSurface(
    root,
    points,
    cols,
    idx,
    (p, t, force, rage) => {
      const plume = attribute('motion', 'vec4');
      const phi = plume.x,
        u = plume.y;
      const a = phi.add(t.mul(6.4)).sub(u.mul(8));
      const h = wave(phi.mul(7))
        .mul(0.36)
        .add(0.8)
        .add(wave(t.mul(8).add(phi)).mul(0.21))
        .add(wave(t.mul(13).add(phi.mul(2))).mul(0.14))
        .add(force.mul(0.26))
        .add(rage.mul(0.47));
      const w = u
        .pow(1.3)
        .oneMinus()
        .mul(0.089)
        .mul(
          wave(a)
            .mul(0.34)
            .add(wave(a.mul(2.1)).mul(0.16))
            .add(1),
        );
      const bend = u.mul(
        cosine(a.mul(1.59))
          .mul(0.092)
          .add(wave(a).mul(0.17))
          .add(wave(t.mul(3.4).add(p.z)).mul(0.14)),
      );
      return vec3(
        p.x.add(plume.w.mul(w)).add(bend),
        p.y.add(0.021).add(h.mul(u)),
        p.z.add(u.mul(0.083).mul(wave(a.add(plume.z)))),
      );
    },
    params,
    true,
  );
}
function column({ drum, gem }, x, z, h, c) {
  for (const [y, r, s, depth, tint] of [
    [0.069, 0.505, 0.584, 0.14, iron],
    [0.156, 0.416, 0.479, 0.044, brass],
    [0.203, 0.386, 0.417, 0.072, iron],
    [h * 0.7, 0.268, 0.276, 0.041, brass],
    [h - 0.18, 0.302, 0.269, 0.037, brass],
  ]) {
    drum(tint, x, y, z, r, s, depth, 8);
  }
  for (let i = 0; i < 6; i++) {
    const dx = cos((tau * i) / 6 + 0.43),
      dz = sin((tau * i) / 6 + 0.43);
    gem(brass, x + 0.284 * dx, h * 0.51, z + 0.284 * dz, 0.059, h * 0.306, 0.052);
    gem(c, x + 0.325 * dx, h * 0.58, z + 0.325 * dz, 0.038, h * 0.126, 0.036);
  }
}
function maple() {
  const s = new T.Shape();
  const half = [
    [0, 1],
    [0.17, 0.45],
    [0.49, 0.72],
    [0.34, 0.09],
    [0.9, 0.42],
    [0.72, 0.05],
    [1, -0.02],
    [0.43, -0.33],
    [0.53, -0.55],
    [0.07, -0.43],
    [0.04, -0.98],
  ];
  s.moveTo(...half[0]);
  for (const p of half.slice(1)) s.lineTo(...p);
  for (const [x, y] of half.reverse()) s.lineTo(-x, y);
  return new T.ShapeGeometry(s);
}
function observatory(root, soft, x, size) {
  const axis = new T.Group();
  root.add(axis);
  axis.position.set(x, 1.96 * size + 0.26, -5.23);
  axis.scale.setScalar(size);
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const rad = 1.62 - 0.29 * i;
    rings.push(
      metalwork(
        axis,
        ({ ring, gem }) => {
          ring(i === 1 ? blue : brass, rad, i === 1 ? 0.012 : 0.034);
          ring(i === 1 ? 0x215779 : edge, rad - 0.071, 0.009);
          for (let j = 0; j < 36; j++) {
            const a = (j * tau) / 36;
            gem(
              j % 3 ? edge : blue,
              -sin(a) * rad,
              cos(a) * rad,
              0,
              j % 3 ? 0.014 : 0.052,
              j % 3 ? 0.061 : 0.141,
              0.034,
              a,
            );
          }
        },
        i === 1,
      ),
    );
  }
  const star = metalwork(
    axis,
    ({ gem }) => {
      gem(0xbafaff, 0, 0, 0, 0.221, 0.67, 0.221);
      for (let i = 0; i < 6; i++)
        gem(0x35adff, 0.36 * cos((i * PI) / 3), 0, 0.36 * sin((i * PI) / 3), 0.064, 0.28, 0.062);
    },
    true,
  );
  const halo = wash(axis, soft, 0, 0, 0, 1.4, 1.6, 0x098cff, 0.8);
  wash(root, soft, x, 0.008, -3.74, 1.15 * size, 3.4, 0x1986ff, 0.31, true);
  return (t, force) => {
    axis.position.y = (1.96 + 0.09 * sin(t * 1.7 + x)) * size + 0.26;
    star.rotation.y = t * 0.73;
    halo.material.opacity = 0.23 + 0.069 * sin(t * 1.9) + force * 0.12;
    rings.forEach((r, i) => {
      r.rotation.set(
        0.31 + 0.55 * sin(t * 0.68 + i * 2 + x),
        i ? sin(t * 0.77 + i) * 1.17 : 0,
        t * (i === 1 ? -0.32 : 0.16) + i,
      );
    });
  };
}
function lantern(root, soft, x) {
  const p = new T.Group();
  p.position.set(x, 2.28, -5.38);
  root.add(p);
  metalwork(p, ({ drum, gem }) => {
    drum(iron, 0, -0.15, 0, 0.013, 0.013, 0.31);
    drum(brass, 0, -0.34, 0, 0.087, 0.245, 0.11);
    drum(iron, 0, -0.42, 0, 0.264, 0.205, 0.064);
    drum(brass, 0, -0.81, 0, 0.185, 0.086, 0.096);
    drum(0x9e1419, 0, -1.013, 0, 0.032, 0.058, 0.34);
    for (const s of [-1, 1]) gem(iron, s * 0.15, -0.58, 0.04, 0.025, 0.23, 0.026);
  });
  metalwork(p, ({ drum }) => drum(0xf2c079, 0, -0.595, 0, 0.177, 0.154, 0.34), true);
  const fire = wash(p, soft, 0, -0.58, 0.15, 0.7, 0.77, 0xff6f14, 0.68);
  return (t) => {
    p.rotation.z = 0.21 * sin(2.72 * t + x) + 0.078 * sin(t * 4 + x);
    fire.material.opacity = 0.3 + 0.04 * sin(t * 8 + x);
  };
}

// A single instanced stream carries loose leaves, drops and embers. A second
// carries transient dust and light. The pool is reused on every contact.
export class Arena {
  constructor(scene, n, soft, random = Math.random) {
    this.n = n;
    this.root = new T.Group();
    scene.add(this.root);
    this.motion = [];
    this.reset(random);
    const root = this.root;
    const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
    this.air = instances(
      root,
      n ? new T.OctahedronGeometry() : maple(),
      new T.MeshBasicMaterial({ side: T.DoubleSide }),
      196,
    );
    this.dust = instances(root, new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: soft, ...add }), 216);
    this.dust.renderOrder = 3;
    this.waves = instances(root, new T.RingGeometry(0.96, 1, 48), new T.MeshBasicMaterial(add), 98);
    this.waves.renderOrder = 4;
    if (n === 0) {
      this.motion.push(meadow(root, random));
      for (const side of [-1, 1]) {
        const x = side < 0 ? -7.18 : 5.69;
        // Scale the complete assembly about its foot, keeping the flutter and
        // lantern swing attached while clearing the crest of the distant hills.
        const post = new T.Group();
        post.scale.setScalar(0.78);
        post.position.set(x, 0, -5.39).multiplyScalar(1 - post.scale.x);
        root.add(post);
        metalwork(post, ({ add, drum, gem }) => {
          for (const [y, top, base, h, c] of [
            [0.097, 0.36, 0.47, 0.19, iron],
            [0.21, 0.27, 0.32, 0.08, brass],
            [0.42, 0.16, 0.21, 0.4, iron],
            [1.92, 0.048, 0.092, 2.88, iron],
            [3.15, 0.092, 0.09, 0.13, edge],
            [0.62, 0.129, 0.18, 0.09, brass],
          ])
            drum(c, x, y, -5.39, top, base, h);
          gem(brass, x, 3.44, -5.39, 0.131, 0.27, 0.12);
          add(new T.BoxGeometry(0.98, 0.057, 0.078), brass, x - 0.26 * side, 2.29, -5.39);
        });
        this.motion.push(pennant(post, x, side), lantern(post, soft, x - 0.62 * side));
      }
    } else if (n === 1) {
      for (const s of [-1, 1]) {
        this.motion.push(observatory(root, soft, s * 5.72, 0.525));
        const x = s * 8.05,
          h = 1.79;
        metalwork(root, ({ drum, gem }) => {
          column({ drum, gem }, x, -5.28, h, blue);
          drum(iron, x, h / 2, -5.28, 0.21, 0.36, h, 5);
          drum(brass, x, h, -5.28, 0.32, 0.214, 0.16, 5);
          gem(blue, x, h + 0.36, -5.28, 0.15, 0.38, 0.15);
        });
        wash(root, soft, x, h + 0.37, -5.12, 0.62, 1.01, blue, 0.66);
      }
    } else {
      this.stone = instances(
        root,
        new T.DodecahedronGeometry(),
        new T.MeshStandardMaterial({ flatShading: true, roughness: 0.73 }),
        48,
      );

      this.vents = [];
      for (const s of [-1, 1]) {
        const x = s * 5.85,
          z = -5.36,
          y = 1.38;
        this.vents.push({ x, z, y, r: 1 });
        metalwork(root, ({ drum, gem }) => {
          column({ drum, gem }, x, z, y, ruby);
          drum(iron, x, y * 0.5, z, 0.213, 0.36, y);
          drum(brass, x, y - 0.24, z, 0.36, 0.196, 0.14);
          drum(iron, x, y - 0.08, z, 0.524, 0.36, 0.21);
          drum(brass, x, y, z, 0.526, 0.511, 0.055);
          for (let i = 0; i < 8; i++)
            gem(iron, x + 0.458 * sin((i * PI) / 4), y + 0.059, z + 0.458 * cos((i * PI) / 4), 0.081, 0.35, 0.081);
        });
        wash(root, soft, x, 0.011, z, 1.49, 2.4, ruby, 0.51, true);
        const chain = metalwork(root, ({ add }) => {
          for (let j = 0; j < 17; j++)
            add(
              new T.TorusGeometry(0.096, 0.027, 5, 14).scale(1, 1.74, 1),
              j % 3 ? iron : brass,
              0,
              -j * 0.25,
              0,
              0,
              0,
              j % 2 ? 0.97 : -0.39,
            );
        });
        chain.position.set(s * 7.89, 5.7, -5.24);
        this.motion.push((t) => (chain.rotation.z = s * (0.088 + 0.124 * sin(t * 1.43 + s) + 0.078 * this.rage)));
      }
      this.motion.push(firelight(root, this.vents));
    }
    this.pools = [this.air, this.dust, this.waves, this.stone].filter(Boolean);
  }
  // A revisit reuses the meshes, materials and GPU pipelines. Loose debris,
  // ripples, impacts and actor references never carry into the next battle.
  reset(random = Math.random) {
    const n = this.n;
    this.random = random;
    this.puffs = [];
    this.ripples = [];
    this.force = this.rage = this.t = 0;
    this.lastStep = new WeakMap();
    const groundLeaves = n === 0 ? 73 : 0;
    this.items = Array.from({ length: n === 0 ? 104 : 91 }, (_, i) => ({
      x: random() * 22 - 11,
      z: random() * (n === 0 && i >= groundLeaves ? 1.4 : 9.3) - 5.5,
      y: i < groundLeaves ? 0.019 : random() * 7.6 + 0.021,
      landed: i < groundLeaves,
      phase: random() * tau,
      speed: 0.38 + random() * 0.86,
      size: 0.04 + random() * 0.063,
      vx: 0,
      vy: 0,
      vz: 0,
      color:
        n === 1
          ? 0x6896b1
          : n === 2
            ? i % 4
              ? 0xff7918
              : 0xffd990
            : [0xb93413, 0xe56816, 0xffab19, 0x8e2a15][i % 4],
    }));
  }
  dispose() {
    disposeGroup(this.root);
  }
  ripple(x, z, r) {
    if (this.ripples.length === 48) this.ripples.shift();
    this.ripples.push({ x, z, r, t: 0 });
  }
  blast(x, z, r, speed, spin = false) {
    if (this.n === 1) this.ripple(x, z, r);
    for (const f of this.items) {
      const dx = f.x - x,
        dz = f.z - z,
        d = Math.hypot(dx, dz, f.y * 0.6);
      if (d >= r) continue;
      const power = (speed * (1 - d / r)) / Math.max(0.19, d);
      f.vx += (spin ? -dz - dx * 0.42 : dx) * power;
      f.vz += (spin ? dx - dz * 0.42 : dz) * power;
      f.vy += speed * (0.32 + 0.49 * f.speed) * (1 - d / r);
    }
    const count = Math.ceil(3 + speed * 1.6);
    for (let i = 0; i < count; i++) {
      const a = this.random() * tau,
        v = (0.22 + 0.69 * this.random()) * speed;
      this.puffs.push({
        x,
        z,
        y: 0.047,
        t: 0,
        life: 0.26 + 0.27 * this.random(),
        vx: cos(a) * v,
        vz: sin(a) * v,
        vy: this.random() * 0.34 * speed,
        size: 0.16 + 0.25 * this.random(),
      });
    }
    if (this.puffs.length > 86) this.puffs.splice(0, this.puffs.length - 86);
  }
  event(type, p) {
    if (type === 'swing') {
      const spin = p.name === 'spin';
      const heavy = p.name === 'quake' || (p.name === 'ult' && p.last);
      const radius = heavy ? 5.8 : spin ? 4.5 : 2.5;
      this.force = Math.max(this.force, heavy ? 1.5 : 0.38);
      this.blast(p.x + (spin || heavy ? 0 : p.face), p.z, radius, heavy ? 9 : spin ? 4.4 : 3.7, spin);
    }
    if (type === 'impact' || type === 'rage') {
      this.force = type === 'rage' ? 2 : 1;
      this.blast(p.x, p.z, type === 'rage' ? 9 : p.rx + 1, type === 'rage' ? 11 : 6);
    }
    if (type === 'foot') this.blast(p.x, p.z, 0.96 * p.scale, 1.29 * p.scale);
    if (type === 'dash' || type === 'jump') this.blast(p.x, p.z, 1.53, 3.39);
    if (type === 'land') this.blast(p.x, p.z, 2.16, 2.6 + 2.76 * p.impact);
    if (type === 'beat' && p.weight > 0.7) this.blast(p.x, p.z, 3, 5.6);
  }
  furnace() {
    const t = this.t,
      heat = this.rage;
    for (const { x, z, y, r } of this.vents) {
      const height = (1 + 0.55 * heat + 0.22 * sin(t * 8 + x) + 0.18 * sin(15 * t + z) + 0.19 * this.force) * r;
      stamp(this.dust, 0xbb380c, x, y + 0.31, z + 0.14, 0.83, height * 0.93, 1, -0.36);
    }
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (2.78 + ((i * 1.861) % 7)) + 0.38 * sin(t * 0.73 + i);
      const z = -5.39 + 0.34 * cos(t + i * 2);
      const y = 0.54 + ((i * 3.17) % 3.5) + 0.19 * sin(i + t * 1.16) + 0.43 * heat;
      const r = (0.047 + 0.112 * (0.5 + 0.5 * sin(71 * i)) ** 3) * (1 + heat * 0.65);
      stamp(this.stone, 0x322330, x, y, z, r, r * 1.47, r * 0.8, i + t, i + t * 0.58, i + t * 0.77);
      stamp(
        this.dust,
        paint.set(ruby).multiplyScalar(0.27 + heat * 0.34),
        x,
        y - 0.76 * r,
        z,
        r * 2.5,
        r * 2,
        1,
        -0.4,
      );
    }
  }
  draw(game, dt) {
    const n = this.n,
      t = (this.t += dt);
    this.rage +=
      (Number(game.foes.some((a) => a.boss && a.phase === 2 && !a.dead)) - this.rage) * (1 - Math.exp(-3 * dt));
    this.force *= Math.exp(-3 * dt);
    for (const fn of this.motion) fn(t, this.force, this.rage);
    for (const o of this.pools) o.count = 0;
    if (n === 2) this.furnace();
    for (const a of [game.hero, ...game.foes]) {
      const track = a.act?.name === 'dash' || a.act?.name === 'pierce' || a.act?.name === 'return';
      const step = track ? Math.floor(a.act.t * 20) : -1;
      if (!a.dead && !a.y && track && a.kind !== 'mage' && this.lastStep.get(a) !== step) {
        this.blast(a.x, a.z, 0.96 * a.scale, 2.84 * a.scale);
      }
      this.lastStep.set(a, step);
    }
    for (const f of this.items) {
      const p = t * f.speed + f.phase;
      const free = !f.landed || f.y > 0.021 || f.vy > 0;
      f.x += dt * (f.vx + (free ? (n === 0 ? 1.27 : n === 1 ? -0.39 : 0.68) + 0.52 * sin(p * 3) : 0));
      f.z += dt * (f.vz + (free ? 0.36 * cos(p * 2) : 0));
      f.y +=
        dt *
        (f.vy +
          (f.landed ? 0 : n === 0 ? -0.58 * f.speed : n === 1 ? -4.92 * f.speed : (1.18 + this.rage) * f.speed));
      f.vx *= Math.exp(-dt * 2.14);
      f.vz *= Math.exp(-dt * 2.14);
      f.vy = f.landed ? Math.max(-7, f.vy - 10 * dt) : f.vy * Math.exp(-dt * 4.36);
      if (f.y <= 0.019) {
        f.y = 0.019;
        f.vy = 0;
        if (!f.landed) {
          if (n === 1) this.ripple(f.x, f.z, 0.21 + 0.36 * f.speed);
          f.y = 6 + this.random() * 2;
          f.x = this.random() * 22 - 11;
        }
      }
      if (f.y > 8.5 && n === 2) f.y = 0.02;
      if (f.x > 11) f.x -= 22;
      if (f.x < -11) f.x += 22;
      // Keep drifting foliage behind the playable lanes. Only grounded
      // leaves can follow the player's feet into the arena.
      const span = n === 0 && !f.landed ? 1.6 : 9.5;
      if (f.z > span - 5.6) f.z -= span;
      if (f.z < -5.6) f.z += span;
      const k = f.size;
      if (n === 0) {
        stamp(
          this.air,
          f.color,
          f.x,
          f.y,
          f.z,
          k,
          k,
          1,
          free ? p * 3 : -PI / 2,
          free ? p * 2 : 0,
          free ? p * 4 : f.phase,
        );
      } else {
        const s = n === 1 ? 0.01 : 0.021 * (1 + 0.54 * sin(9 * p)) * (1 + this.rage);
        stamp(
          this.air,
          f.color,
          f.x,
          f.y,
          f.z,
          s,
          n === 1 ? k * 1.62 : k * 0.44,
          s,
          0,
          p,
          n === 1 ? -0.11 : 0.35 * sin(5 * p),
        );
        if (n === 2 && k > 0.083) stamp(this.dust, 0xff4e09, f.x, f.y, f.z, s * 5, s * 6, 1, -0.36);
      }
    }
    for (const f of this.puffs) {
      const q = clamp((f.t += dt) / f.life),
        s = f.size * (0.33 + q);
      f.x += dt * f.vx;
      f.z += dt * f.vz;
      f.y += dt * f.vy;
      f.vx *= Math.exp(-dt * 4);
      f.vz *= Math.exp(-dt * 4);
      stamp(
        this.dust,
        paint.set([0xffbc71, 0x60caff, 0xff7037][n]).multiplyScalar(0.29 * (1 - q) ** 2),
        f.x,
        f.y,
        f.z,
        s,
        s * 0.72,
        1,
        -0.36,
      );
    }
    this.puffs = this.puffs.filter((f) => f.t < f.life);
    for (const f of this.ripples) {
      const q = clamp((f.t += dt) / 0.83);
      for (const v of [q, q - 0.18])
        if (v > 0) {
          const r = f.r * Math.sqrt(v);
          stamp(this.waves, paint.set(blue).multiplyScalar((1 - q) * 0.17), f.x, 0.014, f.z, r, r, 1, -PI / 2);
        }
    }
    this.ripples = this.ripples.filter((f) => f.t < 0.83);
    for (const mesh of this.pools) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
}
