// The layout matches audio/movement.py. Keep the arena independent of the
// music transport so muting the soundtrack never changes the ground material.
const slots = 24;
const duration = 0.6;
const limit = (n) => Math.min(1, Math.max(0, n));

export class Footsteps {
  constructor(random = Math.random) {
    this.random = random;
    this.reset(0);
  }
  reset(stage) {
    this.stage = stage;
    this.bags = new Map();
    this.contact = this.mob = this.scuff = -Infinity;
  }
  // Shuffle each foot separately, with no repeat across bag boundaries.
  take(key, count) {
    let bag = this.bags.get(key);
    if (!bag) {
      bag = { pool: [], last: -1 };
      this.bags.set(key, bag);
    }
    if (!bag.pool.length) {
      for (let i = 0; i < count; i++) bag.pool.push(i);
      if (bag.last >= 0) [bag.pool[0], bag.pool[bag.last]] = [bag.last, 0];
    }
    const first = bag.pool.length === count && bag.last >= 0 ? 1 : 0;
    const pick = first + Math.floor(this.random() * (bag.pool.length - first));
    const [choice] = bag.pool.splice(pick, 1);
    bag.last = choice;
    return choice;
  }
  cue(type, p, now) {
    const stage = p.stage ?? this.stage;
    let slot,
      volume,
      rate = 1,
      pan = 0,
      sweep = 0,
      cutoff = 15000;
    if (type === 'foot') {
      const hero = p.kind === 'hero',
        boss = p.kind === 'boss';
      if (hero && now - this.contact < 0.104) return;
      if (!hero && !boss) {
        // Limit the crowd, without consuming the player's next footfall.
        if (now - this.mob < 0.146 || now - this.contact < 0.049) return;
        this.mob = now;
      }
      if (hero) this.contact = now;
      const speed = p.speed ?? 5.35;
      const speedMix = limit((speed - 1.4) / 7);
      const running = speed > 6.18 || p.kind === 'rogue';
      const side = p.side > 0 ? 1 : 0;
      slot = (running ? 6 : 0) + side + 2 * this.take(p.kind + ':' + running + ':' + side, 3);
      const size = Math.sqrt(p.scale ?? 1);
      rate = (0.953 + 0.074 * speedMix + (side ? 0.009 : -0.009)) / size;
      pan = (side ? 1 : -1) * (hero ? 0.062 : 0.024);
      volume = hero ? 0.168 + 0.114 * speedMix : boss ? 0.213 : 0.092;
      cutoff = hero ? 6930 + 6050 * speedMix : boss ? 8200 : 5400;
      if (hero && now - this.scuff < 0.062) volume *= 0.68;
    } else if (type === 'push' || type === 'skid') {
      if (now - this.scuff < 0.147 || now - this.contact < 0.062) return;
      this.scuff = now;
      const stop = type === 'skid';
      slot = (stop ? 18 : 22) + this.take(type, 2);
      volume = (stop ? 0.148 : 0.086) * (0.62 + 0.38 * limit((p.speed ?? 5.35) / 8));
      sweep = (p.face ?? 1) * (stop ? 0.19 : 0.11);
      cutoff = stop ? 8100 : 5800;
    } else if (type === 'jump') {
      slot = 12 + this.take(type, 3);
      volume = now - this.contact < 0.072 ? 0.198 : 0.257;
      sweep = 0.32 * Math.min(1, Math.max(-1, (p.travelX ?? 0) / 8.4));
      this.contact = now;
    } else if (type === 'land') {
      slot = 15 + this.take(type, 3);
      const weight = limit(p.impact ?? 0.7);
      volume = 0.174 + 0.252 * weight;
      rate = 1.09 - 0.178 * weight;
      this.contact = now;
    } else if (type === 'dash') {
      slot = 20 + this.take(type, 2);
      volume = 0.392;
      sweep = (p.act?.dx ?? p.face ?? 1) * 1.22;
      this.contact = now;
    } else return;
    return {
      offset: (stage * slots + slot) * duration,
      duration: duration - 0.005,
      volume: volume * (0.962 + this.random() * 0.076),
      rate: rate * (0.977 + this.random() * 0.046),
      pan,
      sweep,
      cutoff,
    };
  }
}
