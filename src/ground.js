import * as T from 'three/webgpu';
import { clamp } from './combat.js';

// The drawn unit radius stays on the collision ellipse. Extra texture space
// holds only the soft halo outside its edge.
const extent = 1.16;
const sheet = new T.PlaneGeometry(2 * extent, 2 * extent);
const tau = 2 * Math.PI;

function decal(paint, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const unit = (size * 0.5) / extent;
  ctx.translate(size / 2, size / 2);
  ctx.scale(unit, unit);
  const field = (stops) => {
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, extent);
    for (const [r, col] of stops) gradient.addColorStop(r / extent, col);
    ctx.fillStyle = gradient;
    ctx.fillRect(-extent, -extent, 2 * extent, 2 * extent);
  };
  function stroke(radius, angle, span, width, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const side of [1, -1]) {
      for (let j = 0; j <= 72; j++) {
        const u = side > 0 ? j / 72 : 1 - j / 72;
        const a = angle + span * (u - 0.5),
          r = radius + side * width * Math.sin(u * Math.PI) ** 1.35;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    }
    ctx.closePath();
    ctx.fill();
  }
  paint(ctx, field, stroke);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function groundMaps() {
  const mark = decal((ctx, field, stroke) => {
    field([
      [0, '#ffffff00'],
      [0.48, '#ffffff07'],
      [0.78, '#ffffff31'],
      [0.92, '#ffffff71'],
      [0.97, '#ffffff45'],
      [1.11, '#ffffff00'],
    ]);
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3;
      stroke(0.943, a, 1.98, 0.023, '#ffffffdc');
      stroke(0.898, a - 0.33, 1.53, 0.009, '#ffffffae');
      stroke(0.971, a + 0.13, 1.38, 0.011, '#ffffffa0');
    }
  });
  const glints = decal((ctx, field, stroke) => {
    for (const a of [0, Math.PI]) {
      stroke(0.944, a, 1.71, 0.018, '#edffffff');
      stroke(0.942, a + 0.37, 0.93, 0.037, '#deffff77');
      stroke(0.844, a + 0.26, 0.94, 0.009, '#fff');
    }
  });
  const danger = decal((ctx, field, stroke) => {
    field([
      [0, '#b709223e'],
      [0.56, '#cd0a1e3b'],
      [0.83, '#d0091b5c'],
      [0.946, '#e91c2581'],
      [0.978, '#ff4829b8'],
      [0.993, '#ff9743ef'],
      [0.999, '#ffdb8aff'],
      [1.006, '#fd4124b0'],
      [1.013, '#7a011c7d'],
      [1.058, '#ff202500'],
    ]);
    for (let i = 0; i < 4; i++) {
      const a = (i * tau) / 4;
      stroke(0.987, a, 1.47, 0.016, '#ffd392ca');
      stroke(0.942, a, 0.98, 0.004, '#ff946d9d');
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0.88, 0);
      ctx.lineTo(0.986, -0.029);
      ctx.lineTo(0.958, 0);
      ctx.lineTo(0.986, 0.029);
      ctx.closePath();
      ctx.fillStyle = '#ffcc82dc';
      ctx.fill();
      ctx.restore();
    }
  }, 768);
  const pulse = decal((ctx, field, stroke) => {
    field([
      [0, '#ff35123b'],
      [0.53, '#fc281640'],
      [0.8, '#ff301855'],
      [0.912, '#ff562689'],
      [0.978, '#ff9443ce'],
      [0.999, '#ffdf8ff5'],
      [1.015, '#ff803890'],
      [1.092, '#ff282400'],
    ]);
    for (let i = 0; i < 6; i++) stroke(0.98, (tau * i) / 6, 1.01, 0.017, '#fff4bfde');
  });
  return { mark, glints, danger, pulse };
}

function layer(g, map, tint, y, order, add = false) {
  const mat = new T.MeshBasicMaterial({
    map,
    color: tint,
    transparent: true,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
  });
  const mesh = new T.Mesh(sheet, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = order;
  g.add(mesh);
  return mesh;
}
export function locator(g, maps, elite) {
  const ink = elite ? 0xff814b : 0x32dcff;
  const shade = layer(g, maps.mark, elite ? 0x82222a : 0x075381, 0.008, 6);
  const glow = layer(g, maps.mark, ink, 0.012, 7, true);
  const sweep = layer(g, maps.glints, elite ? 0xff9253 : 0xa6ffff, 0.014, 8, true);
  return (actor, time) => {
    const height = clamp((actor.y + actor.arc) * 0.51);
    const land = clamp(actor.land / 0.19);
    const gait = actor.gait;
    const radius = (elite ? 0.729 : 0.763) * (1 + 0.017 * Math.sin(time * 3.4) + 0.106 * land - 0.11 * height);
    const alpha = (elite ? 0.46 : 0.84) + height * 0.15 + land * 0.17;
    for (const m of [shade, glow, sweep]) m.scale.setScalar(radius);
    shade.rotation.z = glow.rotation.z = 0.23 * Math.sin(time * 1.64);
    shade.material.opacity = alpha * 0.79;
    glow.material.opacity = alpha;
    sweep.rotation.z = -time * 1.53 - actor.step * 0.085;
    sweep.material.opacity = (elite ? 0.29 : 0.58) + gait * 0.16 + land * 0.29;
  };
}
export function warning(maps, b) {
  const g = new T.Group();
  const zone = layer(g, maps.danger, 0xffffff, 0.018, 12);
  const front = layer(g, maps.pulse, 0xffffff, 0.022, 13);
  const last = layer(g, maps.glints, 0xffce72, 0.023, 14, true);
  last.scale.setScalar(1 / 0.944);
  g.update = (progress) => {
    const q = clamp(progress),
      urgent = q ** 4;
    // Fill and edge follow the same simulation clock as the hit test.
    zone.material.opacity = 0.75 + 0.18 * clamp(q * 9) + urgent * 0.07;
    front.material.opacity = 0.67 + 0.28 * urgent;
    front.scale.setScalar(q);
    front.rotation.z = -q * 1.87;
    last.rotation.z = q * 3.04;
    last.material.opacity = 0.29 + 0.69 * urgent;
  };
  g.place = (area) => {
    g.position.set(area.x, 0, area.z);
    g.scale.set(area.rx, 1, area.rz);
    g.update(0);
    return g;
  };
  g.place(b);
  return g;
}
