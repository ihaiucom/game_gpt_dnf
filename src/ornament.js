import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake rigid details into one coloured surface per moving part.
export function metalwork(parent, build, luminous = false) {
  const parts = [];
  function add(geo, tint, x = 0, y = 0, z = 0, rz = 0, rx = 0, ry = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (geo !== g) geo.dispose();
    g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    g.deleteAttribute('uv');
    const c = new T.Color(tint);
    const color = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < color.count; i++) color.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute('color', color);
    parts.push(g);
  }
  const gem = (c, x, y, z, w, h, d, rot = 0) => add(new T.OctahedronGeometry().scale(w, h, d), c, x, y, z, rot);
  const drum = (c, x, y, z, top, base, h, sides = 8) =>
    add(new T.CylinderGeometry(top, base, h, sides), c, x, y, z);
  const ring = (c, r, tube, x = 0, y = 0, z = 0) => add(new T.TorusGeometry(r, tube, 6, 80), c, x, y, z);
  build({ add, gem, drum, ring });
  const geometry = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  const mat = luminous
    ? new T.MeshBasicMaterial({ vertexColors: true })
    : new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.39, roughness: 0.39 });
  const obj = new T.Mesh(geometry, mat);
  parent.add(obj);
  return obj;
}
export function disposeGroup(root) {
  const used = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) used.add(o.geometry);
    if (o.material) used.add(o.material);
  });
  for (const item of used) item.dispose();
  root.removeFromParent();
}
