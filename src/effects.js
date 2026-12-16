import { clamp } from './combat.js';
const PI = Math.PI,
  TAU = PI * 2,
  rand = (a, b) => a + (b - a) * Math.random();
const tones = {
  cut1: '#80faff',
  cut2: '#40caff',
  cut3: '#5da8ff',
  cut4: '#ffd970',
  air: '#58f4ff',
  rise: '#34cfff',
  spin: '#ca80ff',
  pierce: '#ffce46',
  return: '#3bfaff',
  quake: '#ff501b',
  ult: '#ffe269',
  dash: '#68eaff',
};
const decay = (k) => 1 - (1 - k) ** 3;
function glow(c, x, y, size, col, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, size);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.14, col);
  g.addColorStop(0.52, col + '55');
  g.addColorStop(1, col + '00');
  c.globalAlpha = a;
  c.fillStyle = g;
  c.fillRect(x - size, y - size, size * 2, size * 2);
}
function line(c, x, y, X, Y, w, col) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}
function ring(c, x, y, r, k, col, w) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.beginPath();
  c.ellipse(x, y, r, r * k, 0, 0, TAU);
  c.stroke();
}
function text(c, str, x, y, px, col, bold = true) {
  c.font = (bold ? 'italic 900 ' : 'bold ') + px + 'px Arial, "Microsoft YaHei", sans-serif';
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(2, px * 0.145);
  c.strokeStyle = '#210e19';
  c.strokeText(str, x, y + 0.8);
  c.fillStyle = col;
  c.fillText(str, x, y);
}
// The three strikes overlap. Keep the brightest part just behind each point,
// and let the fine strands dissolve into the previous strike instead of stacking.
function meteorTrail(c, m, q, index) {
  const fade = (1 - q) ** 1.18;
  const head = 1.3 + 0.55 * decay(q);
  const tail = -3.65 + 1.55 * q * q;
  c.scale(m, m);
  c.save();
  c.scale(1, 0.16);
  glow(c, head - 1.85, 0, 3.1, '#ff9b24', 0.34 * fade);
  c.restore();
  const gold = c.createLinearGradient(tail, 0, head, 0);
  gold.addColorStop(0, '#ff872000');
  gold.addColorStop(0.23, '#ff9c2944');
  gold.addColorStop(0.56, '#ffca4cd8');
  gold.addColorStop(0.86, '#fff4adff');
  gold.addColorStop(1, '#fffad300');
  c.fillStyle = gold;
  function strand(start, y, end, width, opacity) {
    const mid = start + (end - start) * 0.62;
    const bend = y * 0.43;
    c.globalAlpha = opacity * fade;
    c.beginPath();
    c.moveTo(start, y);
    c.quadraticCurveTo(mid, bend - width, end, 0);
    c.quadraticCurveTo(mid, bend + width, start, y);
    c.fill();
  }
  const spread = (index % 2 ? -1 : 1) * (1 - 0.45 * q);
  strand(tail + 0.47, -0.42 * spread, head - 0.42, 0.037, 0.72);
  strand(tail, -0.19 * spread, head, 0.044, 0.9);
  strand(tail + 0.23, 0.16 * spread, head - 0.15, 0.042, 0.87);
  strand(tail + 0.72, 0.37 * spread, head - 0.6, 0.034, 0.67);
  strand(tail, 0, head, 0.18, 0.24);
  strand(tail, 0, head, 0.074, 1);
  glow(c, head - 0.56, 0, 0.87, '#ffbc39', 0.72 * fade);
}
function crescent(c, r, rot, aspect, start, end, q, col, w) {
  // A tapered band with varying curvature, a luminous edge and a secondary wake.
  c.save();
  c.rotate(rot);
  c.scale(1, aspect);
  const head = start + (end - start) * clamp(q * 2.9),
    tail = start + (end - start) * clamp((q - 0.15) * 1.1);
  function arc(radius, thickness, offset, tint, alpha) {
    c.globalAlpha = alpha * (1 - q ** 1.65);
    c.beginPath();
    for (let j = 0; j <= 34; j++) {
      const a = tail + ((head - tail) * j) / 34 + offset;
      c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    for (let j = 34; j >= 0; j--) {
      const a = tail + ((head - tail) * j) / 34 + offset,
        d = radius - thickness * Math.pow(Math.sin((PI * j) / 34), 0.65);
      c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    c.closePath();
    c.fillStyle = tint;
    c.fill();
  }
  arc(r, w * 2, 0, col, 0.25);
  arc(r, w * 0.86, 0, col, 0.96);
  arc(r, w * 0.24, 0, '#ffffff', 1);
  arc(r * 1.058, w * 0.087, -0.16, col, 0.94);
  arc(r * 0.79, w * 0.12, 0.15, '#ffffff', 0.8);
  c.restore();
}
// A sharp leading edge followed by tapered secondary shards. All angles use
// the strike's local basis and the projected contact position.
function flare(c, f, m, q) {
  const v = 1 - q,
    k = f.weight || 0.43,
    r = m * (0.59 + k * 0.58),
    ease = decay(q),
    col = f.col;
  const a =
    f.n === 'rise'
      ? -1.224
      : f.n === 'quake'
        ? 1.39
        : f.n === 'cut2'
          ? -0.55
          : f.n === 'ult'
            ? f.index * 2.402
            : 0.28 - f.index * 0.71;
  c.rotate(a);
  glow(c, 0, 0, r * 1.56, col, 0.64 * v);
  for (let i = 0; i < 16; i++) {
    const ray = i < 2 ? i * PI : Math.sin(i * 7.79 + f.seed) * PI;
    const l = r * (i < 2 ? 2.42 : i % 3 === 0 ? 1.25 : 0.43 + 0.48 * Math.sin(33 * i) ** 2) * (0.69 + ease * 0.39);
    const d = i < 2 ? m * 0.082 : m * (i % 3 ? 0.024 : 0.045);
    c.save();
    c.rotate(ray);
    c.globalAlpha = v ** 1.52 * (i < 2 ? 0.96 : 0.81);
    c.fillStyle = i % 3 === 2 ? col : '#fff8db';
    c.beginPath();
    c.moveTo(0, -d);
    c.lineTo(l, -d * 0.1);
    c.lineTo(l * 0.56, d * 0.16);
    c.lineTo(0, d);
    c.fill();
    if (i >= 2) {
      const x = l * (0.8 + ease * 0.68);
      c.globalAlpha = 0.87 * v;
      c.fillStyle = i % 2 ? col : '#ffffff';
      c.beginPath();
      c.moveTo(x, -0.042 * r);
      c.lineTo(x + 0.39 * r, 0);
      c.lineTo(x, 0.043 * r);
      c.lineTo(x - 0.107 * r, 0);
      c.fill();
    }
    c.restore();
  }
  glow(c, 0, 0, r * 0.55, '#fff3cb', v * 0.85);
  c.globalAlpha = 0.78 * v;
  c.scale(1, 0.47);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(0, 0, r * (0.28 + 0.89 * ease), (i * PI) / 2 + q, (i * PI) / 2 + q + 1.18);
    c.lineWidth = m * 0.036 * v;
    c.strokeStyle = i % 2 ? col : '#f8fbff';
    c.stroke();
  }
}
function shockLines(c, x, y, w, h, strength, seed) {
  c.save();
  c.translate(x, y);
  c.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const a = i * 2.399 + seed,
      dx = Math.cos(a) * w,
      dy = Math.sin(a) * h;
    const cut = 0.33 + 0.224 * Math.cos(i * 72) ** 2;
    c.globalAlpha = strength * (i % 5 === 0 ? 0.32 : 0.113);
    line(c, dx * cut, dy * cut, dx * 1.2, dy * 1.2, h * (i % 4 ? 0.0019 : 0.005), i % 2 ? '#eeffff' : '#89abff');
  }
  c.restore();
}
// Arcs on the caster announce the move, but the cuts should cross each actual
// victim. Keep a fading trail at the old contact, even if the victim is launched.
function faultLine(c, f, m, q) {
  const phase = clamp(q * 4),
    r = m * (1.35 + phase * 2.78),
    v = (1 - q) ** 1.5;
  const col = f.index % 2 ? '#44bdff' : '#ffc14a';
  c.rotate(0.21 + f.index * 2.39);
  c.globalCompositeOperation = 'source-over';
  const blade = c.createLinearGradient(-r, 0, r, 0);
  for (const [p, tone] of [
    [0, col + '00'],
    [0.15, col + '44'],
    [0.37, col],
    [0.56, '#ffffff'],
    [0.76, col],
    [1, col + '00'],
  ])
    blade.addColorStop(p, tone);
  for (const [width, opacity] of [
    [0.26, 0.34],
    [0.114, 0.87],
    [0.034, 1],
  ]) {
    c.globalAlpha = opacity * v;
    c.fillStyle = width < 0.1 ? '#ffffff' : blade;
    c.beginPath();
    c.moveTo(-r, 0);
    c.lineTo(m * 0.36, -m * width * v);
    c.lineTo(r * 1.27, 0);
    c.lineTo(0, m * width * v);
    c.fill();
  }
  c.globalCompositeOperation = 'lighter';
  glow(c, 0, 0, 1.52 * m, col, 0.84 * v);
  for (let j = 0; j < 12; j++) {
    const t = j / 12,
      sgn = j % 2 ? 1 : -1;
    const x = sgn * t * r * 0.84,
      y = sgn * (0.105 + Math.sin(f.seed + j * 3.7) * 0.089) * m;
    c.globalAlpha = v * 0.61;
    line(c, x, y, x + sgn * 0.74 * m, y * (1 + q), 0.016 * m, j % 3 ? col : '#fff');
  }
}
function orbitSeal(c, x, y, m, phase) {
  const alpha = clamp(phase * 4) * clamp((2.21 - phase) * 2.25);
  c.save();
  c.translate(x, y);
  c.scale(1, 0.429);
  c.rotate(phase * 0.79);
  c.globalAlpha = 0.78 * alpha;
  const r = m * (1.56 + clamp(phase * 3) * 0.63);
  ring(c, 0, 0, r, 1, '#ffcf72', m * 0.022);
  ring(c, 0, 0, r * 0.87, 1, '#e5acff', m * 0.019);
  for (let j = 0; j < 24; j++) {
    c.rotate(PI / 12);
    line(c, r * 0.91, 0, r * (j % 3 ? 0.96 : 1.064), 0, m * 0.026, '#fff2af');
    if (j % 3 === 0) {
      c.beginPath();
      c.moveTo(r * 1.29, 0);
      c.lineTo(r * 0.77, -m * 0.096);
      c.lineTo(r * 0.89, 0);
      c.lineTo(r * 0.77, m * 0.096);
      c.closePath();
      c.fillStyle = '#ffcf61';
      c.fill();
    }
  }
  c.restore();
}
function eruption(c, m, idx, q) {
  const ease = decay(q),
    v = 1 - q;
  for (let j = -7; j <= 7; j++) {
    const dx = j * 0.38 * m,
      dy = -m * (0.63 + 1.85 * Math.cos(j * 5.13 + idx) ** 2) * ease;
    const x = dx * 1.34,
      y = dy + m * 0.46;
    const drift = Math.cos(j * 4.7 + idx) * m * 0.246;
    c.save();
    c.translate(dx, 0.91 * m + drift);
    const g = c.createLinearGradient(0, 0, 0, dy);
    g.addColorStop(0, '#fffcd9');
    g.addColorStop(0.15, '#ffab31');
    g.addColorStop(0.6, '#ff4608');
    g.addColorStop(1, '#ae0a1100');
    c.globalAlpha = 0.9 * v;
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(-m * 0.27, 0);
    c.lineTo((x - dx) * 0.53 - m * 0.095, y * 0.72);
    c.lineTo(x - dx, dy - 0.41 * m);
    c.lineTo((x - dx) * 0.63 + m * 0.09, y * 0.65);
    c.lineTo(m * 0.27, 0);
    c.fill();
    line(c, 0, 0, (x - dx) * 0.67, y * 0.71, 0.029 * m * v, '#fff9ad');
    glow(c, 0, 0, m * (0.64 + 0.21 * Math.cos(j)), j % 2 ? '#ff6915' : '#ff3110', 0.39 * v);
    for (let i = 0; i < 3; i++) {
      const px = dx * 0.47 * ease + m * Math.sin(j * 7 + i) * 0.36,
        py = dy * (1.18 + i * 0.27);
      c.globalAlpha = v * 0.86;
      line(c, px, py, px + dx * 0.043, py - 0.14 * m, 0.026 * m, '#ffb63c');
    }
    c.restore();
  }
}
export class Effects {
  constructor(canvas, world) {
    this.c = canvas.getContext('2d');
    this.world = world;
    this.reset();
    this.dust = Array.from({ length: 27 }, () => [Math.random(), Math.random(), rand(0.4, 1.9), rand(0, 6.3)]);
  }
  reset() {
    this.fx = [];
    this.sparks = [];
    this.numbers = [];
    this.trail = [];
    this.flash = 0;
    this.punch = null;
    this.red = 0;
    this.ult = 0;
  }
  resize(w, h, pix) {
    const c = this.c;
    c.canvas.width = w * pix;
    c.canvas.height = h * pix;
    c.setTransform(pix, 0, 0, pix, 0, 0);
    this.w = w;
    this.h = h;
  }
  add(type, p, life, col) {
    this.fx.push({
      type,
      x: p.x,
      y: p.y || 0,
      z: p.z,
      face: p.face || 1,
      n: p.name,
      index: p.i || 0,
      force: p.force || 0.6,
      weight: p.weight,
      seed: rand(0, 6.28),
      t: 0,
      life,
      col,
      rx: p.rx,
      rz: p.rz,
    });
  }
  burst(p, col, count, power) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU),
        speed = rand(2, 10) * power;
      this.sparks.push({
        x: p.x,
        y: p.y,
        z: p.z,
        dx: Math.cos(a) * speed,
        dy: Math.sin(a) * speed + 3,
        dz: rand(-3, 3),
        t: 0,
        life: rand(0.17, 0.48),
        col: i % 3 ? col : '#ffffff',
        w: rand(0.012, 0.049),
      });
    }
    if (this.sparks.length > 370) this.sparks.splice(0, this.sparks.length - 370);
  }
  event(type, p) {
    const col = tones[p?.name] || '#85faff';
    if (type === 'stage') this.reset();
    if (type === 'beat') {
      this.punch = { ...p, age: 0 };
      this.flash = Math.min(0.142, 0.016 + p.weight * 0.089);
    }
    if (type === 'swing') {
      if (['ult', 'pierce', 'quake'].includes(p.name))
        this.add('slash', p, p.name === 'ult' ? 0.36 : p.name === 'quake' ? 0.5 : 0.255, col);
      if (p.name === 'quake' || (p.name === 'ult' && p.last)) {
        this.add('shock', p, 0.54, col);
        this.burst({ ...p, y: 0.31 }, col, 44, 1.5);
      }
    }
    if (type === 'jump' || type === 'land') {
      this.add(type, p, type === 'jump' ? 0.23 : 0.28, '#9eeaff');
      Object.assign(this.fx.at(-1), { drift: p.face * p.travelX * 0.073, weight: p.impact });
    }
    if (type === 'dash') {
      this.add(type, p, 0.33, col);
      Object.assign(this.fx.at(-1), { dx: p.act.dx, dz: p.act.dz });
    }
    if (type === 'recall') {
      this.add('recall', p, 0.471, '#54ddff');
      Object.assign(this.fx.at(-1), { toX: p.toX, toZ: p.toZ });
    }
    if (type === 'rage') {
      this.add('shock', p, 0.73, '#fe4518');
      this.burst({ ...p, y: 1.6 }, '#ff6422', 64, 2.5);
    }
    if (type === 'ultimate') this.ult = 2.38;
    if (type === 'hit' || type === 'hurt') {
      const hurt = type === 'hurt',
        tone = hurt ? '#ff501e' : p.crit ? '#ffb42f' : col;
      if (hurt) {
        this.red = 0.43;
        p = { ...p, y: p.y + 1.15, force: 0.6 };
      }
      this.add('hit', p, 0.178 + 0.067 * (p.weight || 0.5), tone);
      this.burst(p, tone, Math.ceil(13 + p.force * 23), 0.9 + p.force * 0.72);
      if (p.name === 'ult') this.add('cut', p, 0.41, tone);
      if (p.name === 'ult' && p.last) this.add('beam', p, 0.61, '#ffae26');
      const nearby = this.numbers.filter(
        (f) => !f.special && f.t < 0.51 && Math.abs(p.x - f.x) < 1.1 && Math.abs(p.z - f.z) < 1.9,
      );
      // Pick the least recently occupied column. Leave a little more space for
      // a critical number, which has both a caption and a larger font.
      const columns = [0, 0.94, -0.94];
      const column = columns.find((x) => !nearby.some((f) => f.column === x)) ?? nearby[0].column;
      for (const f of nearby) {
        if (f.column === column) f.oy += 0.54;
        if (p.counter && f.counter) f.hideTag = true;
      }
      this.numbers.push({
        ...p,
        t: 0,
        life: p.crit ? 0.92 : 0.74,
        column,
        ox: column + rand(-0.064, 0.064),
        oy: rand(0, 0.13),
        col: hurt ? '#ff624e' : p.crit ? '#ffcd48' : '#ffffff',
        label: (hurt ? '−' : '') + p.dmg,
      });
    }
    if (type === 'heal' || type === 'break' || type === 'perfect') {
      const green = type === 'heal',
        tone = green ? '#73ffbd' : '#ffdf70';
      this.numbers.push({
        ...p,
        y: p.y + 1.65,
        t: 0,
        life: 1.1,
        ox: 0,
        oy: 0.35,
        col: tone,
        label: green ? '+' + p.gain : type === 'break' ? '破韧' : '完美闪避',
        special: true,
      });
      this.add('shock', p, 0.37, tone);
      this.burst({ ...p, y: 1 }, tone, 20, 0.81);
    }
    if (type === 'impact') {
      const pos = {
        x: p.x,
        z: p.z,
        y: 0.03,
        force: p.owner.elite ? 1 : 0.6,
        face: p.owner.face,
        name: p.pattern,
        rx: p.rx,
        rz: p.rz,
      };
      this.add('enemy', pos, 0.32, '#ff4933');
      this.burst(pos, '#ff6b38', 20, 1.1);
    }
  }
  draw(game, dt, time) {
    const c = this.c,
      w = this.w,
      h = this.h,
      world = this.world;
    const P = (x, y, z) => world.screen(x, y, z);
    const m = Math.min(w / 18, h / 10);
    c.clearRect(0, 0, w, h);
    c.save();
    this.ult = Math.max(0, this.ult - dt);
    this.red = Math.max(0, this.red - dt);
    this.flash *= Math.exp(-dt * 16);
    if (this.punch) {
      const p = this.punch,
        q = clamp(p.age / (0.095 + 0.102 * p.weight)),
        [x, y] = P(p.x, p.y, p.z);
      p.age += dt;
      const power = (1 - q) ** 2 * clamp(p.weight);
      const shade = c.createRadialGradient(x, y, m * 0.39, x, y, h * 0.77);
      shade.addColorStop(0, '#150c2600');
      shade.addColorStop(0.49, '#100c31ac');
      shade.addColorStop(1, '#080719');
      c.globalAlpha = power * 0.59;
      c.fillStyle = shade;
      c.fillRect(0, 0, w, h);
      if (p.weight > 0.65) shockLines(c, x, y, w, h, power * world.shake, p.i);
      if (q === 1) this.punch = null;
    }
    if (this.ult > 0) {
      c.fillStyle = '#100821';
      c.globalAlpha = 0.4 * clamp(this.ult * 2);
      c.fillRect(0, 0, w, h);
    }
    c.globalCompositeOperation = 'lighter';
    if (this.ult > 0) {
      const [x, y] = P(game.hero.x, 0, game.hero.z);
      orbitSeal(c, x, y, m, 2.38 - this.ult);
    }
    if (game.stage !== 2) {
      c.save();
      c.transform(1, 0, -0.57, 1, 0, 0);
      for (const offset of [0.24, 0.33, 0.83]) {
        const x = w * offset + Math.sin(time * 0.39 + offset * 12) * m * 0.73;
        const band = c.createLinearGradient(x, 0, x + m * 1.74, 0);
        band.addColorStop(0, '#fff7d900');
        band.addColorStop(0.33, game.stage ? '#66eaff' : '#fff4b7');
        band.addColorStop(1, '#fff7d900');
        c.globalAlpha = 0.029 + 0.016 * Math.sin(time * 0.68 + offset * 9);
        c.fillStyle = band;
        c.fillRect(x, 0, 1.74 * m, h);
      }
      c.restore();
    }
    for (const [a, b, d, k] of this.dust) {
      const u = (a + time * d * 0.015) % 1,
        v = (b + 2 + (game.stage === 0 ? 0.036 : -0.037) * time * d) % 1;
      const x = u * w + 15 * Math.sin(time + k),
        y = v * h;
      c.globalAlpha = 0.18 + 0.149 * Math.sin(time * 1.4 + k);
      c.fillStyle = game.stage === 1 ? '#a1ebff' : '#ff9944';
      c.beginPath();
      c.ellipse(x, y, d * m * 0.023, d * m * 0.012, k + time * 0.88, 0, TAU);
      c.fill();
    }
    if (game.hero.anchor) {
      const h = game.hero,
        a = h.anchor;
      const src = P(a.x, 0.47, a.z),
        dest = P(h.x, 0.84 + h.y, h.z);
      c.save();
      c.globalAlpha = 0.52 * clamp(a.left * 5);
      c.setLineDash([0.12 * m, 0.083 * m]);
      c.lineDashOffset = -time * m;
      line(c, ...src, ...dest, m * 0.016, '#a2f9ff');
      glow(c, ...src, m * 0.68, '#2ba0ff', 0.65);
      c.restore();
    }
    for (const a of [game.hero, ...game.foes]) {
      if (a.dead) continue;
      const [x, y] = P(a.x, a.y + a.arc + (a.kind === 'rogue' ? 1 : 1.5) * a.scale, a.z);
      if (a.kind === 'hero') {
        const pt = world.models.get(a)?.b.blade;
        if (pt) {
          // The rig was updated for both render passes. Reading the matrix
          // avoids walking the chain from the root again for each endpoint.
          const end = world.tmp.set(1.81, 0.154, 0).applyMatrix4(pt.matrixWorld).toArray(),
            e = P(...end);
          const start = world.tmp.set(0.28, 0.009, 0).applyMatrix4(pt.matrixWorld).toArray(),
            s = P(...start);
          // Sample the animated blade in world space. Reproject old samples after each camera shake.
          const tint = tones[a.act?.name] || '#64f7ff';
          if (a.act && game.stop <= 0) this.trail.push({ end, start, t: time, col: tint, move: a.act });
          while (this.trail.length && (time - this.trail[0].t >= 0.116 || this.trail.length > 13))
            this.trail.shift();
          let last;
          for (let i = 1; i < this.trail.length; i++) {
            const prev = this.trail[i - 1],
              sample = this.trail[i];
            if (prev.move !== sample.move) {
              last = null;
              continue;
            }
            const k = clamp(1 - (time - prev.t) / 0.116);
            const u = last || P(...prev.end),
              v = P(...sample.end);
            last = v;
            c.globalAlpha = 0.38 * k;
            c.fillStyle = prev.col;
            c.beginPath();
            c.moveTo(...P(...prev.start));
            c.lineTo(...u);
            c.lineTo(...v);
            c.lineTo(...P(...sample.start));
            c.fill();
            c.globalAlpha = 0.88 * k;
            line(c, ...u, ...v, m * 0.035, prev.col);
          }
          c.globalAlpha = 0.84;
          c.shadowColor = '#1eceff';
          c.shadowBlur = 11;
          line(c, ...s, ...e, m * 0.031, '#84fdff');
          c.shadowBlur = 0;
          glow(c, ...e, m * 0.19, '#5bfaff', 0.86);
        }
        if (a.act?.name === 'dash') glow(c, x, y + m * 0.83, m * 1.5, '#26a4ff', 0.73);
      } else if (a.act?.t < a.act?.wind) glow(c, x, y, 0.44 * m, '#ff4019', 0.74);
    }
    for (const f of this.fx) {
      const q = clamp((f.t += dt) / f.life),
        ease = decay(q),
        v = 1 - q;
      const [x, y] = P(f.x, f.y, f.z);
      const r = m * (0.73 + f.force * 0.62);
      c.save();
      c.translate(x, y);
      c.scale(f.face, 1);
      const col = f.col;
      if (f.type === 'jump' || f.type === 'land') {
        const land = f.type === 'land';
        const size = land ? 0.69 + f.weight * 0.65 : 0.82;
        c.globalAlpha = v * v * 0.48;
        glow(c, 0, 0, m * size * 0.92, col, 0.44);
        // Foreshortened wisps break away from the sole in the launch direction.
        for (let j = 0; j < 7; j++) {
          const angle = j * 2.4 + f.seed;
          const dx = m * size * (Math.cos(angle) * (0.9 + 0.11 * (j % 3)) - 0.76 * f.drift);
          const dy = m * size * Math.sin(angle) * 0.35;
          c.beginPath();
          c.moveTo(dx * ease, dy * ease);
          c.quadraticCurveTo(
            dx * (ease + 0.24),
            dy * ease - m * 0.08,
            dx * (ease + 0.33),
            dy * (ease + 0.33) - (land ? 0 : m * 0.27 * ease),
          );
          c.quadraticCurveTo(dx * (ease + 0.19), dy * ease - m * 0.025, dx * ease, dy * ease);
          c.fillStyle = col;
          c.fill();
        }
      } else if (f.type === 'recall') {
        const [tx, ty] = P(f.toX, 0.69, f.toZ);
        const dx = (tx - x) * f.face,
          dy = ty - y + 0.96 * m;
        const len = Math.hypot(dx, dy);
        c.translate(0, -0.96 * m);
        c.rotate(Math.atan2(dy, dx));
        const head = clamp(q * 1.93),
          width = Math.sin(q * PI) ** 0.47;
        for (let i = -5; i <= 5; i++) {
          c.beginPath();
          c.moveTo(0, 0);
          const d = i * 0.22 * width * m;
          c.bezierCurveTo(0.28 * len, d, 0.73 * len, -d, head * len, 0);
          c.strokeStyle = i === 0 ? '#f8ffff' : i % 2 ? '#30eaff' : '#643bff';
          c.lineWidth = m * (i === 0 ? 0.118 : 0.032) * width;
          c.globalAlpha = 0.93 * v;
          c.stroke();
        }
        glow(c, len * head, 0, m * 0.93, col, 0.75 * v);
      } else if (f.type === 'slash') {
        c.translate(0, -m * 0.95);
        if (f.n === 'quake') {
          glow(c, 0, 0.8 * m, m * 2.51, col, 0.58 * v);
          eruption(c, m, f.index, q);
        } else if (f.n === 'ult') {
          c.rotate(f.index * 2.4);
          const span = Math.hypot(w, h);
          const tint = f.index % 2 ? '#609aff' : '#ffd556';
          glow(c, 0, 0, m * 2.52, tint, 0.42 * v);
          for (const width of [0.55, 0.19, 0.04]) {
            c.globalAlpha = v * (width < 0.1 ? 0.92 : 0.28);
            line(c, -span, 0, span, 0, width * m * v, width < 0.1 ? '#ffffff' : tint);
          }
          for (const sign of [-1, 1]) {
            c.globalAlpha = v * 0.88;
            line(c, 0, sign * m * 0.08, sign * m * (2 + 6 * ease), sign * 0.26 * m, 0.019 * m, tint);
            crescent(c, m * (1.9 + ease), 0, 0.31, (sign * PI) / 2, (sign * PI) / 2 + 3.08, q, tint, m * 0.42);
          }
        } else if (f.n === 'pierce') {
          meteorTrail(c, m, q, f.index);
        }
      } else if (f.type === 'cut') {
        faultLine(c, f, m, q);
      } else if (f.type === 'beam') {
        c.rotate(0.19);
        for (const [width, color, alpha] of [
          [1.86, col, 0.16],
          [0.85, col, 0.5],
          [0.29, '#fffad9', 0.98],
        ]) {
          c.globalAlpha = alpha * v;
          line(c, 0, -h, 0, 1.72 * m, width * m * v, color);
        }
        glow(c, 0, 0, m * 2, col, 0.68 * v);
      } else if (f.type === 'hit') {
        flare(c, f, m, q);
      } else if (f.type === 'dash') {
        c.globalAlpha = v * 0.68;
        const end = P(f.x + 3.55 * f.dx, f.y, f.z + 3.55 * f.dz);
        for (let j = 0; j < 8; j++) {
          const dy = (-0.28 - j * 0.15) * m,
            k = ease * (0.76 + (j % 3) * 0.12);
          line(c, 0, dy, (end[0] - x) * k * f.face, dy + (end[1] - y) * k, m * 0.032, col);
        }
      } else if (f.type === 'enemy') {
        if (f.n === 'cleave') {
          glow(c, 0, -m * 0.8, m * 1.84, '#ff3118', v * 0.46);
        } else if (f.n === 'rush') {
          c.translate(0, -m * 0.69);
          crescent(c, m * f.rx, 0.08, (0.47 * f.rz) / f.rx, -2, 1.8, q, col, 0.51 * r);
        } else {
          glow(c, 0, 0, m * 2, col, v);
          c.globalAlpha = v;
          if (f.n === 'meteor') {
            for (const width of [0.79, 0.33, 0.071]) {
              c.globalAlpha = v * (width < 0.1 ? 0.95 : 0.36);
              line(c, 0, 0, 0, -h, m * width * v, width < 0.1 ? '#fff9dc' : col);
            }
            for (let i = 0; i < 8; i++) {
              const dx = m * Math.cos(i * 10.72) * (0.3 + q * 0.8);
              c.globalAlpha = v * 0.91;
              line(
                c,
                dx,
                -m * ease * (0.4 + (i % 3)),
                dx * 1.43,
                -m * ease * (1.3 + (i % 3)),
                m * 0.039,
                '#ff9736',
              );
            }
          } else {
            c.globalAlpha = v * 0.84;
            ring(c, 0, 0, m * ease * f.rx * 0.94, 0.45, '#ffd77d', m * 0.16 * v);
          }
          ring(c, 0, 0, m * ease * f.rx, (0.45 * f.rz) / f.rx, col, 0.083 * m);
        }
      } else {
        c.globalAlpha = v;
        ring(c, 0, 0, m * ease * 3.4, 0.42, col, m * 0.053);
        glow(c, 0, 0, m * 1.4, col, 0.65 * v);
      }
      c.restore();
    }
    this.fx = this.fx.filter((f) => f.t < f.life);
    let kept = 0;
    for (const p of this.sparks) {
      p.t += dt;
      if (p.t >= p.life) continue;
      this.sparks[kept++] = p;
      p.dy -= 19 * dt;
      p.x += p.dx * dt;
      p.y += p.dy * dt;
      p.z += p.dz * dt;
      if (p.y < 0) {
        p.y = 0;
        p.dy *= -0.39;
      }
      const [x, y] = P(p.x, p.y, p.z);
      c.globalAlpha = clamp(1 - p.t / p.life);
      line(c, x, y, x - p.dx * m * 0.028, y + p.dy * m * 0.027, p.w * m, p.col);
    }
    this.sparks.length = kept;
    c.restore();
    if (this.flash > 0.008 || this.red > 0) {
      c.save();
      c.globalAlpha = this.red || this.flash;
      if (this.red) {
        const vignette = c.createRadialGradient(w / 2, h / 2, h * 0.14, w / 2, h / 2, w * 0.6);
        vignette.addColorStop(0, '#f921192a');
        vignette.addColorStop(1, '#ff1018');
        c.fillStyle = vignette;
      } else c.fillStyle = '#fff1b9';
      c.fillRect(0, 0, w, h);
      c.restore();
    }
    for (const e of game.foes) {
      if (e.dead || e.boss) continue;
      const [x, y] = P(
          e.x,
          e.y + e.arc + (e.kind === 'rogue' ? 1.77 : e.kind === 'mage' ? 3.09 : e.elite ? 2.61 : 2.29) * e.scale,
          e.z,
        ),
        width = m * (e.elite ? 1.68 : 1.02);
      c.fillStyle = '#170e19df';
      c.fillRect(x - width / 2 - 1, y - 1, width + 2, 6);
      c.fillStyle = e.broken > 0 ? '#71f6ff' : '#ff5956';
      c.fillRect(x - width / 2, y, (width * e.hp) / e.max, 3);
      if (e.elite) {
        c.fillStyle = '#ffca55';
        c.fillRect(x - width / 2, y + 4, (width * e.poise) / e.guard, 2);
      }
      if (e.act && e.act.t < e.act.wind) text(c, '!', x, y - 6, m * 0.38, '#ffac4a');
    }
    const hero = game.hero;
    if (world.overlap) {
      const [x, y] = P(hero.x, hero.y + 2.23, hero.z);
      c.save();
      c.translate(x, y + Math.sin(time * 6) * m * 0.053);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-m * 0.15, -m * 0.21);
      c.lineTo(0, -m * 0.16);
      c.lineTo(m * 0.15, -m * 0.21);
      c.closePath();
      c.strokeStyle = '#002437';
      c.lineWidth = m * 0.048;
      c.stroke();
      c.fillStyle = '#70ffff';
      c.fill();
      c.restore();
    }
    c.save();
    for (const f of this.numbers) {
      f.t += dt;
      const q = clamp(f.t / f.life);
      const [x, y] = P(f.x + f.ox, f.y + 0.36 + f.oy, f.z);
      const px =
        Math.max(15, m * (f.special ? 0.37 : f.crit ? 0.61 : 0.37)) *
        (1 + 0.48 * Math.sin(Math.PI * clamp(f.t * 8)));
      c.globalAlpha = clamp((1 - q) * 3.7);
      const yy = Math.max(h * 0.161 + px, y - m * (decay(q) * 1.49 - q ** 4 * 0.22));
      const tag = f.hideTag ? '' : f.counter ? '破招' : f.crit ? 'CRITICAL' : '';
      if (tag && f.t < 0.47) text(c, tag, x, yy - px * 0.96, Math.max(10, m * 0.218), '#ffd371', true);
      const tone = f.crit ? c.createLinearGradient(0, yy - 0.8 * px, 0, yy) : f.col;
      if (f.crit) {
        tone.addColorStop(0, '#fffce1');
        tone.addColorStop(0.53, '#ffdb59');
        tone.addColorStop(1, '#ff742e');
      }
      text(c, f.label, x + q * m * 0.47 * f.ox, yy, px, tone, !f.special);
    }
    c.restore();
    this.numbers = this.numbers.filter((f) => f.t < f.life);
  }
}
