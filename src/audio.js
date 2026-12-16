// Synthetic transient layers: filtered noise, resonant metal and a pitched low-end impulse.
export class Sound {
  init() {
    if (!globalThis.AudioContext) return;
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.bus = c.createGain();
    this.music = c.createGain();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -13;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    this.bus.connect(limiter);
    this.duck = c.createGain();
    this.music.connect(this.duck);
    this.duck.connect(limiter);
    limiter.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const a = this.noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    this.beat = 0;
    this.next = 0;
    this.set();
  }
  set(s = this.settings) {
    this.settings = s;
    if (this.ctx) {
      this.bus.gain.value = s.sound / 100;
      this.music.gain.value = s.music / 100;
    }
  }
  voice(type, freq, end, vol, len, delay = 0, bgm = false, attack = 0.003) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const gain = c.createGain(),
      noise = type === 'noise',
      node = noise ? c.createBufferSource() : c.createOscillator();
    let param;
    if (noise) {
      node.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 0.82;
      param = f.frequency;
      node.connect(f);
      f.connect(gain);
    } else {
      node.type = type;
      param = node.frequency;
      node.connect(gain);
    }
    param.setValueAtTime(freq, t);
    param.exponentialRampToValueAtTime(end, t + len * 0.8);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    gain.connect(bgm ? this.music : this.bus);
    node.start(t);
    node.stop(t + len + 0.02);
  }
  event(type, p) {
    if (!this.ctx) return;
    const v = this.voice.bind(this),
      detune = 0.93 + Math.random() * 0.14;
    if (type === 'wind') {
      const span = Math.min(0.26, p.wait);
      v('noise', 350 * detune, 3600, 0.27 + p.force * 0.12, span + 0.053, 0, false, span * 0.74);
      if (p.force > 0.62) v('triangle', 86, 212, 0.13, span + 0.017, 0, false, span * 0.55);
    } else if (type === 'swing') {
      v('noise', 4400 * detune, 275, 0.24, 0.18, 0, false, 0.009);
      v('triangle', 620, 105, 0.061, 0.135);
    } else if (type === 'beat') {
      // One transient per strike, even when many foes are hit together.
      const w = p.weight,
        drive = Math.min(1.38, 0.42 + w * 0.81);
      v('noise', 5820 * detune, 840, 0.68 * drive, 0.068, 0, false, 0.001);
      v('triangle', 393 * detune, 92, 0.37 * drive, 0.077, 0.003, false, 0.001);
      v('noise', 1180 * detune, 210, 0.47 * drive, 0.129, 0.009);
      v('sine', 175, 37, 0.64 * drive, 0.154 + w * 0.156, 0.005);
      v('sine', 1655 * detune, 1266, 0.093, 0.175 + w * 0.138, 0.006);
      if (p.crit || p.breaks || p.kill) {
        v('triangle', 2762 * detune, 2276, 0.106, 0.281, 0.013);
        v('noise', 3580, 160, 0.29, 0.242, 0.027);
      }
      if (w >= 0.62) {
        const gain = this.duck.gain,
          t = this.ctx.currentTime;
        gain.cancelScheduledValues(t);
        gain.setTargetAtTime(0.29, t, 0.006);
        gain.setTargetAtTime(1, t + 0.081, 0.107);
        // Slightly delayed thud, small stone transients, and a tail audible on phone speakers.
        v('sine', 104, 31, 0.59, 0.399, 0.054);
        v('triangle', 215, 62, 0.191, 0.275, 0.036);
        v('noise', 530, 94, 0.52, 0.408, 0.047);
        for (let i = 0; i < 4; i++) v('noise', 2290 - i * 353, 405, 0.11, 0.074, 0.043 + i * 0.038);
      }
    } else if (type === 'hurt' || type === 'impact') {
      const f = p.force || 0.6;
      v('noise', 4600 * detune, 170, 0.78, 0.11 + f * 0.12);
      v('sine', 183 + f * 44, 34, 0.68, 0.17 + 0.16 * f);
      v('triangle', 145, 32, 0.26, 0.18, 0.036);
    } else if (type === 'dash' || type === 'jump') {
      v('noise', 2200, 140, 0.46, 0.38, 0, false, 0.039);
    } else if (type === 'ultimate' || type === 'rage' || type === 'break') {
      v('sawtooth', 96, 31, 0.24, 1.38);
      v('noise', 171, 5600, 0.42, 0.84, 0, false, 0.28);
      [293, 440, 587, 880].forEach((a, i) => v('triangle', a, a * 1.015, 0.21, 0.82, i * 0.063));
    } else if (type === 'tell') {
      v('sine', 235, 475, 0.085, 0.29);
    } else if (type === 'end' || type === 'reward' || type === 'perfect' || type === 'heal') {
      (p === false ? [329, 293, 246, 147] : [440, 660, 880, 1109]).forEach((a, i) =>
        v('sine', a, a, 0.21, 0.58, 0.082 * i),
      );
    } else if (type === 'ui') {
      v('sine', 620, 830, 0.1, 0.13);
      v('triangle', 331, 330, 0.11, 0.17);
    }
  }
  update(active, n) {
    if (!this.ctx || !active || this.settings.music <= 0) return;
    const now = this.ctx.currentTime;
    if (now + 0.07 < this.next) return;
    this.next = Math.max(now, this.next);
    const i = this.beat++ % 64,
      step = n === 2 ? 0.178 : 0.225,
      d = this.next - now;
    const root = [73.42, 58.27, 65.41, 55][Math.floor(i / 16)];
    const v = (type, f, end, vol, len, delay = 0, atk = 0.005) =>
      this.voice(type, f, end, vol, len, d + delay, true, atk);
    if (i % 8 === 0) {
      for (const m of [1, 2, 3, 4.01])
        v('triangle', root * m, root * m * 1.002, 0.15 / m ** 0.5, step * 13, 0, 0.23);
      v('noise', 440, 108, 0.22, 0.9);
    }
    if ([0, 3, 6, 8, 11, 14].includes(i % 16)) {
      v('sine', 136, 39, 0.49, 0.36);
      v('noise', 560, 60, 0.26, 0.28);
    }
    if (i % 4 === 2) {
      v('noise', 4600, 820, 0.086, 0.135);
      v('triangle', root * 2, root, 0.128, 0.21);
    }
    const f = root * [4, 6, 8, 6, 9, 6, 8, 6, 4, 6, 8, 12, 9, 6, 8, 6][i % 16];
    if (i % 2 === 0 || n === 2) v('sine', f, f, 0.082, 0.68, 0, 0.034);
    this.next += step;
  }
}
