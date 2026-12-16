import * as T from 'three/webgpu';
import { viewZToPerspectiveDepth, positionView, cameraNear, cameraFar, uniform } from 'three/tsl';
let shape, portraits;

// Cylindrical UV unwrap. The facial planes narrow into the chin and the nose
// is part of the continuous surface, including in profile.
function headShape() {
  const points = [],
    uv = [],
    idx = [],
    n = 96;
  const sections = [
    [-0.137, 0.014, 0.016, 0.099],
    [-0.128, 0.061, 0.047, 0.074],
    [-0.105, 0.086, 0.081, 0.059],
    [-0.071, 0.117, 0.113, 0.043],
    [-0.041, 0.142, 0.134, 0.031],
    [-0.022, 0.156, 0.143, 0.023],
    [-0.011, 0.161, 0.148, 0.021],
    [0.006, 0.166, 0.151, 0.016],
    [0.026, 0.174, 0.155, 0.009],
    [0.062, 0.18, 0.157, 0.003],
    [0.11, 0.172, 0.155, -0.004],
    [0.156, 0.146, 0.134, -0.011],
    [0.198, 0.087, 0.081, -0.019],
    [0.221, 0.01, 0.012, -0.024],
  ];
  for (const [j, [y, w, d, x]] of sections.entries()) {
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * 2 * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a);
      const nose = 0.022 * Math.exp(-((a / 0.1) ** 2) - ((y + 0.021) / 0.026) ** 2);
      const k = points.length / 3;
      points.push(x + w * c + Math.max(0, c) * 0.021 * s * s + nose, y, d * s);
      uv.push(i / n, (y + 0.137) / 0.358);
      if (i && j) idx.push(k - n - 2, k - 1, k, k, k - n - 1, k - n - 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function paintFace(blink) {
  const cv = document.createElement('canvas');
  cv.width = 1536;
  cv.height = 768;
  const g = cv.getContext('2d');
  g.translate(768, 0);
  const fill = (color, d) => {
    g.fillStyle = color;
    g.fill(new Path2D(d));
  };
  const oval = (color, x, y, w, h) => {
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  const base = g.createLinearGradient(0, 0, 0, 768);
  for (const [p, c] of [
    [0, '#b5636d'],
    [0.38, '#d8897d'],
    [0.53, '#ffe1c4'],
    [0.71, '#ffdbc1'],
    [0.97, '#ffc8aa'],
    [1, '#a74652'],
  ])
    base.addColorStop(p, c);
  g.fillStyle = base;
  g.fillRect(-768, 0, 1536, 768);
  for (const s of [1, -1]) {
    g.save();
    g.scale(s, 1);
    fill('#b05e6b69', 'M0 225 L0 289 Q111 367 181 281 L246 407 L322 602 L107 759 L322 665 L768 756 V0 H0Z');
    const blush = g.createRadialGradient(173, 513, 0, 173, 513, 92);
    blush.addColorStop(0, '#f96d6c5e');
    blush.addColorStop(1, '#ff8e8500');
    oval(blush, 173, 513, 110, 101);
    fill('#41203c', 'M38 352 Q132 312 213 267 Q178 310 48 368Z');
    fill('#a55350', 'M52 390 Q143 344 207 355 Q150 357 52 395Z');
    if (blink) fill('#25182d', 'M40 431 Q122 467 229 415 Q169 479 40 439Z');
    else {
      const eyes = 'M40 422 Q127 367 213 388 Q203 457 150 471 Q79 472 40 422Z';
      fill('#fff9ed', eyes);
      g.save();
      g.clip(new Path2D(eyes));
      fill('#b5b4cf', 'M22 389 Q147 341 223 387 L200 411 Q110 391 20 442Z');
      oval('#11102b', 118, 416, 50, 62);
      const iris = g.createLinearGradient(0, 392, 0, 470);
      iris.addColorStop(0, '#17254c');
      iris.addColorStop(0.43, '#11669f');
      iris.addColorStop(0.83, '#16dfff');
      iris.addColorStop(1, '#edfffb');
      oval(iris, 117, 417, 42, 53);
      oval('#091332', 115, 410, 21, 36);
      oval('#ffffff', 94, 398, 14, 15);
      oval('#baffff', 140, 446, 9, 7);
      g.restore();
      fill('#24142b', 'M33 416 Q117 358 196 367 L240 342 L220 374 L249 367 L208 407 Q189 370 38 432Z');
      fill('#24142b', 'M203 407 Q209 441 158 469 Q205 458 219 391Z');
      fill('#793943', 'M61 450 Q98 477 135 471 Q108 482 61 450Z');
    }
    g.restore();
  }
  fill('#ba6853', 'M7 479 L-17 520 L11 527 L-4 517Z');
  fill('#fff8d8', 'M3 447 L-2 499 L10 490Z');
  fill('#612739', 'M-62 604 Q-39 593 -9 596 L55 586 Q32 602 -11 605 Q-32 602 -62 604Z');
  fill('#fff1db', 'M-28 622 Q4 631 35 618 Q3 642 -28 622Z');
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function makeFace(parent) {
  shape ??= headShape();
  if (typeof document !== 'undefined') portraits ??= [paintFace(false), paintFace(true)];
  const mat = new T.MeshBasicNodeMaterial({ map: portraits?.[0] ?? null, side: T.DoubleSide });
  const bias = uniform(0);
  mat.depthNode = viewZToPerspectiveDepth(positionView.z, cameraNear, cameraFar).sub(bias);
  const face = new T.Mesh(shape, mat);
  parent.add(face);
  return {
    update(t, a, front) {
      bias.value = front ? 0.00136 : 0;
      const blink = ((t + 1.31 + 0.15 * Math.sin(t * 1.61)) % 3.74 < 0.093 && !a.act) || a.stun > 0.1;
      if (portraits) mat.map = portraits[blink ? 1 : 0];
    },
    dispose() {
      mat.dispose();
    },
  };
}
