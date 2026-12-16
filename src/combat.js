// Meters: X across the arena, Z along the ground toward the camera, Y up.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const stages = ['落日回廊', '星轨圣堂', '黑日王座'];
export const modes = ['旅人', '剑士', '修罗'];
export const skills = [
  ['attack', '连斩', 'J', 0, '长按四连击，空中可追斩'],
  ['jump', '跃起', 'K', 0, '跃过地面冲击，空中可接坠击'],
  ['dash', '瞬步', '空格', 1.12, '无敌穿行，可取消硬直与收招'],
  ['rise', '挑月', 'L', 3.2, '上挑浮空，接普攻追击'],
  ['pierce', '流星', 'U', 4.6, '贯穿后亮起「回」时再按，沿直线折返斩'],
  ['spin', '星涡', 'I', 7, '多段旋斩，把周围敌人吸近'],
  ['quake', '焚地', 'O', 8.5, '跃起砸地，击破强敌韧性'],
  ['ult', '日蚀', 'F', 0, '剑意满时释放，全场终结技'],
  ['heal', '灵药', 'H', 9, '回复 40% 生命，每局三瓶'],
];
// Duration, hit times, base damage, X range, Z range, impact weight, travel, launch speed.
const moves = {
  cut1: [0.34, [0.11], 62, 2.05, 1.12, 0.27, 0.45, 0],
  cut2: [0.32, [0.1], 70, 2.22, 1.16, 0.3, 0.5, 0],
  cut3: [0.4, [0.115, 0.225], 52, 2.36, 1.2, 0.25, 0.85, 0],
  cut4: [0.57, [0.21], 148, 2.52, 1.34, 0.7, 0.92, 4.1],
  air: [0.35, [0.11], 96, 2.45, 1.36, 0.4, 0.84, 1],
  rise: [0.53, [0.16], 158, 2.36, 1.55, 0.72, 0.8, 8.3],
  pierce: [0.5, [0.12, 0.23, 0.34], 103, 1.85, 1.36, 0.52, 5.65, 1.2],
  return: [0.41, [0.182], 197, 1.28, 1.28, 0.81, 0, 4.7],
  spin: [1.02, [0.13, 0.27, 0.41, 0.55, 0.69, 0.87], 65, 3.75, 3.2, 0.32, 0.6, 0],
  quake: [0.87, [0.47, 0.59], 210, 3.53, 2.92, 0.94, 1.42, 5.4],
  ult: [1.92, [0.39, 0.52, 0.65, 0.78, 0.91, 1.04, 1.17, 1.48], 95, 19, 14, 0.47, 0, 0],
  dash: [0.29, [], 0, 0, 0, 0, 3.55, 0],
};
export const traits = [
  ['余烬', '伤害增加 24%', 'atk'],
  ['回锋', '暴击率增加 22%', 'crit'],
  ['疾风', '技能冷却缩短 24%', 'haste'],
  ['饮露', '每次命中回复 5 点生命', 'leech'],
  ['星火', '获得剑意增加 55%', 'focus'],
  ['磐石', '最大生命增加 350 并回满', 'hp'],
];
const stats = {
  guard: ['烬卫', 440, 2.1, 1, 72],
  rogue: ['夜魇獒', 350, 3.85, 1.02, 57],
  mage: ['祭司', 365, 1.66, 1.02, 84],
  knight: ['日轮统领', 1670, 2.08, 1.34, 112],
  boss: ['蚀日王 · 阿斯铎', 10600, 2.55, 1.77, 166],
  dummy: ['试炼傀儡', 99999, 0, 1, 0],
};
const waves = [
  [
    ['guard', 'guard', 'rogue'],
    ['guard', 'rogue', 'guard', 'rogue'],
    ['guard', 'rogue', 'knight'],
  ],
  [
    ['mage', 'guard', 'rogue', 'guard'],
    ['knight', 'mage', 'rogue', 'mage'],
    ['knight', 'knight', 'rogue', 'mage'],
  ],
  [['boss']],
];
const hypot = Math.hypot;
// Repeated contacts flutter. A combo ender, guard break or execution lands one harder beat.
const pauses = {
  cut1: 0.05,
  cut2: 0.057,
  cut3: 0.034,
  cut4: 0.108,
  rise: 0.093,
  air: 0.065,
  pierce: 0.032,
  return: 0.098,
  spin: 0.028,
  quake: 0.1,
  ult: 0.027,
};
export function impactTiming(n, last, crit, breaks, kill, boss) {
  const ender = last && (n === 'ult' || n === 'spin' || n === 'pierce');
  const base = ender
    ? n === 'ult'
      ? 0.158
      : n === 'spin'
        ? 0.077
        : 0.069
    : n === 'quake' && !last
      ? 0.048
      : pauses[n];
  const weight = clamp(
    (base - 0.02) * 7 + 0.14 + (crit ? 0.135 : 0) + (kill ? 0.12 : 0) + (breaks ? 0.4 : 0),
    0.17,
    1.55,
  );
  const pause = Math.max(base + (crit ? 0.014 : 0), breaks ? 0.123 : 0, kill ? (boss ? 0.184 : 0.074) : 0);
  return { weight, pause };
}
const bounded = (a) => {
  a.x = clamp(a.x, -7.35, 7.35);
  a.z = clamp(a.z, -3.92, 3.92);
};
function base(kind, x, z) {
  return {
    kind,
    x,
    z,
    y: 0,
    vy: 0,
    vx: 0,
    vz: 0,
    face: kind === 'hero' ? 1 : -1,
    scale: 1,
    flash: 0,
    recoil: 0,
    recoilSign: 1,
    reaction: 0,
    inv: 0,
    stun: 0,
    knock: 0,
    arc: 0,
    land: 0,
    impact: 0,
    travelX: 0,
    travelZ: 0,
    sprinting: false,
    burst: 0,
    coil: 0,
    leap: false,
    dead: 0,
    run: 0,
    step: 0,
    gait: 0,
    gaitSpeed: 0,
    groundX: 0,
    groundZ: 0,
    heading: 0,
    reverse: 1,
    act: null,
  };
}
// Voluntary motion stays separate from knockback and from fixed-distance skills.
export const coilTime = 0.05;
const takeoffSpeed = 10.9;
function launch(h, x, z, run) {
  h.leap = true;
  h.land = 0;
  h.vy = takeoffSpeed;
  const speed = run ? 9.54 : 6.32;
  // A short tap survives the anticipation pose. Direction changes in the air
  // then need time to overcome the inherited momentum.
  if (x || z) {
    h.travelX = 0.27 * h.travelX + 0.73 * x * speed;
    h.travelZ = 0.27 * h.travelZ + 0.73 * z * speed * 0.92;
  } else {
    h.travelX *= 1.09;
    h.travelZ *= 1.09;
  }
}
function locomotion(h, x, z, run, dt) {
  const stick = hypot(x, z);
  const sprint = run && stick > 0.25;
  if (sprint && !h.sprinting && !h.y) h.burst = 0.19;
  h.sprinting = sprint;
  h.burst = sprint ? Math.max(0, h.burst - dt) : 0;
  const speed = sprint ? 8.4 + 1.5 * (h.burst / 0.19) ** 2 : 5.35;
  const braking = h.travelX * x + h.travelZ * z < 0;
  const rate = h.y
    ? stick
      ? braking
        ? 6.6
        : 4.5
      : 1.63
    : h.coil
      ? 16
      : braking
        ? 44
        : stick
          ? 32
          : h.land
            ? 19
            : 35;
  const k = 1 - Math.exp(-rate * dt);
  h.travelX += (x * speed - h.travelX) * k;
  h.travelZ += (z * speed * 0.92 - h.travelZ) * k;
  if (!stick && hypot(h.travelX, h.travelZ) < 0.045) h.travelX = h.travelZ = 0;
  if (Math.abs(x) > 0.05 && h.travelX * x > 0) h.face = Math.sign(x);
  h.x += dt * h.travelX;
  h.z += dt * h.travelZ;
  h.run = stick * (sprint ? 1.35 : 1);
}
function tickActor(a, dt) {
  for (const k of ['flash', 'inv', 'stun', 'knock', 'recoil', 'land']) a[k] = Math.max(0, a[k] - dt);
  a.x += a.vx * dt;
  a.z += a.vz * dt;
  a.vx *= Math.exp(-9 * dt);
  a.vz *= Math.exp(-9 * dt);
  if (a.y > 0 || a.vy > 0) {
    a.vy -= (a.leap ? (a.vy > 0 ? 33.5 : 51) : 20) * dt;
    a.y += a.vy * dt;
    if (a.y <= 0) {
      a.y = 0;
      a.impact = clamp(-a.vy / 13);
      a.leap = false;
      a.vy = 0;
      a.land = 0.19;
      if (a.kind !== 'hero' && !a.dead) a.knock = 0.27;
    }
  }
  a.lastX = a.x;
  a.lastZ = a.z;
  a.run = 0;
}
// A complete cycle travels two strides. Hit stop freezes this clock too.
export function strideLength(a) {
  const speed = a.gaitSpeed;
  if (a.kind === 'rogue') return 1.18;
  return 0.61 + clamp(speed / 5.35) * 0.55 + clamp((speed - 5.35) / 3.05) * 0.25;
}
export function updateGait(a, dt, emit, stage) {
  const dx = a.x - a.lastX,
    dz = a.z - a.lastZ;
  const distance = hypot(dx, dz) / a.scale;
  const moving = a.run > 0.025 && !a.y && !a.act && !a.stun && !a.dead && !a.knock && distance > 0.0001;
  // Shoe friction follows actual ground movement, never a held key against a wall.
  if (a.kind === 'hero') {
    const grounded = !a.y && !a.act && !a.dead && !a.stun && !a.coil && !a.land;
    const prev = hypot(a.groundX, a.groundZ);
    const vx = moving ? dx / dt : 0,
      vz = moving ? dz / dt : 0;
    if (grounded) {
      if (moving && prev === 0 && a.gait < 0.14) {
        emit('push', { x: a.x, z: a.z, stage, speed: a.run * 5.35, face: a.face });
      } else if (
        a.gait > 0.73 &&
        a.gaitSpeed > 5.8 &&
        prev > 0 &&
        (!moving || vx * a.groundX + vz * a.groundZ < 0)
      ) {
        emit('skid', { x: a.x, z: a.z, stage, speed: a.gaitSpeed, face: Math.sign(a.groundX) || a.face });
      }
    }
    a.groundX = vx;
    a.groundZ = vz;
  }
  const rate = 1 - Math.exp(-dt * (a.act ? 33 : moving ? 19 : 14));
  a.gait += ((moving ? 1 : 0) - a.gait) * rate;
  if (moving) {
    a.gaitSpeed += (distance / dt - a.gaitSpeed) * (1 - Math.exp(-dt * 22));
    a.reverse = dx * a.face < -0.0001 ? -1 : 1;
    const heading = Math.atan2(dz * a.reverse, Math.abs(dx));
    a.heading += (heading - a.heading) * rate;
    const prev = Math.floor(a.step / Math.PI);
    a.step += (distance * Math.PI) / strideLength(a);
    if (Math.floor(a.step / Math.PI) !== prev && a.kind !== 'mage')
      emit('foot', {
        x: a.x,
        z: a.z,
        stage,
        kind: a.kind,
        side: prev % 2 ? 1 : -1,
        scale: a.scale,
        speed: a.gaitSpeed,
      });
  } else {
    a.heading *= 1 - rate;
    if (a.gait < 0.04) a.gaitSpeed = 0;
  }
}
export class Battle {
  constructor({ mode = 1, training = false, emit = () => {}, rng = Math.random, arena = 0 } = {}) {
    this.rng = rng;
    this.emit = emit;
    this.mode = mode;
    this.training = training;
    this.stage = training ? arena : 0;
    this.wave = 0;
    this.elapsed = 0;
    this.motionTime = 0;
    this.nextId = 1;
    this.score = 0;
    this.kills = 0;
    this.hits = 0;
    this.taken = 0;
    this.best = 0;
    this.combo = 0;
    this.stop = 0;
    this.slow = 0;
    this.traits = [];
    this.comboLife = 0;
    this.hero = {
      ...base('hero', -3, 0),
      id: 0,
      hp: 1200,
      max: 1200,
      energy: training ? 100 : 32,
      potions: 3,
      cd: {},
      chain: 0,
      chainT: 0,
      atk: 1,
      crit: 0.14,
      haste: 1,
      leech: 0,
      focus: 1,
      air: false,
    };
    this.begin();
  }
  begin() {
    this.state = 'fight';
    this.wave = 0;
    this.transition = 0;
    this.foes = [];
    this.areas = [];
    this.buffer = null;
    this.combo = 0;
    this.comboLife = 0;
    this.stop = 0;
    this.slow = 0;
    Object.assign(this.hero, base('hero', -3.4, 0), { cd: {}, chain: 0, chainT: 0, air: false });
    this.hero.anchor = null;
    this.spawn();
    this.emit('stage', { n: this.stage, training: this.training });
  }
  spawn() {
    const types = this.training
      ? [['dummy', 'dummy'], ['knight', 'mage', 'rogue'], ['boss']][this.stage]
      : waves[this.stage][this.wave];
    const pos = this.training
      ? [
          [0, 0],
          [3, 1.2],
          [-5, -2],
        ]
      : [
          [1.25, 0],
          [4.4, -2.45],
          [5.6, 1.85],
          [-6, 2.6],
        ];
    types.forEach((kind, i) => {
      const [name, hp, speed, scale, dmg] = stats[kind],
        boss = kind === 'boss',
        elite = boss || kind === 'knight';
      let [x, z] = boss ? [3, 0] : pos[i];
      if (kind === 'mage') x = 6.4;
      if (this.wave && Math.abs(x - this.hero.x) < 2) x = this.hero.x > 0 ? -4 : 4;
      const max = Math.round(hp * [0.76, 1.12, 1.58][this.mode] * (this.stage === 1 ? 1.22 : 1));
      const a = {
        ...base(kind, x, z),
        name,
        max,
        hp: max,
        speed,
        scale,
        dmg: dmg * [0.65, 1, 1.35][this.mode],
        id: this.nextId++,
        boss,
        elite,
        phase: 1,
        poise: boss ? 2360 : 760,
        guard: boss ? 2360 : 760,
        broken: 0,
        cd: 0.78 + 0.19 * i,
        age: 0,
        seq: 0,
        side: i % 2 ? 1 : -1,
      };
      a.originX = x;
      a.originZ = z;
      this.foes.push(a);
      this.emit('spawn', a);
    });
  }
  press(key) {
    if (this.state !== 'fight') return;
    const h = this.hero;
    if (key === 'heal') {
      if (!h.potions || h.cd.heal > 0 || h.hp === h.max) return;
      h.potions--;
      h.cd.heal = 9;
      const gain = Math.min(Math.ceil(h.max * 0.4), h.max - h.hp);
      h.hp += gain;
      this.emit('heal', { x: h.x, y: h.y, z: h.z, gain });
      return;
    }
    if (key === 'pierce' && h.anchor) {
      this.buffer = { key: 'return', life: 0.36 };
      return;
    }
    if (!skills.some((s) => s[0] === key) || h.cd[key] > 0) return;
    if (key === 'ult' && h.energy < 100) {
      this.emit('hint', '剑意未满 · 命中蓄力');
      return;
    }
    this.buffer = { key, life: key === 'attack' ? 0.21 : 0.32 };
  }
  startMove(action, mx, mz) {
    const h = this.hero,
      old = h.act,
      evade = action === 'dash';
    const returning = action === 'return';
    if (returning && !h.anchor) return false;
    if (h.cd[action] > 0 || old?.name === 'ult' || old?.name === 'dash') return false;
    if (!evade) {
      if (h.stun > 0) return false;
      if (old) {
        const cut = old.name.startsWith('cut') || old.name === 'air';
        if (old.t < old.dur * (cut && action !== 'attack' ? 0.48 : 0.79)) return false;
      }
    }
    if (h.coil && !evade) return false;
    if (action === 'jump' && h.y > 0) return false;
    if (action === 'attack' && h.y > 0 && h.y <= 0.12 && h.vy > 0) return false;
    if (action === 'attack' && h.y > 0.12 && h.air) return false;
    const target = this.foes.filter((e) => !e.dead).sort((a, b) => this.dist(a) - this.dist(b))[0];
    if (Math.abs(mx) > 0.22) h.face = Math.sign(mx);
    else if (target && !evade && action !== 'jump' && Math.abs(target.x - h.x) > 0.07)
      h.face = Math.sign(target.x - h.x);
    if (action === 'jump') {
      h.act = null;
      h.coil = coilTime;
      h.land = 0;
      h.air = false;
      return true;
    }
    h.coil = h.burst = 0;
    h.sprinting = false;
    if (action !== 'attack' || !h.y) h.travelX = h.travelZ = 0;
    let name = action;
    if (action === 'attack') {
      if (h.y > 0.12) {
        name = 'air';
        h.air = true;
        h.vy = Math.min(h.vy, 1.2);
      } else {
        h.chain = h.chainT > 0 ? (h.chain % 4) + 1 : 1;
        h.chainT = 0.82;
        name = 'cut' + h.chain;
      }
    } else if (!evade) {
      h.chain = 0;
      h.chainT = 0;
    }
    const [dur, times, power, range, depth, force, travel, lift] = moves[name];
    if (!returning) {
      const cd = skills.find((s) => s[0] === action)[3];
      h.cd[action] = cd * (this.training ? 0.28 : h.haste);
    }
    if (name === 'ult') {
      h.energy = 0;
      h.inv = dur + 0.22;
      this.emit('ultimate', h);
    }
    if (name === 'pierce') {
      h.anchor = { x: h.x, z: h.z, left: 1.23 };
      h.inv = 0.44;
    }
    if (returning) {
      h.inv = 0.29;
      h.vx = h.vz = 0;
      if (Math.abs(h.anchor.x - h.x) > 0.01) h.face = Math.sign(h.anchor.x - h.x);
    }
    if (name === 'quake') {
      h.leap = false;
      h.vy = 6.35;
      h.inv = 0.54;
    }
    if (evade) {
      h.inv = 0.38;
      h.stun = 0;
      h.vx = h.vz = 0;
    }
    let dx = evade && (mx || mz) ? mx : h.face,
      dz = evade ? mz : 0;
    const length = hypot(dx, dz) || 1;
    h.act = {
      name,
      t: 0,
      dur,
      times,
      power,
      range,
      depth,
      force,
      travel,
      lift,
      index: 0,
      dx: dx / length,
      dz: dz / length,
    };
    if (returning) {
      const mark = h.anchor;
      h.anchor = null;
      Object.assign(h.act, { fromX: h.x, fromZ: h.z, dx: mark.x - h.x, dz: mark.z - h.z, travel: 1 });
      this.emit('recall', { x: h.x, z: h.z, y: h.y, toX: mark.x, toZ: mark.z, face: h.face });
    }
    if (evade) this.emit('dash', h);
    else this.emit('wind', { name, force, wait: times[0], x: h.x, z: h.z, face: h.face });
    return true;
  }
  dist(e) {
    return hypot(e.x - this.hero.x, (e.z - this.hero.z) * 1.28);
  }
  updateHero(dt, { x = 0, z = 0, attack = false, run = false }) {
    const h = this.hero;
    const len = Math.max(1, hypot(x, z));
    x /= len;
    z /= len;
    const airborne = h.y > 0;
    if (h.coil > 0) {
      h.coil = Math.max(0, h.coil - dt);
      if (h.coil < 1e-6) {
        h.coil = 0;
        launch(h, x, z, run);
        this.emit('jump', h);
      }
    }
    tickActor(h, dt);
    if (airborne && !h.y) this.emit('land', h);
    if (h.anchor && (h.anchor.left -= dt) <= 0) {
      h.anchor = null;
      if (this.buffer?.key === 'return') this.buffer = null;
    }
    h.chainT -= dt;
    if (!h.y) h.air = false;
    for (const k in h.cd) h.cd[k] = Math.max(0, h.cd[k] - dt);
    if (this.training) {
      h.energy = 100;
      h.hp = h.max;
    }
    if (this.buffer) {
      this.buffer.life -= dt;
      if (this.buffer.life <= 0 || this.startMove(this.buffer.key, x, z)) this.buffer = null;
    } else if (attack) this.startMove('attack', x, z);
    const a = h.act;
    if (a) {
      const prev = a.t;
      a.t += dt;
      const dash = a.name === 'dash',
        pierce = a.name === 'pierce';
      const move = (t) => {
        const f = clamp((t / a.dur - (dash ? 0 : 0.1)) / (dash ? 0.93 : 0.6));
        const q = dash ? 1 - (1 - f) ** 1.85 : f;
        return 0.5 - 0.5 * Math.cos(q * Math.PI);
      };
      const d = (move(a.t) - move(prev)) * a.travel;
      h.x += d * a.dx;
      h.z += d * a.dz;
      if (a.name === 'air') {
        const drag = Math.exp(-dt * (h.y ? 6 : 22));
        h.x += dt * (h.travelX *= drag);
        h.z += dt * (h.travelZ *= drag);
      }
      if (!dash && a.name !== 'ult' && a.name !== 'return') h.z += z * dt * (pierce ? 4 : 2);
      if (a.name === 'quake' && a.t > 0.3) {
        h.y = Math.max(0, h.y - 9.4 * dt);
        h.vy = Math.min(0, h.vy);
      }
      bounded(h);
      while (a.index < a.times.length && a.t >= a.times[a.index]) {
        this.strike(a, a.index++);
      }
      if (a.t >= a.dur) h.act = null;
    } else if (!h.stun) {
      locomotion(h, x, z, run, dt);
    }
    bounded(h);
    if (Math.abs(h.x) === 7.35 && h.x * h.travelX > 0) h.travelX = 0;
    if (Math.abs(h.z) === 3.92 && h.z * h.travelZ > 0) h.travelZ = 0;
  }
  strike(a, i) {
    const h = this.hero,
      n = a.name,
      last = i === a.times.length - 1;
    const fin = n === 'ult' && last,
      force = fin ? 1.45 : a.force;
    const all = n === 'ult' || n === 'spin' || n === 'quake',
      through = n === 'pierce';
    const x = h.x + (n === 'quake' ? h.face * 0.68 : 0);
    const swing = { name: n, i, last, x, z: h.z, y: h.y, face: h.face, force };
    this.emit('swing', swing);
    let main = null;
    for (const e of this.foes) {
      if (e.dead) continue;
      const dx = (e.x - x) * h.face,
        dz = e.z - h.z,
        margin = e.scale * 0.3;
      if (n === 'return') {
        // Sweep the whole segment once. The mark may be behind the player
        // or on another lane after a sidestep.
        const length2 = a.dx * a.dx + a.dz * a.dz;
        const u = clamp(((e.x - a.fromX) * a.dx + (e.z - a.fromZ) * a.dz) / (length2 || 1));
        if (hypot(e.x - a.fromX - u * a.dx, e.z - a.fromZ - u * a.dz) > a.range + margin) continue;
      } else if (
        all
          ? hypot(dx / a.range, dz / a.depth) > 1 + margin / a.range
          : dx < -(through ? 2.55 : 0.58) - margin || dx > a.range + margin || Math.abs(dz) > a.depth + margin
      )
        continue;
      if (!all && (e.y + e.arc - h.y > 2.25 || h.y - e.y > 1.85 * e.scale)) continue;
      const crit = this.rng() < h.crit || fin;
      const counter = e.act?.wind > e.act?.t;
      const dmg = Math.round(
        a.power *
          (fin ? 5.6 : 1) *
          (crit ? 1.62 : 1) *
          (counter ? 1.2 : 1) *
          (e.broken > 0 ? 1.35 : 1) *
          h.atk *
          (0.945 + this.rng() * 0.11),
      );
      const kill = e.kind !== 'dummy' && e.hp <= dmg;
      e.hp = kill ? 0 : Math.max(1, e.hp - dmg);
      e.flash = 0.083;
      const armored = e.elite && e.broken <= 0;
      this.hits++;
      this.combo++;
      this.comboLife = 2.25;
      this.best = Math.max(this.best, this.combo);
      this.score += Math.round(dmg * (1 + Math.min(this.combo, 60) * 0.012));
      h.hp = Math.min(h.max, h.hp + h.leech);
      if (n !== 'ult') h.energy = clamp(h.energy + (3.6 + force * 4) * h.focus, 0, 100);
      if (e.elite && e.broken <= 0) {
        e.poise -= dmg * (n === 'quake' ? 1.56 : 0.78);
        if (e.poise <= 0 && !kill) {
          e.poise = 0;
          e.broken = e.boss ? 1.85 : 1.45;
          this.emit('break', e);
        }
      }
      const breaks = armored && e.broken > 0;
      const feel = impactTiming(n, last, crit, breaks, kill, e.boss);
      e.recoil = 0.215;
      e.recoilSign = (dx < 0 ? 1 : -1) * h.face * e.face;
      e.reaction = (0.32 + 0.67 * feel.weight) * (armored && !breaks && !kill ? 0.33 : 1);
      if (!e.elite || e.broken > 0 || kill) {
        this.cancel(e);
        e.stun = Math.max(e.stun, 0.16 + force * 0.15);
        e.vx =
          (dx < 0 ? -1 : 1) *
          h.face *
          (kill ? 10 : 1.25 + force * 3.6 + (n === 'cut4' ? 3.1 : 0)) *
          (e.elite ? 0.35 : 1);
        if (n === 'spin' && !last) {
          e.vx = (x - e.x) * 5;
          e.vz = -dz * 6;
        }
        if (!e.elite) {
          if (a.lift > 0 || kill) {
            e.vy = kill ? 5 : a.lift;
            e.knock = 0;
          } else if (e.y > 0) e.vy = Math.max(e.vy, 2.1);
        }
      }
      if (kill) {
        e.dead = 0.001;
        this.kills++;
        this.score += e.elite ? 1200 : 250;
      }
      const contact = {
        ...swing,
        ...feel,
        breaks,
        boss: e.boss,
        scale: e.scale,
        x: e.x,
        y: e.y + e.arc + e.scale * (e.kind === 'rogue' ? 0.82 : e.kind === 'mage' ? 1.38 : 1.08),
        z: e.z,
        crit,
        dmg,
        kill,
        counter,
        combo: this.combo,
      };
      this.emit('hit', contact);
      if (!main || contact.pause > main.pause || (contact.pause === main.pause && contact.weight > main.weight))
        main = contact;
    }
    if (main) {
      this.stop = Math.max(this.stop, main.pause);
      this.emit('beat', main);
      if (main.kill && main.boss) this.slow = 0.58;
      else if (fin) this.slow = 0.31;
      else if (main.breaks) this.slow = 0.115;
    }
  }
  cancel(e) {
    e.act = null;
    e.arc = 0;
    e.cd = 0.48;
    this.areas = this.areas.filter((b) => b.owner !== e);
  }
  windup(e) {
    const h = this.hero,
      kind = e.kind;
    const pattern = e.boss
      ? ['crash', 'cleave', 'meteor', 'nova', 'rush'][e.seq % 5]
      : kind === 'rogue'
        ? 'pounce'
        : kind === 'mage'
          ? 'meteor'
          : e.elite && e.seq % 2
            ? 'rush'
            : 'cleave';
    const wind =
      { cleave: 0.68, meteor: 1.1, rush: 0.86, nova: 1.22, crash: 1.13, pounce: 0.99 }[pattern] *
      (e.phase === 2 ? 0.78 : 1) *
      (kind === 'rogue' ? 0.73 : 1);
    e.seq++;
    e.face = h.x >= e.x ? 1 : -1;
    e.act = { name: pattern, t: 0, wind, dur: wind + (e.boss ? 0.78 : 0.45) };
    const area = (x, z, rx, rz, t = wind) =>
      this.areas.push({
        x,
        z,
        rx,
        rz,
        left: t,
        total: t,
        owner: e,
        pattern,
        damage: e.dmg * (e.phase === 2 ? 1.15 : 1),
      });
    if (pattern === 'crash' || pattern === 'pounce') {
      const endX = clamp(h.x - e.face * (e.boss ? 0.8 : 0.64), -7.3, 7.3);
      Object.assign(e.act, { fromX: e.x, fromZ: e.z, toX: endX, toZ: h.z });
      if (e.boss) {
        area(h.x, h.z, 2.68, 2.16);
        if (e.phase === 2) {
          for (const s of [-1, 1]) area(clamp(h.x + s * 3.62, -7.29, 7.29), h.z, 1.47, 1.47, wind + 0.47);
        }
      } else area(h.x, h.z, 1.27, 1.02);
    } else if (pattern === 'meteor') {
      area(h.x, h.z, 1.45, 1.45);
      if (e.boss)
        for (let i = 0; i < (e.phase === 2 ? 6 : 3); i++)
          area(((i % 3) - 1) * 4.55, i > 2 ? 2 : -2, 1.84, 1.75, wind + 0.16);
    } else if (pattern === 'rush') {
      e.act.end = clamp(e.x + e.face * 7, -7, 7);
      area((e.x + e.act.end) * 0.5, e.z, Math.abs(e.act.end - e.x) * 0.5 + 0.9, 1.22);
    } else if (pattern === 'nova') area(e.x, e.z, 5.65, 5.65);
    else area(e.x + e.face * 0.95 * e.scale, e.z, 1.35 * e.scale, 1.2 * e.scale);
    this.emit('tell', e);
  }
  impact(b) {
    const h = this.hero;
    this.emit('impact', b);
    if (hypot((h.x - b.x) / b.rx, (h.z - b.z) / b.rz) > 1) return;
    if (h.inv > 0) {
      if (h.act?.name === 'dash' && !h.act.perfect) {
        h.act.perfect = true;
        h.energy = Math.min(100, h.energy + 20);
        this.slow = 0.25;
        h.cd.dash = 0;
        this.emit('perfect', { x: h.x, y: h.y, z: h.z });
        this.score += 350;
      }
      return;
    }
    if (h.y > 1.02 && b.pattern !== 'meteor') return;
    const dmg = Math.round(b.damage);
    h.hp = this.training ? h.max : Math.max(0, h.hp - dmg);
    this.taken += dmg;
    h.inv = 0.61;
    h.flash = 0.17;
    h.recoil = 0.215;
    h.reaction = 0.7;
    h.recoilSign = (h.x >= b.owner.x ? -1 : 1) * h.face;
    h.stun = 0.27;
    h.travelX = h.travelZ = h.coil = h.burst = 0;
    h.sprinting = false;
    h.vx = (h.x >= b.owner.x ? 1 : -1) * 6;
    h.act = null;
    h.anchor = null;
    if (this.buffer?.key === 'return') this.buffer = null;
    h.chainT = 0;
    this.combo = 0;
    this.stop = 0.065;
    this.emit('hurt', { x: h.x, y: h.y, z: h.z, face: h.face, dmg });
    if (!h.hp) {
      this.state = 'lost';
      this.emit('end', false);
    }
  }
  updateFoe(e, dt) {
    tickActor(e, dt);
    e.age += dt;
    bounded(e);
    if (e.dead) {
      e.dead += dt;
      return;
    }
    if (e.kind === 'dummy') {
      if (e.hp < 1000) e.hp = e.max;
      if (!e.stun && !e.y) {
        e.x += (e.originX - e.x) * dt * 1.7;
        e.z += (e.originZ - e.z) * dt * 1.7;
      }
      return;
    }
    if (e.broken > 0) {
      e.broken -= dt;
      if (e.broken <= 0) e.poise = e.guard;
      return;
    }
    if (e.stun > 0 || e.y > 0 || e.knock > 0) return;
    if (e.boss && e.hp <= e.max * 0.5 && e.phase === 1) {
      e.phase = 2;
      this.cancel(e);
      e.seq = 3;
      e.cd = 0.38;
      this.emit('rage', e);
    }
    if (e.act) {
      const a = e.act;
      a.t += dt;
      if (a.name === 'crash' || a.name === 'pounce') {
        const start = e.boss ? 0.25 : 0.4;
        const p = clamp((a.t / a.wind - start) / (1 - start));
        const u = p * p * (3 - 2 * p);
        e.x = a.fromX + (a.toX - a.fromX) * u;
        e.z = a.fromZ + (a.toZ - a.fromZ) * u;
        e.arc = (e.boss ? 1.44 : 0.84) * 4 * p * (1 - p);
        if (a.t >= a.wind && a.t - dt < a.wind) e.land = 0.19;
      }
      if (a.name === 'meteor' && !e.boss && a.t > a.wind) {
        const drift = Math.sin((Math.PI * (a.t - a.wind)) / (a.dur - a.wind));
        e.x -= e.face * dt * drift * 3.2;
        e.z += e.side * dt * drift * 2.7;
        bounded(e);
      }
      if (a.name === 'rush' && a.t >= a.wind && a.t < a.wind + 0.19) e.x += (a.end - e.x) * dt * 20;
      if (a.t >= a.dur) {
        e.act = null;
        e.side *= -1;
        e.cd = (e.boss ? 0.34 : e.kind === 'mage' ? 1.55 : 0.9) + 0.28 * this.rng();
      }
      return;
    }
    const h = this.hero,
      dx = h.x - e.x,
      dz = h.z - e.z,
      dist = this.dist(e);
    e.face = dx >= 0 ? 1 : -1;
    e.cd -= dt;
    if (e.age < 0.55) return;
    const mage = e.kind === 'mage',
      hound = e.kind === 'rogue',
      ranged = mage || (e.boss && [0, 2].includes(e.seq % 5));
    const charge = e.boss ? e.seq % 5 === 4 : e.elite && e.seq % 2 === 1;
    const reach = charge ? 5 : 1.55 * e.scale;
    const aligned = dist < reach && Math.abs(dz) < e.scale * 0.86;
    if (e.cd <= 0 && (ranged || aligned || (hound && dist < 4.42))) {
      this.windup(e);
      return;
    }
    let vx = dx - e.face * (mage ? 4.25 : 1.02 * e.scale),
      vz = dz + e.side * (mage ? 1.6 : 0.24);
    if (hound) {
      vx = dx - e.face * (e.cd > 0.16 ? 2.51 : 1.07);
      vz = dz + e.side * clamp(dist * 0.55, 0.37, 2.17);
    } else if (!e.elite && !mage) {
      vz += e.side * clamp((dist - 1.47) * 0.46, 0, 1.24);
    }
    if (!aligned || mage || hound || e.cd > 0.42) {
      for (const other of this.foes)
        if (other !== e && !other.dead) {
          const x = e.x - other.x,
            z = e.z - other.z,
            d = hypot(x, z);
          if (d < 1.13) {
            vx += x * (1.13 - d) * 2;
            vz += z * (1.13 - d) * 3;
          }
        }
      const len = Math.max(0.6, hypot(vx, vz)),
        speed = e.speed * (e.phase === 2 ? 1.4 : 1);
      e.x += (vx * dt * speed) / len;
      e.z += (vz * dt * speed) / len;
      e.run = Math.min(1, hypot(vx, vz)) * 0.72;
    }
    bounded(e);
  }
  choose(i) {
    if (this.state !== 'reward' || !this.options.includes(i)) return;
    const h = this.hero;
    this.traits.push(i);
    [
      () => (h.atk *= 1.24),
      () => (h.crit += 0.22),
      () => (h.haste *= 0.76),
      () => (h.leech += 5),
      () => (h.focus *= 1.55),
      () => {
        h.max += 350;
        h.hp = h.max;
      },
    ][i]();
    h.hp = Math.min(h.max, h.hp + 300);
    h.energy = Math.min(100, h.energy + 24);
    this.stage++;
    this.begin();
  }
  step(dt, input = {}) {
    if (this.state !== 'fight') return;
    this.elapsed += dt;
    if (this.stop > 0) {
      this.stop -= dt;
      return;
    }
    if (this.slow > 0) {
      this.slow -= dt;
      dt *= 0.4;
    }
    this.motionTime += dt;
    this.comboLife -= dt;
    if (this.comboLife <= 0) this.combo = 0;
    this.updateHero(dt, input);
    updateGait(this.hero, dt, this.emit, this.stage);
    for (const e of this.foes) {
      this.updateFoe(e, dt);
      updateGait(e, dt, this.emit, this.stage);
    }
    this.foes = this.foes.filter((e) => e.dead < 0.64);
    for (const b of this.areas) {
      b.left -= dt;
      if (b.left <= 0) this.impact(b);
      if (this.state !== 'fight') return;
    }
    this.areas = this.areas.filter((b) => b.left > 0);
    if (!this.foes.length) {
      this.transition += dt;
      if (this.transition > 0.52) {
        this.transition = 0;
        if (this.training) {
          this.spawn();
          this.emit('hint', '对手已重生');
        } else if (this.wave + 1 < waves[this.stage].length) {
          this.wave++;
          this.spawn();
          this.emit('wave', this.wave);
        } else if (this.stage < 2) {
          this.state = 'reward';
          this.options = [];
          const pool = traits.map((_, i) => i).filter((i) => !this.traits.includes(i));
          while (this.options.length < 3)
            this.options.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
          this.emit('reward', this.options);
        } else {
          this.state = 'won';
          this.emit('end', true);
        }
      }
    }
  }
}
