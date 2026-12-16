import { clamp } from './combat.js';
const { sin, cos, PI } = Math;
const fur = '#17152d',
  dark = '#282146',
  armor = '#463472',
  light = '#917bd6',
  pale = '#ffedce';
// The hound has its own spine, articulated jaw, two ears, four chains of legs,
// five vertebrae in its tail and a pair of independently moving mane crests.
export function hound({ joint, oval, jewel, spike, line, cord, gem, gold, lit }) {
  const hips = joint('hips', null, -0.29, 0.78, 0);
  const chest = joint('chest', 'hips', 0.52, 0.06, 0);
  const neck = joint('neck', 'chest', 0.25, 0.16, 0);
  const head = joint('head', 'neck', 0.24, 0.025, 0);
  const jaw = joint('jaw', 'head', 0.046, -0.065, 0);
  oval(hips, fur, 0.02, 0.012, 0, 0.48, 0.254, 0.218);
  oval(chest, dark, 0, 0, 0, 0.52, 0.348, 0.31, 0.18);
  oval(neck, fur, 0, 0, 0, 0.36, 0.33, 0.321, -0.12);
  oval(head, dark, 0, 0.041, 0, 0.302, 0.243, 0.234);
  oval(head, fur, 0.231, -0.023, 0, 0.225, 0.105, 0.159, -0.22);
  oval(head, armor, 0.193, 0.024, 0, 0.222, 0.082, 0.137, -0.23);
  oval(head, fur, 0.406, -0.019, 0, 0.076, 0.056, 0.102);
  oval(jaw, fur, 0.163, -0.047, 0, 0.209, 0.062, 0.139, -0.12);
  oval(jaw, '#b2184d', 0.196, 0.004, 0, 0.16, 0.026, 0.119);
  jewel(head, gold, 0.157, 0.174, 0, 0.098, 0.134, 0.121, -0.76);
  jewel(head, gem, 0.217, 0.199, 0, 0.053, 0.091, 0.064, -0.76);
  for (const s of [-1, 1]) {
    const ear = joint('ear' + s, 'head', -0.098, 0.175, s * 0.127);
    spike(ear, armor, [0, 0, 0], [-0.157, 0.299, s * 0.098], 0.13);
    spike(ear, gem, [0.065, 0.02, 0], [-0.119, 0.239, s * 0.081], 0.064);
    for (let i = 0; i < 4; i++) {
      const x = 0.15 + 0.062 * i;
      spike(
        head,
        pale,
        [x, -0.07, s * (0.157 - i * 0.011)],
        [x - 0.03, i === 2 ? -0.251 : -0.154, s * 0.118],
        0.03,
      );
      spike(jaw, pale, [x - 0.048, -0.043, s * 0.118], [x - 0.023, 0.032, s * 0.129], 0.026);
    }
    jewel(head, gem, 0.161, 0.071, s * 0.182, 0.142, 0.038, 0.043, -0.24);
    jewel(head, pale, 0.183, 0.071, s * 0.215, 0.052, 0.024, 0.016, -0.24);
    spike(head, lit, [0.219, 0.083, s * 0.15], [-0.203, 0.203, s * 0.281], 0.074);
    for (let i = 0; i < 3; i++) {
      const y = 0.048 - i * 0.087;
      spike(head, i === 0 ? light : armor, [0.065, y, s * 0.168], [-0.318, y - 0.023 - i * 0.038, s * 0.35], 0.107);
      spike(neck, i === 1 ? lit : dark, [0, 0.13 - i * 0.092, s * 0.18], [-0.47, 0.39 - i * 0.17, s * 0.37], 0.173);
    }
    const plume = joint('mane' + s, 'neck', -0.154, 0.178, s * 0.169);
    for (let i = 0; i < 4; i++) {
      const x = -0.36 - i * 0.073,
        y = 0.37 - 0.146 * i;
      spike(plume, i % 2 ? armor : lit, [0, -i * 0.047, 0], [x, y, s * 0.21], 0.114);
      spike(plume, gem, [-0.054, -i * 0.047 + 0.042, s * 0.11], [x, y + 0.015, s * 0.21], 0.033);
    }
    const pt = [-0.23, 0.34, 0.322 * s];
    line(neck, armor, [0.02, 0.107, 0.197 * s], pt, 0.094, 0.063);
    spike(neck, gold, pt, [-0.501, 0.521, s * 0.385], 0.068);
    for (const front of [false, true]) {
      const key = (front ? 'f' : 'b') + s;
      const high = joint(
        'leg' + key,
        front ? 'chest' : 'hips',
        front ? 0.095 : -0.116,
        front ? -0.062 : 0,
        0.162 * s,
      );
      const low = joint('shin' + key, 'leg' + key, 0, -0.409, 0);
      const foot = joint('paw' + key, 'shin' + key, 0, -0.38, 0);
      oval(high, fur, 0, -0.129, 0, 0.181, 0.292, 0.151);
      oval(high, armor, 0, -0.085, s * 0.063, 0.174, 0.223, 0.117);
      jewel(high, lit, 0, -0.048, s * 0.148, 0.18, 0.24, 0.071, -0.34);
      jewel(high, gold, 0, -0.048, s * 0.172, 0.103, 0.158, 0.071, -0.34);
      jewel(high, gem, 0, -0.048, s * 0.19, 0.072, 0.116, 0.063, -0.34);
      line(low, fur, [0, 0, 0], [0, -0.379, 0], 0.111, 0.068);
      for (const y of [-0.083, -0.222]) line(low, lit, [0, y, 0], [0, y + 0.044, 0], 0.104, 0.117);
      spike(low, armor, [0, -0.06, 0], [-0.168, 0.15, 0.028 * s], 0.064);
      oval(foot, dark, 0.054, -0.019, 0, 0.158, 0.079, 0.103);
      for (let j = -1; j <= 1; j++) {
        oval(foot, fur, 0.12, -0.033, 0.069 * j, 0.091, 0.063, 0.048);
        spike(foot, pale, [0.16, -0.028, 0.069 * j], [0.255, -0.083, 0.07 * j], 0.034);
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const b = joint('tip' + i, i ? 'tip' + (i - 1) : 'hips', i ? -0.166 : -0.279, i ? 0 : 0.103, 0);
    oval(b, i % 2 ? dark : armor, -0.061, 0, 0, 0.157, 0.1 - 0.005 * i, 0.091 - 0.005 * i);
    for (const s of [-1, 1])
      cord(
        b,
        gem,
        [
          [0, 0.012, s * 0.081],
          [-0.08, 0.028, s * 0.088],
          [-0.19, 0.019, s * 0.074],
        ],
        0.013,
      );
    spike(b, i === 4 ? gem : lit, [0, 0.034, 0], [-0.246, 0.146, 0], 0.062);
    if (i === 4) {
      spike(b, armor, [0, 0, 0], [-0.436, 0, 0], 0.157);
      spike(b, gem, [-0.11, 0.074, 0], [-0.487, 0, 0], 0.09);
    }
  }
}
export function poseHound(b, a, t, fall, stagger, step) {
  const p = a.act?.name === 'pounce' ? a.act : null;
  const q = p ? clamp(p.t / p.wind) : 0,
    jump = clamp((q - 0.4) / 0.6);
  const spring = sin(jump * PI),
    bite = p ? Math.exp(-Math.max(0, p.t - p.wind) * 10) * jump ** 5 : 0;
  const load = p ? sin(PI * clamp(q / 0.57)) : 0;
  const gait = a.step + PI / 2;
  const air = a.y > 0.05 ? 1 : spring;
  const level = 0.773 - 0.186 * load - 0.14 * bite + 0.079 * step * cos(gait * 2) + 0.033 * sin(t * 4.9 + a.id);
  b.hips.position.y = level * (1 - fall) + 0.201 * fall;
  b.hips.rotation.z = fall * 1.97 + 0.33 * stagger + 0.18 * sin(jump * 2 * PI);
  b.chest.rotation.z = -0.372 * load - 0.25 * bite + 0.116 * step * sin(gait * 2) + 0.23 * stagger;
  b.neck.rotation.z = 0.146 * sin(3 * t) - 0.263 * step + 0.15 * spring;
  b.head.rotation.set(0, 0.22 * sin(2 * t + a.id), -0.161 + 0.12 * step + 0.26 * load - 0.34 * bite);
  b.jaw.rotation.z = -0.164 - 0.41 * load - 0.52 * spring + 0.112 * sin(8 * t) + 0.116 * bite;
  for (const s of [-1, 1]) {
    b['ear' + s].rotation.z = 0.19 * sin(5 * t + s) + 0.55 * step + 0.41 * load;
    b['mane' + s].rotation.z = 0.23 * sin(6 * t + s) + 0.26 * step + 0.51 * bite - 0.32 * spring;
    for (const front of [false, true]) {
      const key = (front ? 'f' : 'b') + s,
        dir = front ? 1 : -1;
      const phase = gait + (s < 0 ? PI : 0) + (front ? 0 : 2.91);
      const x = 0.085 * s + step * 0.387 * sin(phase) * a.reverse + dir * (0.076 + 0.12 * load);
      const y = level - 0.105 - 0.234 * step * Math.max(cos(phase), 0);
      const knee = -dir * 2 * Math.acos(clamp(Math.hypot(x, y) / 0.789, 0.13, 0.999));
      const leg = Math.atan2(x, y) - knee / 2 + air * dir * 0.96;
      b['leg' + key].rotation.z = leg;
      b['shin' + key].rotation.z = knee;
      b['paw' + key].rotation.z = -leg - knee + air * dir * 0.73;
    }
  }
  for (let i = 0; i < 5; i++)
    b['tip' + i].rotation.set(
      0,
      0.21 * sin(t * 4.3 - 0.81 * i),
      -0.153 + 0.31 * sin(t * 5.7 - i * 0.83) + step * 0.099 + load * 0.143,
    );
}
