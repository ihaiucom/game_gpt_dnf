import * as T from 'three/webgpu';
import {
  attribute,
  output,
  vec4,
  mix,
  materialEmissive,
  normalView,
  positionViewDirection,
  vec3,
  viewZToPerspectiveDepth,
  positionView,
  normalLocal,
  positionLocal,
  cameraNear,
  cameraFar,
  uniform,
} from 'three/tsl';

// Bias the player and an expanded shell together only while obscured by a foe.
// This preserves self-occlusion of arms, cloth, etc. without a second scene pass.
export function silhouette(mesh) {
  const bias = uniform(0);
  const depth = viewZToPerspectiveDepth(positionView.z, cameraNear, cameraFar);
  mesh.material.depthNode = depth.sub(bias);
  const mat = new T.MeshBasicNodeMaterial({ color: 0xffdd83, side: T.BackSide });
  mat.positionNode = positionLocal.add(normalLocal.mul(0.016));
  mat.depthNode = depth.sub(0.00087);
  const hull = new T.SkinnedMesh(mesh.geometry, mat);
  hull.bind(mesh.skeleton, mesh.bindMatrix);
  hull.frustumCulled = false;
  mesh.parent.add(hull);
  return {
    show(active) {
      hull.visible = active;
      bias.value = active ? 0.00136 : 0;
    },
    dispose() {
      mat.dispose();
    },
  };
}

// Keep the whole rig in one skinned draw. Paint, steel, and inlaid light use
// different responses even when they meet on the same bone.
export function armorMaterial(kind) {
  const mat = new T.MeshStandardNodeMaterial({ vertexColors: true, side: T.DoubleSide });
  const surface = attribute('finish', 'vec3');
  mat.metalnessNode = surface.x;
  mat.roughnessNode = surface.y;
  const glow = attribute('color', 'vec3').mul(surface.z);
  const edge = normalView.dot(positionViewDirection).abs().oneMinus().saturate().pow(3.6);
  const tint =
    kind === 'hero'
      ? vec3(0.33, 0.66, 1)
      : kind === 'boss'
        ? vec3(1, 0.17, 0.06)
        : kind === 'mage'
          ? vec3(0.65, 0.21, 1)
          : vec3(0.47, 0.27, 0.16);
  mat.emissiveNode = materialEmissive.add(glow).add(tint.mul(edge).mul(surface.x.mul(0.62).add(0.19)));
  const key = normalView.dot(vec3(0.39, 0.66, 0.64));
  const levels = key.smoothstep(-0.061, 0.023).mul(0.48).add(key.smoothstep(0.649, 0.728).mul(0.37)).add(0.33);
  const cel = attribute('color', 'vec3').mul(levels).add(glow).add(materialEmissive).add(tint.mul(edge).mul(0.43));
  mat.outputNode = vec4(mix(output.rgb, cel, 0.58), output.a);
  return mat;
}

// Ridges and flowing locks are sculpted along a curved spine with elliptical
// cross sections. The uneven widths give large speaking shapes at play distance.
export function tailor({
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
}) {
  const ivory = '#f5eee1',
    dark = '#0b1429',
    steel = '#7386ad';
  const V = (a) => new T.Vector3(...a);
  function plume(b, c, points, r, flat = 0.53, axis = [0, 0, 1], steps = 7) {
    const curve = new T.CatmullRomCurve3(points.map(V)),
      p = [],
      idx = [],
      sides = 7;
    const ref = V(axis).normalize();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        mid = curve.getPoint(u),
        dir = curve.getTangent(u);
      let a = dir.clone().cross(ref);
      if (a.lengthSq() < 1e-6) a = dir.clone().cross(new T.Vector3(0, 1, 0));
      a.normalize();
      const z = dir.clone().cross(a),
        width = r * (0.012 + (0.61 + 0.61 * Math.sin(Math.PI * u)) * (1 - u ** 1.32));
      for (let j = 0; j < sides; j++) {
        const angle = (j * 2 * Math.PI) / sides;
        const pt = mid
          .clone()
          .addScaledVector(a, width * Math.cos(angle))
          .addScaledVector(z, width * flat * Math.sin(angle));
        p.push(...pt.toArray());
        if (i) {
          const k = i * sides + j,
            l = i * sides + ((j + 1) % sides);
          idx.push(k - sides, l - sides, k, l - sides, l, k);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh(b, g, c);
  }
  function hair(head) {
    // Flattened locks with an asymmetric ridge and a hand-painted highlight
    // across the crown. Use the head-to-strand vector to keep the broad faces out.
    function lock(points, width, tint, shine = 1) {
      const path = new T.CatmullRomCurve3(points.map(V));
      const positions = [],
        dye = [],
        indices = [],
        N = 16,
        M = 9;
      let prev;
      for (let i = 0; i <= N; i++) {
        const u = i / N,
          p = path.getPoint(u),
          forward = path.getTangent(u);
        const radial = p
          .clone()
          .sub(V([-0.018, 0.044, 0]))
          .normalize();
        const side = forward.clone().cross(radial);
        if (side.lengthSq() < 0.0001) side.copy(prev ?? V([0, 0, 1]));
        side.normalize();
        if (prev && prev.dot(side) < 0) side.negate();
        prev = side;
        const up = side.clone().cross(forward);
        if (up.dot(radial) < 0) up.negate();
        const w =
          width * (0.08 + Math.pow(1 - u, 0.63) * (0.64 + 0.68 * Math.sin(u * Math.PI))) * (1 - 0.96 * u ** 8);
        for (let j = 0; j < M; j++) {
          const theta = (j * Math.PI * 2) / M,
            z = Math.cos(theta),
            d = Math.sin(theta);
          const mid = p
            .clone()
            .addScaledVector(side, w * z)
            .addScaledVector(up, w * d * 0.413);
          positions.push(...mid.toArray());
          const c = new T.Color(tint);
          const spec = Math.exp(-(((u - 0.54 + z * 0.041) / 0.073) ** 2));
          c.multiplyScalar((0.61 + 0.28 * d + 0.21 * u) * (j === 4 ? 0.64 : 1));
          c.lerp(new T.Color(0xe5faff), 0.65 * spec * shine);
          dye.push(...c.toArray());
          if (i) {
            const a = i * M + j,
              b = i * M + ((j + 1) % M);
            indices.push(a - M, b - M, a, b - M, b, a);
          }
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      g.setAttribute('dye', new T.Float32BufferAttribute(dye, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      mesh(head, g, tint);
    }

    const white = '#e8f2ff',
      blue = '#a3badd',
      middle = '#ccdcff';
    oval(head, '#758eb6', -0.074, 0.115, 0, 0.208, 0.171, 0.173);
    oval(head, blue, -0.022, 0.173, 0, 0.193, 0.123, 0.177);
    for (const s of [-1, 1]) {
      // Short nape hair and long, swept side locks.
      for (let j = 0; j < 8; j++) {
        const r = j / 7,
          z = s * (0.046 + 0.119 * Math.sin(r * 2.17));
        lock(
          [
            [0.031, 0.234, z * 0.34],
            [-0.103, 0.279 - r * 0.15, z],
            [-0.246, 0.163 - 0.203 * r, z * 1.13],
            [
              -0.371 - 0.046 * Math.cos(j * 3.12) + 0.127 * r,
              0.304 - 0.565 * r + 0.034 * Math.cos(13 * r),
              z * 1.04,
            ],
          ],
          0.071,
          [middle, white, blue][j % 3],
        );
      }
      for (let j = 0; j < 4; j++) {
        const z = s * (0.099 + 0.021 * j);
        lock(
          [
            [0.021, 0.237, z * 0.39],
            [0.091, 0.137, z * 1.23],
            [0.078 - 0.027 * j, 0.024, z * 1.37],
            [0.066 - 0.051 * j, -0.152 + 0.048 * j, z * 1.16],
          ],
          0.049,
          j === 3 ? blue : middle,
        );
      }
      // Sculpt a different sweep on each temple.
      lock(
        [
          [-0.157, 0.193, -0.015 * s],
          [-0.011, 0.287, 0.083 * s],
          [0.121, 0.166, 0.148 * s],
          [0.102, -0.043, 0.188 * s],
        ],
        0.077,
        white,
      );
    }
    for (let j = -3; j <= 3; j++) {
      const z = j * 0.042;
      lock(
        [
          [-0.149, 0.182, z * 0.66],
          [-0.047, 0.283 - 0.019 * Math.abs(j), z],
          [0.118, 0.247 - 0.011 * j, z * 0.86],
          [0.211 - 0.027 * Math.abs(j), 0.131 + 0.024 * Math.cos(j * 5), z * 0.68],
          [0.202 - 0.015 * Math.abs(j), 0.027 + 0.044 * Math.cos(j * 3.7), z - 0.046],
        ],
        0.048,
        j % 2 ? white : middle,
      );
    }
    lock(
      [
        [-0.249, 0.167, 0.015],
        [-0.069, 0.32, 0.035],
        [0.123, 0.259, 0.051],
        [0.198, 0.141, 0.041],
        [0.179, 0.016, -0.032],
      ],
      0.053,
      white,
    );
    lock(
      [
        [-0.246, 0.151, -0.019],
        [-0.136, 0.313, -0.046],
        [0.071, 0.294, -0.062],
        [0.246, 0.154, -0.178],
      ],
      0.034,
      white,
    );
    lock(
      [
        [0.066, 0.234, 0.031],
        [-0.044, 0.345, 0.044],
        [-0.167, 0.354, 0.066],
        [-0.259, 0.433, 0.167],
      ],
      0.031,
      middle,
    );
    lock(
      [
        [0.032, 0.198, 0.001],
        [-0.013, 0.309, -0.01],
        [0.031, 0.371, -0.066],
        [0.142, 0.388, -0.106],
      ],
      0.016,
      white,
    );
  }
  function mantle(chest, skirt, s, sheath) {
    if (hero) {
      // White silk lining, a midnight surcoat, fine edge embroidery and a waist-chain.
      const L = s === 1 ? 0.84 : 1.02;
      loft(skirt, s === 1 ? '#b8c9e2' : ivory, [
        [-L, 0.027, 0.014, -0.75, s * 0.33],
        [-L * 0.69, 0.217, 0.03, -0.429, s * 0.236],
        [-0.23, 0.16, 0.063, -0.12, s * 0.14],
        [0.04, 0.147, 0.078, -0.021, s * 0.068],
      ]);
      loft(skirt, dark, [
        [-L * 0.95, 0.036, 0.015, -0.738, s * 0.35],
        [-L * 0.64, 0.187, 0.026, -0.416, s * 0.272],
        [-0.24, 0.183, 0.06, -0.119, s * 0.173],
        [0.072, 0.144, 0.062, -0.042, s * 0.084],
      ]);
      cord(
        skirt,
        gold,
        [
          [0.089, 0.013, s * 0.145],
          [0.031, -0.23, s * 0.217],
          [-0.253, -L * 0.64, s * 0.302],
          [-0.733, -L * 0.951, s * 0.369],
        ],
        0.014,
      );
      plume(
        skirt,
        '#3765ae',
        [
          [-0.158, -0.23, s * 0.24],
          [-0.315, -0.418, s * 0.289],
          [-0.609, -L * 0.814, s * 0.36],
        ],
        0.045,
        0.38,
      );
      for (let j = 0; j < 3; j++)
        jewel(
          skirt,
          j === 0 ? gem : gold,
          -0.226 - j * 0.075,
          -0.32 - j * 0.085,
          s * (0.268 + j * 0.029),
          0.027,
          0.05,
          0.014,
          -0.57,
        );
      cord(
        chest,
        gold,
        [
          [0.14, 0.065, s * 0.105],
          [0.061, -0.12, s * 0.252],
          [-0.099, -0.042, s * 0.245],
          [-0.16, 0.046, s * 0.149],
        ],
        0.009,
      );
      plume(
        chest,
        ivory,
        [
          [0.09, 0.52, s * 0.212],
          [0.195, 0.396, s * 0.145],
          [0.169, 0.332, s * 0.058],
          [0.14, 0.23, s * 0.025],
        ],
        0.059,
        0.64,
      );
      for (let j = 0; j < 3; j++) jewel(chest, gold, 0.143, 0.085 + j * 0.061, s * 0.092, 0.022, 0.018, 0.019);
      if (s === 1) {
        line(sheath, ink, [0.162, 0.044, 0.134], [-1.172, -0.541, 0.32], 0.055, 0.034);
        line(sheath, gold, [-1.117, -0.517, 0.312], [-1.23, -0.561, 0.33], 0.041, 0.011);
        for (let j = 0; j < 3; j++)
          line(
            sheath,
            gold,
            [-0.106 - j * 0.064, -0.069 - j * 0.029, 0.175],
            [-0.125 - j * 0.064, -0.078 - j * 0.029, 0.177],
            0.057,
          );
      }
    } else if (boss) {
      // Tall volcanic plates accrete out from the back and shoulders.
      for (let j = 0; j < 3; j++) {
        const y = 0.42 - 0.18 * j;
        plume(
          chest,
          j === 0 ? '#55162a' : '#241833',
          [
            [-0.095, y, s * 0.12],
            [-0.415, y + 0.083, s * 0.275],
            [-0.713, y + 0.254, s * 0.423],
            [-1.04 + j * 0.14, 1.23 - j * 0.304, s * 0.491],
          ],
          0.147,
          0.73,
        );
        cord(
          chest,
          gem,
          [
            [-0.25, y + 0.024, s * 0.32],
            [-0.57, y + 0.135, s * 0.419],
            [-0.746, y + 0.29, s * 0.465],
          ],
          0.014,
        );
      }
      for (let j = 0; j < 4; j++) {
        const r = 0.1 - j * 0.01,
          y = 0.387 - j * 0.122;
        loft(chest, j % 2 ? lit : '#291e35', [
          [y - 0.146, r * 0.44, 0.077, 0.128, s * 0.054],
          [y - 0.016, r, 0.177, 0.112, s * 0.128],
          [y + 0.071, r * 0.9, 0.148, 0.083, s * 0.109],
        ]);
        cord(
          chest,
          j === 0 ? gem : gold,
          [
            [0.224, y - 0.015, s * 0.041],
            [0.19, y - 0.062, s * 0.134],
            [0.083, y + 0.018, s * 0.286],
          ],
          0.013,
        );
      }
      jewel(chest, gem, 0.231, 0.34, 0, 0.065, 0.181, 0.078);
    } else if (mage) {
      loft(skirt, '#633091', [
        [-1.02, 0.041, 0.013, -0.49, s * 0.432],
        [-0.69, 0.286, 0.065, -0.179, s * 0.255],
        [-0.31, 0.205, 0.053, 0.012, s * 0.162],
        [0, 0.123, 0.096, 0, s * 0.095],
      ]);
      cord(
        skirt,
        gem,
        [
          [0.132, 0, s * 0.13],
          [0.188, -0.374, s * 0.222],
          [0.069, -0.651, s * 0.303],
          [-0.49, -1.02, s * 0.448],
        ],
        0.016,
      );
    }
  }
  function shoulder(arm, s) {
    if (hero || heavy) {
      const k = boss ? 1.93 : heavy ? 1.43 : s === 1 ? 1.12 : 0.88;
      for (let j = 0; j < 3; j++) {
        const h = (0.081 - j * 0.082) * k,
          w = k * (0.189 - j * 0.012);
        loft(arm, hero ? (j === 0 ? '#eff6ff' : j === 1 ? steel : dark) : j === 1 ? lit : base, [
          [h - 0.079 * k, w * 0.83, w * 0.32, 0, s * w * 0.75],
          [h - 0.018 * k, w, w * 0.72, -0.024, s * w * 0.63],
          [h + 0.046 * k, w * 0.72, w * 0.55, -0.05, s * w * 0.42],
        ]);
        cord(
          arm,
          j === 0 && boss ? gem : gold,
          [
            [w * 0.82, h - 0.029 * k, s * w * 0.88],
            [0.012, h - 0.061 * k, s * w * 1.26],
            [-w * 0.97, h - 0.018 * k, s * w * 0.994],
          ],
          0.012 * k,
        );
      }
      for (let j = 0; j < (boss ? 4 : 2); j++) {
        const p = [
          [0.04, 0.076 * k, s * 0.118 * k],
          [-0.082, 0.096 * k, s * 0.199 * k],
          [-0.174 * k, 0.12 * k, s * 0.215 * k],
          [-(0.271 + 0.038 * j) * k, (0.265 - j * 0.126) * k, s * 0.26 * k],
        ];
        plume(arm, j === 0 ? gold : hero ? ivory : lit, p, 0.054 * k, 0.76);
      }
      jewel(arm, gold, 0.013, 0.018, s * 0.239 * k, 0.072 * k, 0.113 * k, 0.037 * k);
      jewel(arm, gem, 0.018, 0.019, s * 0.265 * k, 0.041 * k, 0.079 * k, 0.027 * k);
    } else if (rogue) {
      plume(
        arm,
        steel,
        [
          [0.09, 0, s * 0.09],
          [0, 0.094, s * 0.15],
          [-0.222, 0.142, s * 0.155],
        ],
        0.071,
      );
    }
  }
  function helm(head, s) {
    if (heavy) {
      const height = boss ? 0.67 : 0.465;
      plume(
        head,
        lit,
        [
          [0.034, 0.076, s * 0.133],
          [-0.091, 0.237, s * 0.222],
          [-0.144, 0.382, s * 0.271],
          [0.084, height, s * 0.326],
        ],
        0.113,
        0.79,
      );
      plume(
        head,
        gold,
        [
          [0.082, 0.103, s * 0.162],
          [-0.021, 0.235, s * 0.251],
          [-0.069, 0.368, s * 0.295],
          [0.084, height, s * 0.326],
        ],
        0.057,
        0.49,
      );
      cord(
        head,
        gem,
        [
          [0.185, 0.047, s * 0.021],
          [0.17, 0.064, s * 0.096],
          [0.043, 0.151, s * 0.194],
        ],
        0.016,
      );
      if (boss)
        plume(
          head,
          ink,
          [
            [-0.11, 0.15, s * 0.121],
            [-0.246, 0.284, s * 0.154],
            [-0.335, 0.556, s * 0.201],
          ],
          0.086,
          0.75,
        );
    } else if (rogue || mage) {
      loft(head, rogue ? '#243452' : '#4e296d', [
        [-0.11, 0.141, 0.183, -0.094],
        [0.052, 0.185, 0.212, -0.063],
        [0.19, 0.198, 0.196, -0.012],
        [0.303, 0.096, 0.131, -0.109],
        [0.363, 0.022, 0.027, -0.193],
      ]);
      cord(
        head,
        rogue ? steel : gold,
        [
          [0.086, -0.123, s * 0.148],
          [0.147, 0.032, s * 0.169],
          [0.153, 0.13, s * 0.098],
          [0.18, 0.158, 0],
        ],
        0.017,
      );
      plume(
        head,
        rogue ? '#57c8ef' : '#db9fff',
        [
          [0.025, 0.114, s * 0.171],
          [-0.139, 0.178, s * 0.19],
          [-0.397, 0.231, s * 0.227],
        ],
        0.032,
      );
    }
  }
  function edge(blade) {
    const k = hero ? 1 : 1.16;
    // Faceted bevels, a tapering fuller and two swept quillons.
    const stations = [
      [0.15, 0.066, 0],
      [0.311, 0.143, 0.01],
      [0.476, 0.092, 0],
      [1.32, 0.059, 0.03],
      [1.568, 0.051, 0.062],
      [1.813, 0.001, 0.154],
    ];
    for (const s of [-1, 1]) {
      const pos = [],
        idx = [],
        cols = [];
      for (const [i, [x, w, y]] of stations.entries()) {
        for (const [j, [v, z]] of [
          [-1, 0],
          [-0.57, 0.024],
          [-0.27, 0.046],
          [0.41, 0.043],
          [0.72, 0.031],
          [1, 0],
        ].entries()) {
          pos.push(x * k, y + v * w * (hero ? 1 : 1.68), s * z * (i === 5 ? 0.05 : 1));
          cols.push(...new T.Color([ivory, gem, dark, lit, gem, ivory][j]).toArray());
          if (i && j) {
            const q = i * 6 + j;
            idx.push(q - 7, q - 1, q, q - 7, q, q - 6);
          }
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('dye', new T.Float32BufferAttribute(cols, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      mesh(blade, g, steel);
      plume(
        blade,
        gold,
        [
          [0.179, 0, 0],
          [0.139, s * 0.098, 0.015],
          [0.195, s * 0.207, 0.014],
          [0.354, s * 0.289, 0],
        ],
        0.061,
        0.83,
      );
      plume(
        blade,
        hero ? ivory : lit,
        [
          [0.197, s * 0.072, 0.005],
          [0.271, s * 0.159, 0],
          [0.449, s * 0.197, 0],
        ],
        0.044,
      );
      jewel(blade, gold, 0.196, 0, s * 0.049, 0.151, 0.092, 0.031);
      jewel(blade, gem, 0.211, 0, s * 0.072, 0.093, 0.054, 0.034);
      for (let j = 0; j < 4; j++) jewel(blade, gem, 0.37 + 0.128 * j, 0.008, s * 0.047, 0.033, 0.02, 0.01);
    }
  }
  return { hair, mantle, helm, shoulder, edge };
}
