import * as T from 'three/webgpu';
const { sin, cos } = Math;

// Project the upper painting onto a distant plane. Only the walkable surface
// follows the floor. Blend the last sliver of paving over the horizon.
export function projectStage(cam, d, floor, horizon) {
  const origin = cam.position;
  const ray = (u, v) => new T.Vector3(u * 2 - 1, 1 - v * 2, 0.5).unproject(cam).sub(origin);
  const front = cam.getWorldDirection(new T.Vector3());
  function project(mesh, rows, distant) {
    const pos = [],
      tex = [],
      index = [],
      rgba = [];
    rows.forEach((v, j) => {
      // Reframe the paving with a perspective crop. Keep the horizon seam
      // registered, but never sample the painted props in the lower corners.
      const depth = v - 0.344;
      const scale = distant ? 1 : 1 / (1 + 0.6 * depth);
      for (const u of [-0.105, 0, 1, 1.105]) {
        const r = ray(u, v);
        const distance = distant ? (d * 2.32) / r.dot(front) : -origin.y / r.y;
        const p = r.multiplyScalar(distance).add(origin);
        pos.push(p.x, p.y - 0.018, p.z);
        const x = u < 0 ? -u : u > 1 ? 2 - u : u;
        tex.push(0.5 + (x - 0.5) * scale, 1 - (0.344 + depth * scale));
        rgba.push(1, 1, 1, distant ? 1 : Math.min(1, Math.max(0, (v - 0.344) / 0.035)));
      }
      if (j)
        for (let i = 0; i < 3; i++) {
          const k = j * 4 + i;
          index.push(k - 4, k, k - 3, k - 3, k, k + 1);
        }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
    if (!distant) geo.setAttribute('color', new T.Float32BufferAttribute(rgba, 4));
    geo.setIndex(index);
    mesh.geometry.dispose();
    mesh.geometry = geo;
  }
  project(horizon, [-0.09, 0.55], true);
  project(
    floor,
    Array.from({ length: 49 }, (_, i) => 0.344 + (i * 0.656) / 48),
    false,
  );
}
export function scenery(scene) {
  const horizon = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const floor = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, transparent: true }),
  );
  floor.material.forceSinglePass = true;
  floor.renderOrder = -10;
  scene.add(floor, horizon);
  return { horizon, floor };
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
