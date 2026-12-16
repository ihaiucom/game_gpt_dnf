import * as T from 'three/webgpu';

// For each bone, enclose all vertices it influences in bind space. A blended
// vertex is a convex combination of the projected points for its bones.
const bounds = new WeakMap();
const point = new T.Vector3();
function envelopes(mesh) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const boxes = mesh.skeleton.bones.map(() => new T.Box3());
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) > 0) boxes[skinIndex.getComponent(i, j)].expandByPoint(point);
    }
  }
  const result = [];
  for (const [index, box] of boxes.entries()) {
    if (box.isEmpty()) continue;
    const center = box.getCenter(new T.Vector3());
    const half = box.getSize(new T.Vector3()).multiplyScalar(0.5);
    result.push({ index, center, half });
  }
  bounds.set(mesh.geometry, result);
  return result;
}

// The receiver remains at its original elevation. Clip only empty parts of
// the floor, keeping the real shadow map, its PCF kernel and its resolution.
const width = 30,
  depth = 19,
  columns = 60,
  step = width / columns;
const skin = new T.Matrix4();
export function shadowFloor(models, light) {
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(columns * 12), 3).setUsage(T.DynamicDrawUsage);
  const normal = new T.BufferAttribute(new Float32Array(columns * 12), 3);
  const indices = [];
  for (let i = 0; i < columns * 4; i += 4) {
    indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    for (let j = 0; j < 4; j++) normal.setY(i + j, 1);
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('normal', normal);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), Math.hypot(width, depth) / 2);
  const floor = new T.Mesh(geometry, new T.ShadowMaterial({ color: 0x170f28, opacity: 0.42, depthWrite: false }));
  floor.position.y = -0.006;
  floor.receiveShadow = true;
  floor.frustumCulled = false;
  const front = new Float32Array(columns),
    back = new Float32Array(columns);
  floor.updateFootprint = () => {
    const l = light.position,
      tx = -l.x / l.y,
      tz = -l.z / l.y;
    const { radius, mapSize, camera, normalBias } = light.shadow;
    const texel = Math.max((camera.right - camera.left) / mapSize.x, (camera.top - camera.bottom) / mapSize.y);
    const pad = ((radius + 2) * texel * l.length()) / l.y + Math.abs(normalBias);
    front.fill(depth / 2);
    back.fill(-depth / 2);
    for (const { mesh } of models.values()) {
      let minX = Infinity,
        minZ = Infinity,
        maxX = -Infinity,
        maxZ = -Infinity;
      const { bones, boneInverses } = mesh.skeleton;
      for (const { index, center, half } of bounds.get(mesh.geometry) ?? envelopes(mesh)) {
        const e = skin.multiplyMatrices(bones[index].matrixWorld, boneInverses[index]).elements;
        point.copy(center).applyMatrix4(skin);
        const x = point.x + tx * (point.y - floor.position.y);
        const z = point.z + tz * (point.y - floor.position.y);
        const dx =
          half.x * Math.abs(e[0] + tx * e[1]) +
          half.y * Math.abs(e[4] + tx * e[5]) +
          half.z * Math.abs(e[8] + tx * e[9]);
        const dz =
          half.x * Math.abs(e[2] + tz * e[1]) +
          half.y * Math.abs(e[6] + tz * e[5]) +
          half.z * Math.abs(e[10] + tz * e[9]);
        minX = Math.min(minX, x - dx);
        maxX = Math.max(maxX, x + dx);
        minZ = Math.min(minZ, z - dz);
        maxZ = Math.max(maxZ, z + dz);
      }
      const start = Math.max(0, Math.floor((minX - pad + width / 2) / step));
      const end = Math.min(columns, Math.ceil((maxX + pad + width / 2) / step));
      for (let i = start; i < end; i++) {
        front[i] = Math.min(front[i], Math.max(-depth / 2, minZ - pad));
        back[i] = Math.max(back[i], Math.min(depth / 2, maxZ + pad));
      }
    }
    // Merge adjacent strips. Overlapping shadows always blend just once.
    let count = 0;
    for (let i = 0; i < columns; i++) {
      if (front[i] >= back[i]) continue;
      const left = i * step - width / 2;
      while (i + 1 < columns && front[i] === front[i + 1] && back[i] === back[i + 1]) i++;
      const right = (i + 1) * step - width / 2;
      positions.setXYZ(count++, left, 0, front[i]);
      positions.setXYZ(count++, left, 0, back[i]);
      positions.setXYZ(count++, right, 0, front[i]);
      positions.setXYZ(count++, right, 0, back[i]);
    }
    geometry.setDrawRange(0, (count / 4) * 6);
    positions.needsUpdate = true;
  };
  return floor;
}
