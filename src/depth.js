import * as T from 'three/webgpu';
const { sin, cos } = Math;

// Use native top-to-bottom image rows on both backends. Some mobile uploads
// ignore flipY. Convert the regular Three.js UVs in the texture matrix instead.
export function stageTexture(map) {
  map.flipY = false;
  map.repeat.y = -1;
  map.offset.y = 1;
  map.updateMatrix();
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// The original stage is one folded painting. At 37% of its height the wall
// meets the floor. Both faces use the very same row of positions and UVs.
const fold = 0.37;
const columns = [-0.16, ...Array.from({ length: 33 }, (_, i) => i / 32), 1.16];
const rows = [-0.09, 0, ...Array.from({ length: 57 }, (_, i) => fold + (i * (1.13 - fold)) / 56)];
const artAspect = 1672 / 941;

// The courtyard sun occupies x = 0.31..0.79 and y = 0.49..0.75 in the
// painting. Keep a uniform scale across the entire emblem, then fit the
// surrounding paving to the screen without showing the foreground leaves.
function courtFloor(x, v, aspect) {
  const scale = 1.125;
  const near = Math.max(0, v - 0.67);
  const row =
    scale * v -
    (scale - 1) * fold * (1 - T.MathUtils.smoothstep(v, fold, 0.43)) -
    (0.74 * near * near) / (near + 0.035);
  const width = (scale * aspect) / artAspect;
  const inset = 0.1 * T.MathUtils.smoothstep(row, 0.57, 0.7) + 0.07 * T.MathUtils.smoothstep(row, 0.77, 0.92);
  const dx = Math.abs(x) * width;
  const center = 0.55;
  const edge = (x > 0 ? 1 - center : center) - inset;
  const outside = Math.max(0, dx - 0.25) / (0.5 * width - 0.25);
  const offset = Math.min(0.25, dx) + outside * (edge - 0.25);
  // Below the rim spread the spare width across the whole pavement again.
  const rim = center + Math.sign(x) * offset;
  const paving = 0.5 + x * (1 - 2 * inset);
  return [T.MathUtils.lerp(rim, paving, T.MathUtils.smoothstep(row, 0.75, 0.91)), Math.min(0.92, row)];
}

export function mapStage(surface, aspect, stage) {
  const uv = surface.geometry.attributes.uv;
  if (!uv) return; // The first resize supplies the grid.
  const fit = T.MathUtils.clamp(aspect / artAspect, 0.8, 1.22);
  let i = 0;
  for (const v of rows) {
    const bottom = Math.max(0, v - 0.706);
    const bend = Math.min(bottom, 0.05);
    const row = Math.min(0.818, v - 0.68 * (bottom - bend + 10 * bend * bend));
    const inset = 0.24 * T.MathUtils.smoothstep(v, 0.42, 0.78);
    for (const u of columns) {
      const x = (u < 0 ? -u : u > 1 ? 2 - u : u) - 0.5;
      const offset = x * (1 + (fit - 1) * (1 - 4 * x * x));
      const col = 0.5 + offset * (1 - inset * 4 * offset * offset);
      if (stage === 0 && v > fold) {
        const [sunX, sunY] = courtFloor(x, v, aspect);
        uv.setXY(i++, T.MathUtils.lerp(col, sunX, T.MathUtils.smoothstep(v, fold, 0.43)), 1 - sunY);
      } else uv.setXY(i++, col, 1 - row);
    }
  }
  uv.needsUpdate = true;
}

export function projectStage(cam, surface, stage = 0) {
  const origin = cam.position;
  const ray = (u, v) => new T.Vector3(u * 2 - 1, 1 - v * 2, 0.5).unproject(cam).sub(origin);
  const edge = ray(0.5, fold);
  const wallZ = origin.z - (origin.y * edge.z) / edge.y;
  const pos = [],
    index = [];
  rows.forEach((v, j) => {
    for (const u of columns) {
      const r = ray(u, v);
      const distance = v < fold ? (wallZ - origin.z) / r.z : -origin.y / r.y;
      const p = r.multiplyScalar(distance).add(origin);
      pos.push(p.x, p.y - 0.018, p.z);
    }
    if (j === 0) return;
    for (let i = 0; i < columns.length - 1; i++) {
      const k = j * columns.length + i;
      const prev = k - columns.length;
      index.push(prev, k, prev + 1, prev + 1, k, k + 1);
    }
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(rows.length * columns.length * 2), 2));
  geo.setIndex(index);
  surface.geometry.dispose();
  surface.geometry = geo;
  mapStage(surface, cam.aspect, stage);
}

export function scenery(scene) {
  // The painted wall is a backdrop. Render it first without hiding the distant
  // flock, lanterns or other real geometry behind the bend in the painting.
  const surface = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({ side: T.DoubleSide, depthWrite: false }),
  );
  surface.renderOrder = -10;
  scene.add(surface);
  return surface;
}

// A small distant flock glides across the open valley, behind the flags.
// Each wing has a shoulder, an elbow and a delayed tip in the same dynamic mesh.
export function valley(scene) {
  const geom = new T.BufferGeometry();
  const wings = new T.BufferAttribute(new Float32Array(5 * 2 * 6 * 3), 3).setUsage(T.DynamicDrawUsage);
  geom.setAttribute('position', wings);
  const flock = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({
      color: 0x3e3441,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  flock.material.forceSinglePass = true;
  flock.frustumCulled = false;
  scene.add(flock);
  flock.rotation.x = -0.459;
  const center = new T.Vector3(0, 1.025, 0);
  const away = new T.Vector3(0, -sin(0.459), -cos(0.459));
  return (stage, t, d) => {
    flock.visible = stage === 0;
    if (!flock.visible) return;
    flock.position.copy(center).addScaledVector(away, d * 0.57);
    flock.scale.setScalar(d / 29.7);
    const u = (t * 0.042 + 0.32) % 1;
    let i = 0;
    for (let j = 0; j < 5; j++) {
      const v = (j % 2 ? -1 : 1) * Math.ceil(j / 2);
      const x = u * 35 - 17 - j * 0.47,
        y = 4.38 + v * 0.27 + 0.38 * sin(t * 0.57 + j * 0.67);
      const size = 0.217 + 0.051 * sin(18 * j),
        phase = t * (6.68 - 0.32 * j) + j * 7;
      const flap = 0.58 + 0.39 * cos(1.83 * t + j * 0.27);
      for (const s of [-1, 1]) {
        const dx = s * size;
        const h = size * (0.3 + flap * 0.42 * sin(phase));
        const tip = size * (0.02 + flap * 0.9 * sin(phase - 0.71));
        wings.setXYZ(i++, x, y, 0);
        wings.setXYZ(i++, x + dx * 0.5, y + h, 0);
        wings.setXYZ(i++, x + dx * 0.5, y + h - size * 0.225, 0);
        wings.setXYZ(i++, x + dx * 0.5, y + h, 0);
        wings.setXYZ(i++, x + dx, y + tip, -0.072);
        wings.setXYZ(i++, x + dx * 0.5, y + h - size * 0.225, 0);
      }
    }
    wings.needsUpdate = true;
  };
}
