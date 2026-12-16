import { tailor, armorMaterial } from './regalia.js';
import * as T from 'three/webgpu';
import { clamp } from './combat.js';

const V = (x, y, z) => new T.Vector3(x, y, z),
  PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
const cache = new Map();
// All armor plates, hair locks and cloth panels share one vertex-coloured skin per character.
// Parts use rigid weights; pivots and secondary bones articulate them independently.
function sculpt(kind) {
  const hero = kind === 'hero',
    boss = kind === 'boss',
    heavy = boss || kind === 'knight',
    mage = kind === 'mage',
    rogue = kind === 'rogue';
  const gold = hero ? '#efc282' : boss ? '#c2794b' : mage ? '#d9bdff' : rogue ? '#b1ccd9' : '#dfa97b';
  const base = hero ? '#14223d' : mage ? '#352057' : heavy ? '#221a2c' : rogue ? '#283c53' : '#4a302f';
  const lit = hero ? '#395080' : mage ? '#7949a4' : heavy ? '#8b4656' : rogue ? '#516787' : '#95624c';
  const gem = hero ? '#48edff' : mage ? '#f197ff' : boss ? '#ff330f' : '#ff3138';
  const scarf = hero ? '#db1227' : mage ? '#9449e4' : boss ? '#cb2714' : '#862033';
  const ink = '#10101e',
    silver = '#c1d9ec',
    skin = '#ffc3a0';
  let index = [],
    position = [],
    normal = [],
    finish = [],
    color = [],
    bones = [],
    weights = [],
    joints = [];
  function joint(name, parent, x, y, z) {
    const p = parent ? joints.find((a) => a.name === parent).p : V(0, 0, 0);
    joints.push({ name, parent, offset: [x, y, z], p: V(x, y, z).add(p) });
    return joints.length - 1;
  }
  function mesh(b, g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const start = position.length / 3,
      off = joints[b].p;
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(off.x + x, off.y + y, off.z + z);
    const v = g.attributes.position,
      n = g.attributes.normal;
    const paint = new T.Color(c);
    const bright = c === gem,
      metal = c === gold || c === lit || c === '#7386ad' || c === silver;
    const dye = g.attributes.dye;
    const surface = bright ? [0.15, 0.29, 1.52] : metal ? [0.44, 0.3, 0] : [0.028, 0.73, 0];
    for (let i = 0; i < v.count; i++) {
      position.push(v.getX(i), v.getY(i), v.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      const k = 0.82 + 0.17 * n.getY(i) + 0.08 * Math.cos(v.getX(i) * 25 + v.getY(i) * 16);
      if (dye) paint.fromBufferAttribute(dye, i);
      color.push(paint.r * k, paint.g * k, paint.b * k);
      finish.push(surface[0], surface[1], dye && paint.g > 0.57 ? 0.79 : surface[2]);
      bones.push(b, 0, 0, 0);
      weights.push(1, 0, 0, 0);
      if (!g.index) index.push(start + i);
    }
    if (g.index) for (const id of g.index.array) index.push(start + id);
    g.dispose();
  }
  function oval(b, c, x, y, z, sx, sy, sz, rz = 0, ry = 0, rx = 0) {
    mesh(b, new T.SphereGeometry(1, 12, 8).scale(sx, sy, sz), c, x, y, z, rx, ry, rz);
  }
  function jewel(b, c, x, y, z, sx, sy, sz, rz = 0) {
    mesh(b, new T.OctahedronGeometry(1).scale(sx, sy, sz), c, x, y, z, 0, 0, rz);
  }
  function line(b, c, p, q, r1, r2 = r1, n = 7) {
    const a = V(...p),
      z = V(...q),
      d = z.clone().sub(a),
      m = a.add(z).multiplyScalar(0.5);
    const g = new T.CylinderGeometry(r2, r1, d.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    mesh(b, g, c, m.x, m.y, m.z);
  }
  function spike(b, c, p, q, r) {
    line(b, c, p, q, r, 0.001, 6);
  }
  function cord(b, c, points, r) {
    mesh(b, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((a) => V(...a))), 8, r, 5, false), c);
  }
  // Elliptical cross sections [height, fore-aft radius, width, offset X, offset Z].
  function loft(b, c, rings, n = 12) {
    const pos = [],
      idx = [];
    rings.forEach(([y, w, d, x = 0, z = 0], i) => {
      for (let j = 0; j < n; j++) {
        const a = (j * PI * 2) / n;
        pos.push(x + w * cos(a), y, z + d * sin(a));
        if (i) {
          const l = i * n + j,
            r = i * n + ((j + 1) % n);
          idx.push(l - n, l, r, r, r - n, l - n);
        }
      }
    });
    for (let i = 2; i < n; i++) {
      const t = (rings.length - 1) * n;
      idx.push(0, i - 1, i, t, t + i, t + i - 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh(b, g, c);
  }
  const detail = tailor({
    hero,
    boss,
    heavy,
    mage,
    rogue,
    gold,
    gem,
    base,
    ink,
    lit,
    mesh,
    loft,
    line,
    jewel,
    cord,
    oval,
  });
  const hips = joint('hips', null, 0, 0.985, 0),
    chest = joint('chest', 'hips', 0, 0.06, 0),
    head = joint('head', 'chest', 0.04, 0.72, 0);
  oval(hips, ink, 0, 0, 0, 0.17, 0.17, 0.208);
  loft(chest, base, [
    [-0.1, 0.153, 0.192],
    [0.08, 0.12, 0.151],
    [0.24, 0.14, 0.19],
    [0.45, 0.185, 0.25],
    [0.53, 0.14, 0.26],
    [0.59, 0.109, 0.14],
  ]);
  oval(chest, ink, 0, 0.62, 0, 0.095, 0.125, 0.095);
  for (const s of [-1, 1]) {
    const front = s === 1;
    const thigh = joint('thigh' + s, 'hips', 0, -0.015, 0.113 * s),
      shin = joint('shin' + s, 'thigh' + s, 0, -0.432, 0),
      foot = joint('foot' + s, 'shin' + s, 0, -0.43, 0);
    loft(thigh, base, [
      [-0.47, 0.075, 0.079],
      [-0.28, 0.098, 0.096],
      [-0.08, 0.118, 0.113],
      [0.055, 0.1, 0.105],
    ]);
    loft(thigh, ink, [
      [-0.32, 0.097, 0.095],
      [-0.28, 0.102, 0.102],
    ]);
    loft(shin, ink, [
      [-0.46, 0.062, 0.072],
      [-0.31, 0.073, 0.08],
      [-0.124, 0.101, 0.097, -0.02],
      [0.04, 0.076, 0.084],
    ]);
    loft(shin, lit, [
      [-0.32, 0.076, 0.078],
      [-0.2, 0.095, 0.092, -0.008],
      [-0.1, 0.106, 0.104, -0.015],
    ]);
    for (const y of [-0.33, -0.105])
      loft(shin, gold, [
        [y, 0.11 + y * 0.094, 0.114 + y * 0.1],
        [y + 0.019, 0.11 + y * 0.094, 0.114 + y * 0.1],
      ]);
    jewel(shin, gold, 0.073, -0.03, 0, 0.056, 0.126, 0.1, 0.05);
    jewel(shin, base, 0.093, -0.035, 0, 0.051, 0.099, 0.086);
    oval(foot, ink, 0.055, -0.028, 0, 0.175, 0.075, 0.09);
    oval(foot, base, 0.1, -0.025, 0, 0.14, 0.06, 0.095);
    line(foot, gold, [0.16, -0.036, -0.083], [0.16, -0.027, 0.083], 0.013);
    oval(foot, ink, 0.055, -0.084, 0, 0.184, 0.025, 0.094);
    const skirt = joint('tail' + s, 'hips', -0.095, 0.096, 0.105 * s);
    detail.mantle(chest, skirt, s);
    const length = mage ? 0.99 : hero ? 0.81 : heavy ? 0.64 : 0.46;
    if (boss) {
      // Layered red mantle and a folded, split train. Each panel follows its own hip joint.
      loft(skirt, '#711322', [
        [-0.98, 0.13, 0.032, -0.88, s * 0.39],
        [-0.67, 0.18, 0.065, -0.54, s * 0.33],
        [-0.08, 0.128, 0.134, -0.199, s * 0.212],
        [0.35, 0.095, 0.118, -0.128, s * 0.142],
        [0.49, 0.069, 0.081, -0.073, s * 0.081],
      ]);
      cord(
        skirt,
        gold,
        [
          [-0.066, 0.432, s * 0.188],
          [-0.1, -0.08, s * 0.347],
          [-0.41, -0.67, s * 0.389],
          [-0.823, -0.974, s * 0.426],
        ],
        0.015,
      );
    }
    loft(skirt, base, [
      [-length, 0.09, 0.012, -0.33, s * 0.22],
      [-length * 0.78, 0.18, 0.038, -0.24, s * 0.185],
      [-0.31, 0.195, 0.038, -0.089, s * 0.115],
      [-0.07, 0.15, 0.058, 0, s * 0.055],
      [0, 0.12, 0.036],
    ]);
    cord(
      skirt,
      gold,
      [
        [0.115, -0.05, s * 0.062],
        [0.093, -0.31, s * 0.144],
        [-0.064, -length * 0.78, s * 0.203],
        [-0.23, -length, s * 0.22],
      ],
      0.011,
    );
    spike(skirt, lit, [-0.092, -0.31, s * 0.148], [-0.37, -length, s * 0.237], 0.063);
    jewel(skirt, gold, -0.145, -length * 0.68, s * 0.209, 0.05, 0.105, 0.013, -0.46);
    oval(chest, lit, 0.071, 0.408, 0.121 * s, 0.129, 0.126, 0.131, -0.28);
    cord(
      chest,
      gold,
      [
        [0.126, 0.069, s * 0.04],
        [0.132, 0.221, s * 0.11],
        [0.195, 0.397, s * 0.133],
        [0.11, 0.55, s * 0.19],
      ],
      0.013,
    );
    cord(
      chest,
      gold,
      [
        [-0.143, 0.48, s * 0.1],
        [-0.154, 0.39, s * 0.09],
        [-0.119, 0.22, s * 0.094],
        [-0.112, 0.1, s * 0.041],
      ],
      0.008,
    );
    const arm = joint('arm' + s, 'chest', 0, 0.484, (heavy ? 0.308 : 0.242) * s),
      wrist = joint('armLow' + s, 'arm' + s, 0, -0.316, 0);
    const hand = joint('hand' + s, 'armLow' + s, 0, -0.324, 0);
    line(arm, ink, [0, 0, 0], [0, -0.33, 0], heavy ? 0.12 : 0.094, 0.073, 10);
    oval(arm, base, 0, -0.104, 0, 0.103, 0.122, 0.098);
    const pad = heavy ? 0.213 : front ? 0.14 : 0.12;
    oval(arm, gold, 0, -0.015, 0, pad * 1.06, pad * 0.69, pad * 1.15);
    oval(arm, base, 0, 0.026, 0, pad * 1.06, pad * 0.7, pad * 1.15);
    jewel(arm, gold, 0, 0.026, pad * s, 0.116, 0.119, 0.058);
    jewel(arm, gem, 0, 0.026, (pad + 0.031) * s, 0.054, 0.074, 0.043);
    detail.shoulder(arm, s);
    oval(wrist, ink, 0, 0, 0, 0.078, 0.085, 0.075);
    loft(wrist, base, [
      [-0.337, 0.066, 0.065],
      [-0.208, 0.076, 0.082],
      [-0.085, 0.097, 0.088],
      [0.004, 0.081, 0.078],
    ]);
    for (const y of [-0.282, -0.085]) line(wrist, gold, [0, y, 0], [0, y + 0.028, 0], y < -0.15 ? 0.078 : 0.097);
    jewel(wrist, lit, 0, -0.16, s * 0.078, 0.075, 0.167, 0.047);
    jewel(wrist, gold, 0, -0.164, s * 0.103, 0.045, 0.114, 0.034);
    oval(hand, ink, 0, -0.028, 0, 0.083, 0.098, 0.065);
    for (let j = 0; j < 3; j++)
      oval(hand, hero ? '#aa6d54' : lit, 0.042 - j * 0.039, -0.073, s * 0.033, 0.022, 0.035, 0.033);
    if (front) {
      const blade = joint('blade', 'hand1', 0.009, -0.034, 0.006);
      const len = hero ? 1.46 : heavy ? 1.54 : mage ? 1.05 : rogue ? 0.78 : 1.1;
      line(blade, ink, [-0.34, 0, 0], [0.18, 0, 0], 0.039);
      jewel(blade, gold, -0.343, 0, 0, 0.084, 0.062, 0.054);
      if (mage) {
        line(blade, gold, [0.12, 0, 0], [1.01, 0, 0], 0.03);
        mesh(blade, new T.TorusGeometry(0.165, 0.022, 5, 20), gold, 1.16);
        jewel(blade, gem, 1.16, 0, 0, 0.14, 0.089, 0.089);
        for (let i = 0; i < 6; i++)
          spike(
            blade,
            gold,
            [1.16 + 0.14 * cos((i * PI) / 3), 0.14 * sin((i * PI) / 3), 0],
            [1.16 + 0.245 * cos((i * PI) / 3), 0.245 * sin((i * PI) / 3), 0],
            0.033,
          );
      } else if (hero || boss) detail.edge(blade);
      else {
        const width = heavy ? 0.158 : hero ? 0.089 : 0.083;
        jewel(blade, hero ? '#ddfcff' : lit, 0.27 + len * 0.32, 0, 0, len * 0.68, width, 0.042);
        jewel(blade, hero ? '#3d93bf' : ink, 0.215 + len * 0.29, 0, 0.012, len * 0.61, width * 0.68, 0.042);
        for (const a of [-1, 1]) {
          line(blade, gem, [0.18, 0, a * 0.052], [len + 0.19, 0, 0], 0.022, 0.006);
          spike(blade, gold, [0.14, 0, 0], [0.235, 0.214 * a, 0.002], 0.064);
          spike(blade, gold, [0.175, 0.12 * a, 0], [0.4, 0.095 * a, 0], 0.046);
          if (heavy)
            for (let k = 0; k < 4; k++)
              spike(blade, gold, [0.3 + 0.16 * k, 0.06 * a, 0], [0.42 + 0.16 * k, 0.21 * a, 0], 0.064);
        }
        jewel(blade, gold, 0.18, 0, 0, 0.198, 0.1, 0.078);
        jewel(blade, gem, 0.175, 0, 0.056, 0.103, 0.06, 0.04);
      }
    }
  }
  loft(chest, ink, [
    [-0.04, 0.179, 0.21],
    [0.055, 0.166, 0.194],
  ]);
  for (const y of [-0.036, 0.043])
    loft(chest, gold, [
      [y, 0.18, 0.211],
      [y + 0.011, 0.18, 0.211],
    ]);
  jewel(chest, gold, 0.174, 0.001, 0, 0.048, 0.081, 0.079);
  jewel(chest, gem, 0.197, 0.001, 0, 0.041, 0.046, 0.047);
  for (let i = 0; i < 3; i++)
    oval(
      chest,
      i === 1 ? scarf : hero ? '#aa101b' : scarf,
      -0.031,
      0.565 + i * 0.034,
      0,
      0.191,
      0.071,
      0.219,
      -0.18 + i * 0.17,
    );
  jewel(chest, gold, 0.175, 0.52, 0.077, 0.055, 0.102, 0.075);
  jewel(chest, gem, 0.203, 0.519, 0.085, 0.045, 0.073, 0.046);
  for (const s of [-1, 1]) {
    let parent = 'chest';
    for (let i = 0; i < 4; i++) {
      const name = 'cloth' + s + 'x' + i;
      const b = joint(name, parent, ...(i ? [s === 1 ? -0.3 : -0.222, 0, 0] : [-0.116, 0.607, 0.082 * s]));
      parent = name;
      const l = s === 1 ? 0.3 : 0.222;
      const g = new T.BoxGeometry(l + 0.023, 0.116 - i * 0.015, 0.024);
      mesh(b, g, scarf, -l * 0.5, 0, 0);
      line(b, gold, [0, 0.042 - i * 0.007, 0], [-l, 0.04 - i * 0.007, 0], 0.006);
      if (i === 3) spike(b, scarf, [-l + 0.015, 0, 0], [-l - 0.19, 0.05, 0], 0.036);
    }
  }
  if (hero) {
    loft(head, skin, [
      [-0.115, 0.064, 0.05, 0.07],
      [-0.042, 0.133, 0.12, 0.034],
      [0.053, 0.158, 0.144, 0.016],
      [0.145, 0.122, 0.125, 0],
      [0.2, 0.05, 0.072],
    ]);
    jewel(head, '#ffc7a0', 0.166, -0.008, 0, 0.043, 0.035, 0.023);
    for (const s of [-1, 1]) {
      oval(head, skin, -0.037, -0.014, s * 0.131, 0.045, 0.063, 0.026);
      oval(head, ink, 0.15, 0.023, s * 0.075, 0.012, 0.026, 0.043, -0.22, s * 0.41);
      oval(head, '#fbf4ef', 0.155, 0.019, s * 0.075, 0.013, 0.017, 0.034, -0.22, s * 0.41);
      oval(head, '#005266', 0.169, 0.018, s * 0.073, 0.013, 0.018, 0.012);
      line(head, ink, [0.18, 0.045, s * 0.042], [0.13, 0.069, s * 0.12], 0.01, 0.006);
      line(head, '#823636', [0.16, -0.063, 0], [0.148, -0.061, 0.034 * s], 0.004);
      jewel(head, gem, -0.045, -0.083, s * 0.15, 0.009, 0.052, 0.012);
    }
    detail.hair(head);
  } else {
    oval(head, ink, 0, 0.052, 0, 0.191, 0.232, 0.176);
    loft(head, base, [
      [0.065, 0.214, 0.199],
      [0.18, 0.179, 0.157, -0.038],
      [0.28, 0.081, 0.103, -0.076],
      [0.32, 0.01, 0.01, -0.134],
    ]);
    jewel(head, gold, 0.184, 0.058, 0, 0.058, 0.202, 0.038);
    for (const s of [-1, 1]) {
      jewel(head, gem, 0.172, 0.016, 0.085 * s, 0.043, 0.022, 0.089, 0.11);
      jewel(head, lit, 0.098, -0.059, s * 0.126, 0.091, 0.164, 0.069, -0.14);
      spike(head, gold, [0.183, 0.063, s * 0.024], [0.073, 0.119, s * 0.215], 0.035);
      detail.helm(head, s);
      if (!mage && !heavy && !rogue) {
        line(head, lit, [-0.044, 0.154, 0.107 * s], [-0.158, 0.26, 0.255 * s], 0.079, 0.058);
        spike(
          head,
          gold,
          [-0.158, 0.26, 0.255 * s],
          [heavy ? -0.058 : -0.236, heavy ? 0.6 : 0.416, s * 0.29],
          0.06,
        );
      }
    }
    if (mage) {
      mesh(head, new T.TorusGeometry(0.39, 0.018, 6, 42), gold, -0.27, 0.167, 0, 0, PI / 2);
      for (let j = 0; j < 12; j++) {
        const a = (j * PI) / 6;
        spike(
          head,
          gem,
          [-0.27, 0.167 + 0.39 * cos(a), 0.39 * sin(a)],
          [-0.27, 0.167 + 0.53 * cos(a), 0.53 * sin(a)],
          0.036,
        );
      }
    } else if (boss) {
      mesh(head, new T.TorusGeometry(0.54, 0.028, 7, 48), gold, -0.47, 0.019, 0, 0, 1.1);
      mesh(head, new T.TorusGeometry(0.47, 0.014, 6, 48), gem, -0.47, 0.019, 0, 0, 1.1);
      for (let j = 0; j < 16; j++) {
        const a = (j * PI) / 8,
          point = (r) => [-0.47 + 0.45 * r * sin(a), 0.019 + r * cos(a), -0.89 * r * sin(a)];
        spike(head, j % 2 ? gem : gold, point(0.51), point(j % 2 ? 0.63 : 0.77), j % 2 ? 0.033 : 0.06);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  for (const [name, arr, n] of [
    ['position', position, 3],
    ['normal', normal, 3],
    ['finish', finish, 3],
    ['color', color, 3],
    ['skinWeight', weights, 4],
  ])
    geometry.setAttribute(name, new T.Float32BufferAttribute(arr, n));
  geometry.setIndex(index);
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(bones, 4));
  return { geometry, joints };
}
export function createActor(kind, ghost = false) {
  if (!cache.has(kind)) cache.set(kind, sculpt(kind));
  const { geometry, joints } = cache.get(kind);
  const mat = ghost
    ? new T.MeshBasicMaterial({
        color: 0x26baf5,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
    : armorMaterial(kind);
  const mesh = new T.SkinnedMesh(geometry, mat),
    root = new T.Group(),
    b = {};
  root.add(mesh);
  for (const j of joints) {
    const bone = (b[j.name] = new T.Bone());
    bone.position.set(...j.offset);
    (b[j.parent] || mesh).add(bone);
  }
  mesh.bind(new T.Skeleton(Object.values(b)));
  mesh.frustumCulled = false;
  return {
    root,
    mesh,
    mat,
    b,
    dispose() {
      mat.dispose();
      mesh.skeleton.dispose();
      root.removeFromParent();
    },
  };
}

const smooth = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const mix = (a, b, t) => a + (b - a) * t;

// Animate in attack time, not display time. The exact contact frame must keep
// the hand forward during hit stop even at low or irregular display rates.
export function animate(actor, a, t) {
  const { root, b, mat } = actor;
  const hero = a.kind === 'hero',
    heavy = a.elite,
    mage = a.kind === 'mage',
    rogue = a.kind === 'rogue';
  const dead = a.dead > 0,
    broken = a.broken > 0,
    flight = a.y > 0.02,
    move = a.act,
    n = move?.name || '';
  const time = move?.t || 0,
    u = move ? clamp(time / move.dur) : 0;
  const breath = sin(t * 3.65 + a.id),
    cycle = sin(a.step);
  const step = clamp(a.run),
    rush = n === 'dash' ? sin(PI * u) ** 0.48 : 0;
  const fall = dead ? smooth(a.dead / 0.24) : smooth(a.knock / 0.15);
  const stagger = (a.reaction || 0) * smooth((a.recoil || 0) / 0.215) * (a.recoilSign || 1);
  const ready = !hero && move && time < move.wind;
  const spin = n === 'spin' || (n === 'ult' && time < 1.16);
  let lean = rogue ? -0.31 : heavy ? -0.18 : -0.117,
    turn = hero ? 0.35 : 0.23,
    blade = hero ? -0.17 : -0.24;
  let arm = hero ? -0.52 : -0.23,
    elbow = hero ? 1.07 : 0.83,
    off = 0.64,
    free = 0.84,
    roll = 0,
    orbit = 0,
    drive = 0;
  let dip = heavy ? 0.1 : hero ? 0.079 : 0.046,
    extension = hero ? 0.325 : 0.253;
  if (mage) {
    blade = 1.19;
    arm = 0.23;
    elbow = 1.19;
    off = 0.96;
  }
  if (rogue) {
    blade = -0.64;
    arm = -0.43;
    dip = 0.146;
    extension = 0.388;
  }
  if (heavy) {
    arm = -0.61;
    blade = -0.039;
    off = 0.2;
    elbow = 1.06;
  }
  if (step || rush) {
    const f = Math.max(step, rush);
    lean -= step * 0.39 + rush * 0.72;
    arm = mix(arm, -0.79 - 0.55 * cycle * step, f);
    elbow = mix(elbow, 0.68, f);
    blade = mix(blade, -2.94 - 0.078 * cycle, f);
    off = mix(off, 0.13 + 0.96 * cycle, f);
    free = 1.41;
    dip += step * 0.06 + rush * 0.22;
    turn = 0.13;
  }
  if (move && n !== 'dash') {
    const up = n === 'rise' || n === 'cut2' || (n === 'cut3' && time > 0.168);
    const blow = n === 'cut4' || n === 'quake' || n === 'nova' || n === 'ult';
    const lunge = n === 'pierce' || n === 'rush';
    const contact = hero
      ? n === 'ult'
        ? 1.48
        : n === 'cut3' && up
          ? 0.225
          : (move.times?.[0] ?? 0.16)
      : move.wind;
    const delta = time - contact;
    const prepare = smooth(time / Math.max(0.035, contact * 0.59));
    const snap = smooth((delta + 0.079) / 0.085);
    const follow = smooth(delta / (blow ? 0.145 : 0.104));
    const recover =
      1 -
      smooth(
        (time - contact - (blow ? 0.146 : 0.095)) / Math.max(0.05, move.dur - contact - (blow ? 0.146 : 0.095)),
      );
    const pose = prepare * recover;
    const extensionAtHit = snap * (1 - 0.52 * follow);
    const target = (val, wind, strike, end) => mix(val, mix(wind, mix(strike, end, follow), snap), pose);
    if (spin) {
      // Half turns arrive on successive contacts. The blade reaches the front on the first stroke.
      const d = n === 'spin' ? 0.14 : 0.13;
      const first = n === 'spin' ? 0.13 : 0.39;
      const passes = smooth(time / first);
      orbit = -PI * (time < first ? -0.31 * Math.sin(passes * PI) : Math.min(6, (time - first) / d));
      arm = 1.65;
      elbow = 0.23;
      blade = 0.18 * sin(time * 23);
      turn = 0.18;
      lean = -0.25;
      off = -1.13;
      free = 0.23;
      dip += 0.14 + 0.058 * cos(2 * orbit);
      extension = 0.44;
      drive = 0.62;
    } else if (lunge) {
      const power = smooth(time / 0.083) * (1 - smooth((u - 0.7) / 0.3));
      arm = mix(arm, 1.91, power);
      elbow = mix(elbow, 0.1, power);
      lean -= 0.469 * power;
      blade = mix(blade, 0.005, power);
      turn = -0.12;
      off = -1.33 * power;
      dip += 0.182 * power;
      drive = power;
      extension += 0.185 * power;
    } else {
      const hold = up ? -1.26 : blow ? 2.21 : 1.74;
      blade = target(blade, hold, up ? 0.36 : blow ? -0.45 : -0.08, up ? 1.74 : blow ? -0.76 : -0.57);
      lean = target(lean, up ? -0.69 : 0.115, up ? -0.19 : blow ? -0.72 : -0.478, up ? 0.1 : blow ? -0.83 : -0.41);
      arm = target(arm, up ? -0.57 : blow ? 2.61 : 1.953, up ? 1.32 : blow ? 1.72 : 1.64, up ? 1.78 : 0.41);
      elbow = target(elbow, 0.94, 0.19, up ? 0.55 : 0.92);
      off = target(off, 1.26, -0.92, -0.61);
      free = mix(free, 0.36, pose);
      turn = target(turn, 1.04, 0.028, -0.9);
      roll = target(0, up ? 0.46 : -0.31, 0, up ? -0.34 : 0.24);
      drive = pose * extensionAtHit;
      dip += pose * (up ? 0.216 * (1 - snap) : 0.035 + (blow ? 0.196 : 0.128) * snap);
      extension += pose * (blow ? 0.176 : 0.085);
    }
  }
  if (!move && flight) {
    arm = -1;
    blade = -2.33;
    off = 1.24;
    lean = -0.3;
  }
  if (broken) {
    lean = -1.04;
    arm = -0.36;
    blade = -0.12;
    dip = 0.371;
    off = 0.91;
  }
  if (fall) {
    lean = mix(lean, 1.26, fall);
    arm = -0.56;
    blade = 0.22;
  }
  lean += stagger * 0.79;
  turn -= Math.abs(stagger) * 0.61;
  arm -= stagger * 0.44;
  blade += stagger * 0.56;
  const shrink = dead ? Math.max(0.001, 1 - smooth((a.dead - 0.32) / 0.305)) : 1;
  const size = a.scale * shrink;
  // Mirror the full rig so the lead arm always stays on the camera side.
  root.scale.set(a.face * size, size, size);
  root.position.set(a.x, a.y, a.z);
  root.rotation.y = a.face * (-0.158 + orbit);
  const hipLift = step * 0.052 * Math.abs(cycle);
  const height = 0.983 + 0.012 * breath - dip + hipLift - 0.076 * Math.abs(stagger);
  b.hips.position.y = mix(height, 0.218, fall);
  b.hips.position.x = 0.142 * drive + 0.054 * step + rush * 0.147 - 0.123 * stagger;
  b.hips.rotation.set(0, -turn * 0.16, fall * 0.23);
  b.chest.rotation.set(0, -turn * 0.84, lean, 'ZYX');
  b.head.rotation.set(0, turn * 0.76 - 0.089, -lean * 0.73 + 0.126 * stagger);
  for (const sign of [1, -1]) {
    const hand = sign === 1;
    // Two equal-length leg links. Solve the knee from an ankle target on the floor.
    const stride = sign * cycle,
      lift = step * Math.max(0, sign * cos(a.step)) ** 1.5;
    const ankleX = mix(sign * extension - b.hips.position.x * 0.44, stride * 0.426, step);
    const ankleY = height - 0.124 - 0.277 * lift;
    const kneeHalf = Math.acos(clamp(Math.hypot(ankleX, ankleY) / 0.862, 0.23, 0.99998));
    let knee = -2 * kneeHalf,
      thigh = Math.atan2(ankleX, ankleY) + kneeHalf;
    if (flight) {
      knee = hand ? -1.28 : -0.86;
      thigh = hand ? 1.535 : -0.266;
    }
    if (fall) {
      thigh = -1.33 * fall;
      knee = -0.226;
    }
    if (broken || rush > 0.4) {
      knee = -1.36;
      thigh = hand ? 1.36 : 0.045;
    }
    b['thigh' + sign].rotation.set(-0.089 * sign, 0, thigh);
    b['shin' + sign].rotation.z = knee;
    b['foot' + sign].rotation.z = -(thigh + knee) * 0.94 - lift * 0.46;
    b['tail' + sign].rotation.set(
      -sign * (0.063 + 0.149 * drive),
      sign * (0.1 * sin(t * 5 + sign) + 0.32 * drive),
      -0.066 * breath - 0.57 * step - 0.39 * drive - 0.22 * rush + sign * 0.11 * sin(t * 4.3),
    );
    b['arm' + sign].rotation.set(
      -sign * (0.13 + 0.13 * step) + (hand ? roll : 0),
      hand ? -0.11 : 0,
      hand ? arm : off,
      'ZXY',
    );
    b['armLow' + sign].rotation.z = hand ? elbow : free;
    for (let i = 0; i < 4; i++) {
      const wave = sin(t * (5.9 + step * 4.6) - i * 1.36 + sign * 0.82);
      b['cloth' + sign + 'x' + i].rotation.set(
        0.087 * wave,
        sign * 0.135 * sin(t * 4 - i) - turn * (i === 0 ? 0.63 : 0.06),
        i === 0 ? 0.46 - 0.53 * step - lean - 0.375 * drive - 0.56 * rush : wave * 0.22 + 0.024 * sign,
      );
    }
  }
  b.blade.rotation.set(0, 0, blade - arm - elbow - lean + 0.031 * breath);
  if (a.flash > 0)
    mat.emissive.setRGB(1.21, 0.85, 0.48).multiplyScalar(clamp(a.flash * 10) ** 2 * (heavy ? 0.41 : 0.79));
  else if (a.inv > 0) mat.emissive.setRGB(0.012, 0.061, 0.123);
  else if (ready || a.phase === 2) mat.emissive.setRGB(ready ? 0.07 + 0.04 * sin(t * 23) : 0.066, 0.005, 0.004);
  else mat.emissive.setRGB(0.004, 0.005, 0.012);
}
