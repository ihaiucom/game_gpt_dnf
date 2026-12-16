import { Footsteps } from './footsteps.js';
import { bytesFromBase64 } from './binary.js';

// Stereo position blends listener-relative distance and the visible stage position.
// A source on the hero stays close to centre even near either edge.
export function placement(p, listener) {
  const x = p?.x || 0,
    z = p?.z || 0;
  const dx = x - (listener?.x ?? x),
    dz = z - (listener?.z ?? z);
  const distance = Math.hypot(dx, dz * 1.65);
  return {
    pan: Math.min(0.91, Math.max(-0.91, 0.067 * x + 0.086 * dx)),
    volume: 1 / (1 + 0.048 * distance),
    cutoff: Math.max(3400, 17200 - distance * 862 + Math.min(0, dz) * 428),
  };
}
async function decode(context, source) {
  // Hosted audio is fetched on demand. Only the offline edition embeds Base64.
  const bytes = typeof source === 'function' ? await source() : bytesFromBase64(source).buffer;
  return context.decodeAudioData(bytes);
}
export class Sound {
  constructor(tracks = [], reel = null, movement = null) {
    this.movement = movement;
    this.footsteps = new Footsteps();
    this.tracks = tracks;
    this.reel = reel;
    this.stage = -1;
    this.ticket = 0;
    this.footClock = new Map();
    this.strike = 0;
    this.offset = 0;
  }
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
    limiter.threshold.value = -8;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.003;
    this.bus.connect(limiter);
    this.duck = c.createGain();
    this.music.connect(this.duck);
    this.duck.connect(limiter);
    limiter.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const a = this.noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    if (this.movement)
      decode(c, this.movement)
        .then((buf) => {
          this.steps = buf;
        })
        .catch((err) => console.warn('移动采样解码失败', err));
    if (this.reel)
      decode(c, this.reel)
        .then((buf) => {
          this.clips = buf;
        })
        .catch((err) => console.warn('战斗采样解码失败', err));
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
    if (this.clips && !bgm) vol *= type === 'noise' ? 0.23 : type === 'sine' ? 0.49 : 0.25;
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
    if (!bgm && this.place) {
      const pan = c.createStereoPanner();
      pan.pan.value = this.place.pan;
      gain.connect(pan).connect(this.bus);
    } else gain.connect(bgm ? this.music : this.bus);
    node.start(t);
    node.stop(t + len + 0.02);
  }
  clip(id, volume, rate = 1, delay = 0, sweep = 0) {
    this.sample(this.clips, { offset: 2 * id, duration: 1.99, volume, rate, delay, sweep });
  }
  sample(buffer, { offset, duration, volume, rate, delay = 0, sweep = 0, pan: shift = 0, cutoff = Infinity }) {
    if (!buffer || !this.settings.sound) return;
    const c = this.ctx,
      t = c.currentTime + delay;
    const voice = c.createBufferSource(),
      level = c.createGain(),
      pan = c.createStereoPanner(),
      filter = c.createBiquadFilter();
    const pos = this.place;
    voice.buffer = buffer;
    voice.playbackRate.value = rate;
    level.gain.value = volume * pos.volume;
    filter.type = 'lowpass';
    filter.Q.value = -2;
    filter.frequency.value = Math.min(pos.cutoff, cutoff);
    const bound = (x) => Math.min(0.96, Math.max(-0.96, x));
    pan.pan.setValueAtTime(bound(pos.pan + shift - 0.5 * sweep), t);
    pan.pan.linearRampToValueAtTime(bound(pos.pan + shift + 0.5 * sweep), t + 0.23);
    voice.connect(filter).connect(level).connect(pan).connect(this.bus);
    voice.start(t, offset, duration);
  }
  event(type, p, listener) {
    if (type === 'stage') {
      this.footsteps.reset(p.n);
      this.footClock.clear();
      return;
    }
    if (!this.ctx) return;
    const v = this.voice.bind(this),
      detune = 0.93 + Math.random() * 0.14;
    this.place = placement(p, listener);
    if (this.steps && ['foot', 'push', 'skid', 'jump', 'land', 'dash'].includes(type)) {
      if (!this.settings.sound) return;
      const cue = this.footsteps.cue(type, p, this.ctx.currentTime);
      if (cue) this.sample(this.steps, cue);
      return;
    }
    // Retain the short percussion reel as a fallback during decoding.
    if (type === 'foot') {
      const priority = p.kind === 'hero' || p.kind === 'boss';
      const now = this.ctx.currentTime;
      if (!priority && now - (this.footClock.get('mob') ?? -1) < 0.119) return;
      if (!priority) this.footClock.set('mob', now);
      this.clip(7 + p.stage, priority ? 0.243 : 0.114, (detune * (p.side > 0 ? 1.05 : 0.96)) / Math.sqrt(p.scale));
      return;
    }
    if (type === 'wind')
      this.clip(
        5,
        0.45,
        Math.min(1.35, 0.117 / p.wait + 0.36) * detune,
        Math.max(0, p.wait - 0.167),
        p.face * 0.68,
      );
    if (type === 'dash' || type === 'recall') this.clip(12, 0.43, detune, 0, (p.act?.dx || p.face) * 1.23);
    if (type === 'land') this.clip(7 + this.footsteps.stage, 0.19 + 0.19 * (p.impact ?? 0.7), 0.8 * detune);
    if (type === 'beat') {
      this.clip(this.strike++ % 3, 0.57 + p.weight * 0.12, detune);
      if (p.weight > 0.57) this.clip(3, 0.65, detune, 0.016);
      if (p.crit || p.breaks) this.clip(4, p.breaks ? 0.53 : 0.26, detune, 0.03);
    }
    if (type === 'impact' || type === 'hurt') {
      const cast = p.pattern === 'meteor';
      if (!cast || this.ctx.currentTime - (this.lastCast ?? -1) > 0.06) {
        this.clip(cast || p.pattern === 'crash' ? 6 : 3, cast ? 0.42 : 0.46, detune);
        if (cast) this.lastCast = this.ctx.currentTime;
      } else return;
    }
    if (type === 'swing' && p.name === 'quake' && !p.i) this.clip(6, 0.61, detune);
    if (type === 'tell') this.clip(10, p.boss ? 0.51 : 0.21, p.kind === 'rogue' ? 1.62 : 0.87);
    if (type === 'rage' || type === 'ultimate') this.clip(6, 0.65, 0.74);
    if (['heal', 'perfect', 'reward'].includes(type)) this.clip(11, 0.44, detune);
    if (type === 'recall') {
      v('noise', 202, 4350, 0.29, 0.194, 0, false, 0.118);
      [554, 831, 1108].forEach((f, i) => v('sine', f * 0.78, f, 0.14, 0.35, 0.034 * i));
    } else if (type === 'land') {
      v('noise', 528, 86, 0.28, 0.14);
      v('sine', 121, 45, 0.13 + 0.15 * (p.impact ?? 0.7), 0.124);
    } else if (type === 'wind') {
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
        gain.setTargetAtTime(0.48, t, 0.009);
        gain.setTargetAtTime(1, t + 0.081, 0.107);
        // Slightly delayed thud, small stone transients, and a tail audible on phone speakers.
        v('sine', 104, 31, 0.59, 0.399, 0.054);
        v('triangle', 215, 62, 0.191, 0.275, 0.036);
        v('noise', 530, 94, 0.52, 0.408, 0.047);
        for (let i = 0; i < 4; i++) v('noise', 2290 - i * 353, 405, 0.11, 0.074, 0.043 + i * 0.038);
      }
    } else if (type === 'hurt' || type === 'impact') {
      const f = p.force || (p.pattern === 'crash' ? 1.38 : 0.6);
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
      if (p.act.name === 'crash') {
        v('sawtooth', 84, 42, 0.18, 0.53);
        v('noise', 162, 1952, 0.21, 0.75, 0, false, 0.53);
      }
      if (p.act.name === 'pounce') {
        v('triangle', 154, 74, 0.13, 0.29);
        v('noise', 310, 113, 0.2, 0.31);
      }
    } else if (type === 'end' || type === 'reward' || type === 'perfect' || type === 'heal') {
      (p === false ? [329, 293, 246, 147] : [440, 660, 880, 1109]).forEach((a, i) =>
        v('sine', a, a, 0.21, 0.58, 0.082 * i),
      );
    } else if (type === 'ui') {
      v('sine', 620, 830, 0.1, 0.13);
      v('triangle', 331, 330, 0.11, 0.17);
    }
  }

  fadeOut(duration) {
    if (!this.track) return;
    const t = this.ctx.currentTime,
      { voice, volume } = this.track;
    volume.gain.cancelScheduledValues(t);
    volume.gain.setTargetAtTime(0, t, duration / 5);
    voice.stop(t + duration);
    this.track = null;
  }
  pause(reset = false) {
    if (!this.ctx) return;
    if (reset) {
      this.fadeOut(0.46);
      this.ticket++;
      this.stage = -1;
      this.buffer = null;
      this.offset = 0;
    } else if (!this.paused && this.track) {
      const now = this.ctx.currentTime;
      this.offset = (now - this.track.start) % this.buffer.duration;
      this.fadeOut(0.19);
    }
    this.paused = true;
  }
  play() {
    if (this.paused || !this.buffer || this.track) return;
    const c = this.ctx,
      t = c.currentTime;
    const voice = c.createBufferSource(),
      volume = c.createGain();
    voice.buffer = this.buffer;
    voice.loop = true;
    volume.gain.setValueAtTime(0.01, t);
    volume.gain.linearRampToValueAtTime(1, t + 0.34);
    voice.connect(volume).connect(this.music);
    voice.start(t, this.offset || 0);
    this.track = { voice, volume, start: t - (this.offset || 0) };
  }
  update(active, n) {
    if (!this.ctx || !this.tracks[n]) return;
    if (!active || this.settings.music <= 0) {
      this.pause();
      return;
    }
    this.paused = false;
    if (n === this.stage) {
      this.play();
      return;
    }
    this.stage = n;
    this.offset = 0;
    this.fadeOut(0.72);
    this.buffer = null;
    const id = ++this.ticket;
    decode(this.ctx, this.tracks[n])
      .then((buf) => {
        if (id !== this.ticket) return;
        this.buffer = buf;
        this.play();
      })
      .catch((err) => console.warn('配乐解码失败', err));
  }
}
