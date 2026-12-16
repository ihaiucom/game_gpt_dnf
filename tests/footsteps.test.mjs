import test from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/combat.js';
import { Footsteps } from '../src/footsteps.js';
import { Sound } from '../src/audio.js';

const slot = (cue) => Math.round(cue.offset / 0.6);
const foot = (speed, side) => ({ kind: 'hero', side, speed, scale: 1 });
test('双脚独立轮换，走路、跑步各六种，不在换轮时重复', () => {
  for (const speed of [3, 8.4]) {
    const bank = new Footsteps(() => 0.37);
    const steps = Array.from({ length: 12 }, (_, i) => bank.cue('foot', foot(speed, i % 2 ? 1 : -1), i * 0.168));
    const ids = steps.map(slot);
    const start = speed === 3 ? 0 : 6;
    assert.deepEqual(
      ids.slice(0, 6).sort((a, b) => a - b),
      [0, 1, 2, 3, 4, 5].map((n) => start + n),
    );
    for (const [i, c] of steps.entries()) {
      assert.equal(Math.sign(c.pan), i % 2 ? 1 : -1);
      assert.equal(ids[i] % 2, i % 2);
      if (i >= 2) assert.notEqual(ids[i], ids[i - 2]);
    }
  }
});

test('落地力度控制音高和音量，短时间内的重复落脚与群怪踏步不会盖过玩家', () => {
  const bank = new Footsteps(() => 0.5);
  const soft = bank.cue('land', { impact: 0.2 }, 0);
  const hard = bank.cue('land', { impact: 1 }, 1);
  assert.ok(hard.volume > soft.volume && hard.rate < soft.rate);
  assert.equal(bank.cue('foot', foot(5, -1), 1.032), undefined);
  const mob = { ...foot(3, 1), kind: 'guard' };
  assert.ok(bank.cue('foot', mob, 1.161));
  assert.equal(bank.cue('foot', mob, 1.192), undefined);
  assert.ok(bank.cue('foot', foot(5, 1), 1.192));
  assert.equal(bank.cue('dash', { act: { dx: 0 } }, 2).sweep, 0);
  assert.ok(bank.cue('dash', { act: { dx: -1 } }, 3).sweep < 0);
});

test('切换场地不依赖配乐，移动音效使用正确片段并响应静音', () => {
  const s = new Sound();
  s.ctx = { currentTime: 0 };
  s.steps = {};
  s.settings = { sound: 70, music: 0 };
  const played = [];
  s.sample = (buf, cue) => {
    assert.equal(buf, s.steps);
    played.push(cue);
  };
  s.voice = () => assert.fail('已经使用录音，不能再叠加旧的扫频');
  for (const n of [2, 0, 1]) {
    s.event('stage', { n });
    for (const [type, first, last] of [
      ['push', 22, 23],
      ['foot', 0, 5],
      ['jump', 12, 14],
      ['land', 15, 17],
      ['skid', 18, 19],
      ['dash', 20, 21],
    ]) {
      s.ctx.currentTime += 0.3;
      s.event(type, { ...foot(5, 1), x: 0, z: 0, face: 1, impact: 1, travelX: 4 });
      const cue = played.at(-1),
        id = slot(cue) - 24 * n;
      assert.ok(id >= first && id <= last);
      assert.ok(cue.offset + cue.duration < 43.2);
      assert.ok(Object.values(cue).every(Number.isFinite));
    }
  }
  s.settings.sound = 0;
  s.event('jump', { travelX: 5 });
  assert.equal(played.length, 18);
});

test('起步、反向冲刺和急停各有一次摩擦声，顶墙、腾空和顿帧不重复触发', () => {
  const sounds = [];
  const game = new Battle({
    training: true,
    emit: (type, p) => {
      if (['push', 'skid'].includes(type)) sounds.push([type, p.face]);
    },
  });
  function run(ticks, x = 0) {
    for (let i = 0; i < ticks; i++) game.step(1 / 120, { x, run: true });
  }
  run(50, 1);
  run(48, -1);
  run(50);
  assert.deepEqual(sounds, [
    ['push', 1],
    ['skid', 1],
    ['skid', -1],
  ]);
  game.hero.x = 7.35;
  run(45, 1);
  assert.equal(sounds.length, 3);
  game.press('jump');
  run(44, -1);
  game.stop = 0.08;
  run(6, 1);
  assert.equal(sounds.length, 3);
});
