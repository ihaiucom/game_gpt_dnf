import * as T from 'three/webgpu';
import { clamp } from './combat.js';

const { sin, cos } = Math;
const link = () => ({ angle: 0, velocity: 0 });
function damp(node, goal, stiffness, drag, h) {
  node.velocity += ((goal - node.angle) * stiffness - node.velocity * drag) * h;
  node.angle += node.velocity * h;
}

// Each panel has its own mass and delay. Store angles in panel space, then
// convert to local rotations so the tip doesn't amplify every joint above it.
export function drape(actor, a, sign, t, dt, step, drive, rush, land) {
  const { b, spring } = actor;
  const panel = (spring[sign] ??= Array.from({ length: 4 }, link));
  const side = sign === 1 ? 1 : 0.88;
  const accel = clamp(a.vy / 12, -1, 1);
  const speed = step * 0.77 + drive * 0.73 + rush * 0.81 + Math.abs(a.travelX || 0) * 0.036;
  const air = clamp(a.y * 0.9);
  const fan = spring.turn * 0.74 + Math.min(1, speed) * 0.82 + land * 0.46;
  const lift = 0.134 + 0.38 * speed + spring.turn * 0.34 + 0.21 * air - 0.28 * accel + 0.45 * land;
  const stride = step * sign * sin(a.step - 0.8) * 0.17;
  const gust = sin(t * 4.1 + sign) * 0.045 + sin(t * 2.8 + sign * 0.45) * 0.054;
  const goal = lift + stride + gust + actor.bank * sign * 0.29;
  for (let left = dt; left > 0; left -= 1 / 120) {
    const h = Math.min(left, 1 / 120);
    for (let i = 0; i < 4; i++) {
      const prev = panel[i - 1];
      const target = i === 0 ? goal : prev.angle * 0.81 + goal * 0.19;
      damp(panel[i], target, (488 - i * 83) * side, 31 - i * 5.8, h);
    }
  }
  let previous = 0;
  for (let i = 0; i < 4; i++) {
    const bone = i === 0 ? b['tail' + sign] : b['hem' + sign + 'x' + i];
    const wave = sin(t * (5.1 + 1.8 * speed) - i * 1.06 + sign * 0.89 - a.step * 0.08);
    const flutter = wave * (0.023 + 0.032 * fan) * i;
    const settle = clamp((0.99 - b.hips.position.y - a.y) * 1.76);
    // The longer back layer needs a little more clearance in deep poses.
    const bend = Math.max(0.035 + settle * 0.65, panel[i].angle) + (sign < 0 ? 0.079 : 0);
    const angle = -bend * (0.32 + 0.251 * i) + flutter;
    bone.rotation.set(
      -sign * ((i === 0 ? 0.067 : 0.017) + fan * 0.048 + 0.021 * wave) + 0.044 * actor.bank,
      sign * (0.042 * wave + 0.057 * drive + 0.041 * spring.turn) - actor.bank * 0.041,
      angle - previous,
    );
    previous = angle;
  }
}

const orientation = new T.Quaternion(),
  aim = new T.Quaternion(),
  angles = new T.Euler();
const socket = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.81);
const inverseSocket = socket.clone().invert();
const palm = new T.Vector3(),
  tip = new T.Vector3(),
  axis = new T.Vector3(),
  up = new T.Vector3(0, 1, 0);
const tilt = new T.Quaternion();

// Keep the sword fixed in the fist. Rotate the forearm along its own axis,
// then solve the wrist for the requested cutting plane in character space.
export function grip(actor, a, dt, step, rush, pitch, yaw, twist, contact, t, flight) {
  const { b } = actor;
  const grip = (actor.grip ??= { sweep: link(), flex: link(), roll: link() });
  // Keep a forward guard for walking and small adjustments. Only trail
  // the blade on a sustained sprint, leap or dash.
  const trailing = step > 0.55 && a.gaitSpeed > (grip.sweep.angle > 0.5 ? 5.8 : 6.4);
  const target = Math.max(trailing ? 1 : 0, rush, a.y && !a.act ? 1 : 0);
  const lag = step * sin(a.step - 0.93) * 0.029 + Math.max(0, -a.vy) * 0.011;
  for (let d = dt; d > 0; d -= 1 / 120) {
    const h = Math.min(d, 1 / 120);
    damp(grip.sweep, target, 242, 30, h);
    damp(grip.flex, lag, 436, 26, h);
    damp(grip.roll, step * 0.055 * cos(a.step - 0.76) + twist * 0.44, 525, 30, h);
  }
  const free = 1 - contact;
  const carry = clamp(grip.sweep.angle) * free;
  yaw -= carry * (2.83 + 0.032 * cos(a.step - 0.24));
  pitch += carry * 0.33 + grip.flex.angle * free;
  const roll = twist + grip.roll.angle * free;
  // Include the current shoulder in the solution, without rotating the hilt
  // inside the hand as the elbow bends or the forearm changes direction.
  const forearm = b.armLow1;
  forearm.rotation.order = 'ZYX';
  forearm.rotation.y = yaw * 0.54 + roll * 0.24;
  forearm.rotation.x = roll * 0.14;
  transition(actor, a.act || (flight ? 'flight' : null), t);
  // Palm origin and cutting angle are measured above the floor in rig space.
  // A low backswing should skim the ground without burying the blade.
  palm.copy(b.hand1.position);
  for (const part of [forearm, b.arm1, b.chest, b.hips]) palm.applyQuaternion(part.quaternion).add(part.position);
  orientation
    .copy(b.hips.quaternion)
    .multiply(b.chest.quaternion)
    .multiply(b.arm1.quaternion)
    .multiply(forearm.quaternion)
    .invert();
  aim.setFromEuler(angles.set(roll, yaw, pitch, 'YZX'));
  const blend = actor.blend;
  if (blend.changed) blend.startAim = blend.lastAim.clone();
  if (blend.mix < 1) aim.slerp(blend.startAim, 1 - blend.mix);
  tip.set(1.81, 0.154, 0).applyQuaternion(aim);
  const minY = 0.097 - palm.y - a.y;
  if (tip.y < minY) {
    const length = tip.length();
    const delta = Math.asin(clamp(minY / length, -1, 1)) - Math.asin(clamp(tip.y / length, -1, 1));
    axis.crossVectors(tip, up).normalize();
    aim.premultiply(tilt.setFromAxisAngle(axis, delta));
  }
  (blend.lastAim ??= new T.Quaternion()).copy(aim);
  b.hand1.quaternion.copy(orientation).multiply(aim).multiply(inverseSocket);
  b.blade.quaternion.copy(socket);
}

// Blend from the last pose when changing actions, including canceled recovery.
// At contact the authored pose wins. No simulation advances during hit stop.
function transition(actor, move, t) {
  const b = actor.b;
  const state = (actor.blend ??= {
    move,
    parts: [
      'hips',
      'chest',
      'head',
      'arm1',
      'arm-1',
      'armLow1',
      'armLow-1',
      'hand-1',
      'thigh1',
      'thigh-1',
      'shin1',
      'shin-1',
      'foot1',
      'foot-1',
    ].map((k) => ({
      bone: b[k],
      last: b[k].quaternion.clone(),
      from: new T.Quaternion(),
    })),
    hip: b.hips.position.clone(),
    fromHip: new T.Vector3(),
    start: -1,
  });
  state.changed = state.move !== move;
  if (state.changed) {
    state.move = move;
    state.start = t - (move?.t || 0);
    state.duration = move ? Math.min(0.074, (move.times?.[0] ?? 0.125) * 0.53) : 0.098;
    state.fromHip.copy(state.hip);
    for (const p of state.parts) p.from.copy(p.last);
  }
  const q = state.duration ? clamp((t - state.start) / state.duration) : 1;
  const mix = (state.mix = q * q * (3 - 2 * q));
  if (q < 1) b.hips.position.lerp(state.fromHip, 1 - mix);
  state.hip.copy(b.hips.position);
  for (const p of state.parts) {
    if (q < 1) p.bone.quaternion.slerp(p.from, 1 - mix);
    p.last.copy(p.bone.quaternion);
  }
}
