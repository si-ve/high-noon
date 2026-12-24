// The player character: a rounded cowboy. Body, arms, weapon and hat are one baked mesh each, so the arms can hold
// what he is using and hats can fly. Both legs are one mesh on a small skeleton, so the knees bend when he walks.
// He fits the hit boxes: nothing of the head above HEAD_BOTTOM is wider than HEAD_HALF_WIDTH.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { GATLING_BAR } from './frontier.js';
import { ball, bone, coarsely, isCoarse, loft, sidesOf, turned } from './shapes.js';
import { LOW_DROP, SCARF_COLORS } from '../../shared/constants.js';
import { WEAPONS } from '../../shared/weapons.js';

export const TEAM_LOOK = {
  outlaws: { body: '#c0392b', vest: '#3a2418', hat: '#1b1612', legs: '#2f241d', tag: '#ff9a8a', band: '#ff5240' },
  lawmen: { body: '#3b7bd8', vest: '#6b4a2a', hat: '#e0bd7c', legs: '#2b3648', tag: '#9cc4ff', band: '#2f7dff' },
};
// Orange and blue differ for every kind of colour blindness; red and blue in the dust do not (Okabe and Ito's pair).
const USUAL = structuredClone(TEAM_LOOK), SAFE = { outlaws: { body: '#e69f00', tag: '#ffc65c', band: '#ffa91f' }, lawmen: { body: '#0a5fb4', tag: '#8cc8ff', band: '#2f9bff' } };
let palette = 'usual';
export function teamColors(safe) {
  palette = safe ? 'safe' : 'usual';
  for (const team of Object.keys(TEAM_LOOK)) { Object.assign(TEAM_LOOK[team], USUAL[team], safe && SAFE[team]); for (const m of Object.values(sides[team])) m.userData.rim.value.set(TEAM_LOOK[team].band); }
}
export const HAT_NAMES = ['Stetson', 'Bowler', 'Sombrero', 'Top hat', 'Gambler', 'Coonskin'];
const HIP = 0.8, KNEE = 0.43, ANKLE = 0.09, LEG_X = 0.11, SKIN = '#e8b88c', CREASE = '#c08a64', HAIR = '#4a2c16', LEATHER = '#24160c', BRASS = '#d4af37';

const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);

// `holstered`: the revolver is in its holster, not in his hand.
function bodyParts(team, look, scarf, holstered) {
  const torso = [[0.001, 0.79], [0.18, 0.8], [0.2, 0.9], [0.185, 1.0], [0.23, 1.16], [0.255, 1.3], [0.22, 1.4], [0.11, 1.47], [0.001, 1.48]];
  const vest = [[0.2, 0.89], [0.198, 1.0], [0.243, 1.16], [0.269, 1.3], [0.232, 1.4], [0.13, 1.47]];
  const head = 1.62;
  const parts = [
    turned(torso, look.body, { sz: 0.66, around: 20 }),
    turned(vest, look.vest, { sz: 0.69, around: 20, from: Math.PI + 0.5, length: Math.PI * 2 - 1 }),     // open at the front
    turned([[0.19, 0.83], [0.215, 0.845], [0.215, 0.885], [0.19, 0.9]], LEATHER, { sz: 0.68 }),         // belt
    box(0.09, 0.065, 0.025, BRASS, 0, 0.866, -0.148),
    turned([[0.001, 0.72], [0.15, 0.74], [0.19, 0.82], [0.18, 0.86]], look.legs, { sz: 0.66 }),           // seat of the trousers
    ball(0.085, look.body, -0.23, 1.36, 0, 1, 0.9, 1), ball(0.085, look.body, 0.23, 1.36, 0, 1, 0.9, 1),  // shoulders
    part(new THREE.CylinderGeometry(0.062, 0.07, 0.1, 10), SKIN, 0, 1.49, 0),
    ball(0.142, SKIN, 0, head, 0, 0.98, 1.12, 1, 16, 12),
    ball(0.147, HAIR, 0, head + 0.012, 0.022, 1, 1.1, 0.94, 14, 10),                                      // hair at the back
    ball(0.028, SKIN, 0, head - 0.012, -0.145, 0.9, 1.25, 1),                                             // nose
    ...[-1, 1].flatMap(s => [
      ball(0.016, '#f4ead8', s * 0.05, head + 0.022, -0.128, 1.2, 0.8, 0.8, 8, 6), ball(0.009, '#241610', s * 0.05, head + 0.022, -0.141, 1, 1, 0.7, 8, 6),
      box(0.055, 0.014, 0.022, HAIR, s * 0.052, head + 0.05, -0.132),                                     // eyebrow
      ball(0.03, SKIN, s * 0.14, head, 0.005, 0.6, 1.1, 0.8, 8, 6),                                       // ear
      ...bone([s * 0.006, head - 0.052, -0.142], [s * 0.07, head - 0.072, -0.122], 0.016, 0.006, HAIR, 6),  // moustache
    ]),
  ];
  const band = part(new THREE.TorusGeometry(0.085, 0.028, 8, 16), scarf, 0, 1.475, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.15, 1.1, 1);
  const drape = part(new THREE.ConeGeometry(0.11, 0.17, 8), scarf, 0, 1.39, -0.146); drape.rotation.x = Math.PI + 0.32; drape.scale.set(1, 1, 0.2);
  parts.push(band, drape, ...bone([0.245, 0.825, -0.02], [0.275, 0.62, -0.02], 0.055, 0.035, '#3a2212', 8));                   // the drape lies on the slope of the chest
  if (holstered) parts.push(...bone([0.245, 0.83, -0.04], [0.24, 0.88, -0.085], 0.022, 0.018, '#222222', 6));
  if (team === 'lawmen') {                                                        // star
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, d = i % 2 ? 0.026 : 0.062; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); }
    const badge = part(new THREE.ExtrudeGeometry(star, { depth: 0.014, bevelEnabled: false }), '#ffd21f', 0.158, 1.28, -0.153); badge.rotation.set(-0.18, -0.46, 0, 'YXZ');      // flat on the vest, which curves away
    parts.push(badge);
  }
  return parts;
}
// A hand closed round something, seen from some way off: a palm, four fingers and a thumb. side: 1 right, -1 left. at: the middle of what it holds; along: from
// the little finger to the first; palm: the side the palm lies on; half: half the thickness of the thing, [towards the palm, towards the fingers]; turn: how far
// (radians) the palm sits round towards the thumb; trigger: where the first finger goes instead.
function handParts(side, { at, along, palm, half, turn = 0, trigger = null }, elbow) {
  const V = v => new THREE.Vector3(...v), middle = V(at), a = V(along).normalize(), n = V(palm).addScaledVector(a, -V(palm).dot(a)).normalize(), f = new THREE.Vector3().crossVectors(a, n).multiplyScalar(side);
  const thick = half.map(h => Math.max(h, 0.008)), on = (angle, out, up) => middle.clone().addScaledVector(n, Math.cos(angle) * (thick[0] + out)).addScaledVector(f, Math.sin(angle) * (thick[1] + out)).addScaledVector(a, up);
  // Fingers have a length, not an angle: the angle after going `length` metres round what he holds.
  const round = (angle, length, out) => { for (let k = 0; k < 8; k++) angle += length / 8 / Math.hypot(Math.sin(angle) * (thick[0] + out), Math.cos(angle) * (thick[1] + out)); return angle; };
  const back = on(-turn, 0.013, 0), out = back.clone().sub(middle).normalize(), across = new THREE.Vector3().crossVectors(a, out).multiplyScalar(side);         // from the wrist to the knuckles
  back.addScaledVector(across, -0.012);
  const wrist = back.clone().addScaledVector(V(elbow).sub(back).normalize().multiplyScalar(0.7).addScaledVector(across, -0.6).normalize(), 0.066);
  if (isCoarse()) return { wrist, back, parts: [ball(0.052, SKIN, ...back.clone().lerp(middle, 0.4).toArray())] };
  const toward = p => { const v = V(p).sub(middle); return middle.clone().addScaledVector(a, v.dot(a)).toArray(); };
  const digit = (path, r0, r1) => loft(path.map(p => p.toArray()), { size: u => { const r = r0 + (r1 - r0) * u; return [r, r * 1.08]; }, toward, rings: 5, sides: 5, base: false, skin: SKIN, crease: CREASE });
  const parts = [ball(1, SKIN, ...back.toArray(), 0.04, 0.045, 0.018, 9, 6)]; parts[0].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(across.clone().multiplyScalar(side), a, out));
  [0.074, 0.084, 0.078, 0.062].forEach((length, i) => {
    const up = 0.031 - 0.0205 * i, from = 0.3 - turn, r = i === 3 ? 0.0098 : 0.0112;
    if (i === 0 && trigger) { const knuckle = on(from, 0.012, up), end = V(trigger).addScaledVector(n, 0.004); parts.push(digit([knuckle, knuckle.clone().lerp(end, 0.55).addScaledVector(n, 0.008), end], r, 0.0092)); return; }
    parts.push(digit([0, 1, 2, 3].map(k => on(round(from, length * k / 3, 0.01), 0.01, up)), r, r * 0.84));
  });
  parts.push(digit([0, 1, 2, 3].map(k => on(round(-turn - 0.55, -0.062 * k / 3, 0.012), 0.012, 0.014 + 0.009 * k)), 0.0142, 0.0105));       // the thumb goes the other way round, higher up
  return { wrist, back, parts };
}
// How each weapon is held: for either arm shoulder and elbow, and what the hand is closed round (handParts). A long gun lies under the right arm, beside the
// body, and the left arm reaches across the chest.
const LONG_X = 0.3, UP = [0, 1, 0], AHEAD = [0, 0, -1], BOW = { x: 0.2, y: 1.23, z: -0.6, nock: [0.2, 1.28, -0.2] };
const FREE = { arm: [[-0.27, 1.37, 0], [-0.37, 1.1, 0.02]], at: [-0.335, 0.785, -0.05], along: [0, -0.15, -1], palm: [-1, 0.1, 0], half: [0.02, 0.026], free: true };
const ARM = [[0.27, 1.37, 0], [0.39, 1.15, 0.08]], other = h => ({ ...h, arm: h.arm.map(([x, y, z]) => [-x, y, z]), at: [-h.at[0], ...h.at.slice(1)], along: [-h.along[0], ...h.along.slice(1)], palm: [-h.palm[0], ...h.palm.slice(1)], trigger: h.trigger && [-h.trigger[0], ...h.trigger.slice(1)] });
const pistol = { arm: ARM, at: [0.35, 1.115, -0.28], along: [0, 0.94, -0.34], palm: [1, 0, 0], half: [0.021, 0.0325], turn: 0.6, trigger: [0.35, 1.142, -0.345] };
const upright = (y, z, r) => ({ right: { arm: ARM, at: [0.35, y, z], along: UP, palm: [0.7, 0, 0.7], half: [r, r] }, left: FREE });       // a bottle, a pot, sticks
const long = (y, half) => ({ right: { arm: [[0.27, 1.37, 0], [0.42, 1.18, 0.17]], at: [LONG_X, 1.19, -0.12], along: [0, 0.22, -0.98], palm: [1, 0, 0], half: [0.029, 0.045], turn: 0.5, trigger: [LONG_X, 1.16, -0.252] },
  left: { arm: [[-0.23, 1.36, -0.05], [-0.03, 1.18, -0.28]], at: [LONG_X, y, -0.45], along: AHEAD, palm: [-0.35, -0.94, 0], half } });
const crank = { arm: [[0.27, 1.37, 0], [0.25, 1.17, -0.2]], at: [0.12, GATLING_BAR.y, GATLING_BAR.z], along: [-1, 0, 0], palm: [0, 0.35, 0.94], half: [GATLING_BAR.r, GATLING_BAR.r] };
const HOLDS = {
  pistol: { right: pistol, left: FREE }, twin: { right: pistol, left: other(pistol) }, sawedoff: { right: { ...pistol, at: [0.35, 1.11, -0.27], along: [0, 0.92, -0.39], half: [0.03, 0.0375], trigger: [0.35, 1.14, -0.335] }, left: FREE },
  long: long(1.19, [0.03, 0.0275]), shotgun: long(1.2, [0.0275, 0.05]), evans: long(1.195, [0.035, 0.034]), gatling: { right: crank, left: other(crank) },
  bow: { right: { arm: [[0.27, 1.37, 0], [0.46, 1.22, 0.06]], at: BOW.nock, along: UP, palm: [1, 0, 0], half: [0.004, 0.004], turn: 0.3 }, left: { arm: [[-0.23, 1.36, -0.05], [-0.05, 1.25, -0.34]], at: [BOW.x, BOW.y, BOW.z], along: UP, palm: [-1, 0, 0], half: [0.02, 0.018], turn: 0.9 } },
  knife: { right: { arm: ARM, at: [0.35, 1.15, -0.335], along: [0, 0.2, -1], palm: [1, 0, 0], half: [0.018, 0.024], turn: 0.5 }, left: FREE },
  dynamite: upright(1.195, -0.392, 0.066), smokepot: upright(1.18, -0.37, 0.088), firebottle: upright(1.18, -0.37, 0.05),
  beartrap: { right: { arm: ARM, at: [0.35, 1.16, -0.36], along: [-1, 0, 0], palm: [0, 0.7, 0.7], half: [0.016, 0.016] }, left: FREE },
};
const PISTOLS = new Set(['revolver', 'walker', 'colts', 'sawedoff']);
const holdOf = id => (HOLDS[id] ? id : id === 'colts' ? 'twin' : WEAPONS[id]?.slot === 1 ? 'long' : 'pistol');
// Where his hands are on a weapon: [{ side, at, reach: half the thickness there }]. For the checks (npm run looks).
export const gripsOf = weapon => Object.entries(HOLDS[holdOf(weapon)]).filter(([, h]) => !h.free).map(([side, h]) => ({ side, at: h.at, reach: Math.max(...h.half) }));
function armParts(look, hold) {
  return Object.entries(HOLDS[hold]).flatMap(([side, h]) => {
    const [s, e] = h.arm, { wrist, back, parts } = handParts(side === 'left' ? -1 : 1, h, e), w = wrist.toArray(), length = Math.hypot(...w.map((c, i) => c - e[i])), from = metres => w.map((c, i) => c + (e[i] - c) * metres / length);
    return [...bone(s, e, 0.078, 0.062, look.body), bone(e, from(0.03), 0.06, 0.046, look.body)[0], bone(from(0.055), from(0.02), 0.052, 0.052, look.body)[0], ball(0.051, look.body, ...from(0.026), 1, 1, 1, 9, 5),      // sleeve and cuff
      bone(from(0.03), w, 0.035, 0.033, SKIN, 8)[0], ball(0.033, SKIN, ...w, 1, 1, 1, 8, 5), bone(w, back.toArray(), 0.033, 0.026, SKIN, 8)[0], ...parts];
  });
}
const tubeZ = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, sidesOf(8)), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
const tubeX = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 8), color, x, y, z); m.rotation.z = Math.PI / 2; return m; };
const wire = (from, to, r, color, sides = 4) => bone(from, to, r, r, color, sides)[0];                  // a string, a shaft: a thin bar from one point to another
const tilted = (m, rx) => { m.rotation.x = rx; return m; };
const STEEL = '#3b3d42', BLUED = '#2b2e36', WOOD = '#7a4a25', GRAIN = '#946033';
// What the others see in a cowboy's hands: the same guns as in first person, with fewer parts. Where the hands are on them: HOLDS above.
const HELD = {
  revolver: () => { const x = 0.35; return [
    tubeZ(0.02, 0.25, '#5a5e66', x, 1.225, -0.5), tubeZ(0.012, 0.2, STEEL, x, 1.195, -0.47), box(0.012, 0.03, 0.02, STEEL, x, 1.252, -0.61),       // barrel, ejector rod, front sight
    box(0.05, 0.085, 0.13, '#474b54', x, 1.2, -0.36), tubeZ(0.044, 0.09, STEEL, x, 1.2, -0.36),                                                // frame, cylinder
    ...[0, 1, 2, 3, 4, 5].map(i => tubeZ(0.012, 0.094, '#202226', x + Math.cos(i * Math.PI / 3) * 0.028, 1.2 + Math.sin(i * Math.PI / 3) * 0.028, -0.36)),   // chambers
    ...gripOf(x), box(0.01, 0.012, 0.03, STEEL, x, 1.246, -0.3), tilted(box(0.046, 0.02, 0.07, BRASS, x, 1.042, -0.253), -0.35),              // grip and hammer, rear notch, butt plate
    ...guard(x, 1.118, -0.35),
  ]; },
  rifle: () => { const x = LONG_X; return [
    tubeZ(0.02, 0.66, BLUED, x, 1.25, -0.72), tubeZ(0.017, 0.5, '#191a1e', x, 1.207, -0.66), box(0.01, 0.028, 0.016, STEEL, x, 1.278, -1.03), box(0.05, 0.05, 0.03, BLUED, x, 1.225, -0.89),   // barrel, magazine, sight, band
    box(0.055, 0.06, 0.3, GRAIN, x, 1.19, -0.56), box(0.062, 0.105, 0.24, BRASS, x, 1.215, -0.28), box(0.064, 0.05, 0.1, STEEL, x, 1.235, -0.2),   // fore-end, receiver, bolt
    tilted(box(0.016, 0.045, 0.026, STEEL, x, 1.283, -0.175), 0.5), box(0.03, 0.02, 0.04, STEEL, x, 1.275, -0.33),                                // hammer, rear sight
    box(0.014, 0.012, 0.16, BRASS, x, 1.14, -0.23), box(0.014, 0.045, 0.012, BRASS, x, 1.16, -0.31), box(0.014, 0.05, 0.012, BRASS, x, 1.16, -0.15), tilted(box(0.008, 0.035, 0.01, STEEL, x, 1.16, -0.26), 0.3),   // lever loop, trigger
    ...stock(x), tilted(box(0.064, 0.13, 0.02, BRASS, x, 1.134, 0.212), 0.12),                                                                // wrist, stock, butt plate
  ]; },
  shotgun: () => { const x = LONG_X; return [
    tubeZ(0.031, 0.62, BLUED, x - 0.033, 1.25, -0.62), tubeZ(0.031, 0.62, BLUED, x + 0.033, 1.25, -0.62), box(0.014, 0.014, 0.6, BLUED, x, 1.275, -0.62), box(0.012, 0.016, 0.012, BRASS, x, 1.29, -0.91),   // barrels, rib, bead
    box(0.1, 0.055, 0.26, GRAIN, x, 1.2, -0.53), box(0.115, 0.1, 0.19, '#6a6e77', x, 1.225, -0.24), tubeX(0.012, 0.13, STEEL, x, 1.2, -0.33),       // fore-end, action, hinge pin
    ...[-1, 1].map(k => tilted(box(0.016, 0.045, 0.024, STEEL, x + k * 0.033, 1.288, -0.195), 0.5)), box(0.02, 0.012, 0.05, STEEL, x, 1.281, -0.26),   // two hammers, top lever
    box(0.014, 0.01, 0.1, STEEL, x, 1.15, -0.23), box(0.014, 0.035, 0.01, STEEL, x, 1.165, -0.28), ...[-0.012, 0.014].map(k => tilted(box(0.008, 0.032, 0.01, STEEL, x, 1.167, -0.24 + k), 0.3)),   // guard, two triggers
    ...stock(x, WOOD, 0.006), tilted(box(0.07, 0.135, 0.02, '#2a1a0e', x, 1.134, 0.212), 0.12),                                              // wrist, stock, pad
  ]; },
  // The blade is one outline: back, clipped point, belly.
  knife: () => { const blade = new THREE.Shape([[0.41, 1.13], [0.66, 1.129], [0.72, 1.142], [0.765, 1.17], [0.71, 1.173], [0.62, 1.19], [0.41, 1.19]].map(([f, y]) => new THREE.Vector2(f, y)));
    return [part(new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: false }).rotateY(Math.PI / 2), '#d7dde2', 0.344), box(0.015, 0.008, 0.18, '#8a9299', 0.35, 1.178, -0.52),      // blade, fuller
      box(0.05, 0.12, 0.025, BRASS, 0.35, 1.155, -0.405), box(0.036, 0.048, 0.12, '#4a3320', 0.35, 1.15, -0.335), box(0.04, 0.054, 0.02, BRASS, 0.35, 1.15, -0.27)]; },
  dynamite: () => [...[[-0.035, 0], [0.035, 0], [0, -0.05]].flatMap(([x, z]) => [part(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 8), '#c0262a', 0.35 + x, 1.2, -0.37 + z),
    part(new THREE.CylinderGeometry(0.037, 0.037, 0.03, 8), '#e9dcc0', 0.35 + x, 1.33, -0.37 + z), part(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 4), '#3a3a3a', 0.35 + x, 1.38, -0.37 + z)]),
    ...[1.25, 1.14].map(y => part(new THREE.CylinderGeometry(0.077, 0.077, 0.03, 12), '#2a1a0e', 0.35, y, -0.387))],
};
// The newer ones, mostly the same shapes moved about. `x` is where the gun hand holds.
const gripOf = x => [tilted(box(0.042, 0.15, 0.065, WOOD, x, 1.115, -0.28), -0.35), tilted(box(0.014, 0.036, 0.018, STEEL, x, 1.25, -0.287), 0.5)];      // the grip leans back towards the hand, and so does the spur of the hammer
const guard = (x, y, z) => [tilted(box(0.008, 0.04, 0.012, STEEL, x, y + 0.022, z + 0.005), 0.3), box(0.012, 0.008, 0.075, BRASS, x, y, z), box(0.012, 0.048, 0.008, BRASS, x, y + 0.022, z - 0.035)];      // trigger and guard
const sixgun = x => [tubeZ(0.02, 0.25, '#5a5e66', x, 1.225, -0.5), box(0.05, 0.085, 0.13, '#474b54', x, 1.2, -0.36), tubeZ(0.044, 0.09, STEEL, x, 1.2, -0.36), ...gripOf(x), ...guard(x, 1.118, -0.35)];
const stock = (x, color = WOOD, wider = 0) => [tilted(box(0.058 + wider, 0.09, 0.16, color, x, 1.185, -0.09), 0.22), tilted(box(0.06 + wider, 0.12, 0.26, color, x, 1.15, 0.08), 0.12)];      // it drops towards the shoulder
const receiver = (x, color) => [box(0.062, 0.105, 0.24, color, x, 1.215, -0.28), box(0.055, 0.06, 0.24, GRAIN, x, 1.19, -0.52), box(0.014, 0.012, 0.16, color, x, 1.14, -0.23), box(0.014, 0.045, 0.012, color, x, 1.16, -0.31), box(0.014, 0.05, 0.012, color, x, 1.16, -0.15), tilted(box(0.016, 0.045, 0.026, STEEL, x, 1.283, -0.175), 0.5)];
// Drawn: the limbs bend and the string runs back to the fingers. Lying on the ground it is slack, without an arrow.
const bow = drawn => {
  const { x, y, z, nock } = BOW, bend = drawn ? 0.4 : 0.28, limb = s => tilted(box(0.022, 0.36, 0.028, WOOD, x, y + s * (0.03 + 0.18 * Math.cos(bend)), z + 0.18 * Math.sin(bend)), s * bend), tip = s => [x, y + s * (0.02 + 0.36 * Math.cos(bend)), z + 0.35 * Math.sin(bend)];
  return [limb(1), limb(-1), box(0.04, 0.09, 0.035, '#2a1a0e', x, y, z), ...(drawn ? [wire(tip(1), nock, 0.003, '#e8d9b5'), wire(tip(-1), nock, 0.003, '#e8d9b5'),
    wire(nock, [x - 0.02, nock[1], -0.74], 0.007, GRAIN, 6), box(0.004, 0.045, 0.07, '#b3262a', x - 0.002, nock[1], -0.27), box(0.012, 0.02, 0.05, STEEL, x - 0.02, nock[1], -0.75)] : [wire(tip(1), tip(-1), 0.003, '#e8d9b5')])];
};
Object.assign(HELD, {
  walker: () => [...sixgun(0.35), tubeZ(0.028, 0.34, '#3a3d44', 0.35, 1.225, -0.55), box(0.012, 0.034, 0.02, BRASS, 0.35, 1.265, -0.7), tubeZ(0.055, 0.1, '#3a3d44', 0.35, 1.2, -0.36)],
  colts: () => [...sixgun(0.35), ...sixgun(-0.35)],
  sawedoff: () => [tubeZ(0.033, 0.3, BLUED, 0.317, 1.22, -0.5), tubeZ(0.033, 0.3, BLUED, 0.383, 1.22, -0.5), box(0.11, 0.09, 0.14, '#6a6e77', 0.35, 1.2, -0.32), tilted(box(0.06, 0.15, 0.075, WOOD, 0.35, 1.11, -0.27), -0.4), ...guard(0.35, 1.115, -0.335), ...[-1, 1].map(k => tilted(box(0.016, 0.045, 0.024, STEEL, 0.35 + k * 0.033, 1.255, -0.275), 0.5))],
  carbine: () => [tubeZ(0.02, 0.46, BLUED, LONG_X, 1.25, -0.63), tubeZ(0.017, 0.34, '#191a1e', LONG_X, 1.207, -0.58), ...receiver(LONG_X, '#8a6a2a'), ...stock(LONG_X)],
  evans: () => [tubeZ(0.02, 0.66, BLUED, LONG_X, 1.25, -0.72), tubeZ(0.034, 0.44, BRASS, LONG_X, 1.2, -0.61), ...receiver(LONG_X, BRASS), ...stock(LONG_X), tilted(box(0.075, 0.08, 0.24, '#5a3418', LONG_X, 1.11, 0.08), 0.12)],
  buffalo: () => [tubeZ(0.028, 0.92, '#3a3d44', LONG_X, 1.25, -0.84), tubeZ(0.022, 0.42, BRASS, LONG_X, 1.33, -0.33), box(0.02, 0.05, 0.03, STEEL, LONG_X, 1.29, -0.48), box(0.02, 0.05, 0.03, STEEL, LONG_X, 1.29, -0.22), ...receiver(LONG_X, '#474b54'), ...stock(LONG_X)],
  bow: () => bow(true),
  smokepot: () => [ball(0.09, '#8a5030', 0.35, 1.19, -0.37, 1, 0.95, 1), part(new THREE.CylinderGeometry(0.04, 0.048, 0.06, 10), '#6b3a22', 0.35, 1.29, -0.37)],
  firebottle: () => [part(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), '#3f6b3a', 0.35, 1.18, -0.37), part(new THREE.CylinderGeometry(0.018, 0.046, 0.09, 10), '#3f6b3a', 0.35, 1.32, -0.37), box(0.035, 0.07, 0.025, '#c9a06a', 0.36, 1.4, -0.37)],
  beartrap: () => { const ring = part(new THREE.TorusGeometry(0.14, 0.016, 6, 18), '#3a3d44', 0.35, 1.02, -0.36); return [ring, box(0.29, 0.02, 0.04, STEEL, 0.35, 1.02, -0.36)]; },
});
// A weapon by itself, lying flat: what is left behind for somebody to pick up.
export function droppedGun(weapon) {
  const id = HELD[weapon] ? weapon : 'revolver', gun = id === 'bow' ? baked('lying-bow', () => bow(false)) : baked(`held-${id}`, HELD[id]), flat = new THREE.Group();
  gun.geometry.computeBoundingBox();
  const centre = gun.geometry.boundingBox.getCenter(new THREE.Vector3());
  gun.position.copy(centre).negate(); flat.add(gun); flat.rotation.z = Math.PI / 2;
  return flat;
}
// Puts a weapon into the cowboy's hands (arms posed to match). Anything unknown is shown as the revolver.
export function setHeld(group, weapon) {
  const manning = weapon === 'gatling';                      // both hands on the gun on the roof, which is drawn by itself
  const id = manning || HELD[weapon] ? weapon : 'revolver', d = group.userData, hold = holdOf(id), armed = PISTOLS.has(id), look = TEAM_LOOK[d.team] ?? TEAM_LOOK.outlaws, paint = sideOf(d.team).solid;
  if (d.weapon === id) return;
  for (const name of ['arms', 'held', ...(d.armed === armed ? [] : ['body'])]) group.getObjectByName(name)?.removeFromParent();
  const wear = (name, key, build) => { const m = baked(`${key}-${palette}-${d.team}`, build, paint); m.name = name; d.upper.add(m); };
  if (d.armed !== armed) wear('body', `body-${d.scarf}-${armed}`, () => bodyParts(d.team, look, SCARF_COLORS[d.scarf], !armed));            // with a pistol in his hand the holster is empty
  wear('arms', `arms-${hold}`, () => armParts(look, hold));
  d.weapon = id; d.armed = armed; d.casts = false;             // the new parts throw no shadow yet (renderer.js)
  if (!manning) { const held = baked(`held-${id}`, HELD[id]); held.name = 'held'; d.upper.add(held); }
  if (d.far) { d.far = false; setFar(group, true); }
}
// From some way off a cowboy is drawn with a fraction of the triangles; nobody can tell at that size.
export function setFar(group, on) {
  const d = group.userData; if (!!d.far === on) return;
  d.far = on;
  group.traverse(o => { if (!o.userData.far || o === group) return; o.userData.near ??= o.geometry; o.geometry = on ? o.userData.far() : o.userData.near; });
}
// The brim starts at the skull (HEAD_RIM is a little narrower than the head there), so there is no sky between them. y: where the band runs, on the crown.
const HEAD_RIM = 0.11;
function hatParts(style, color, band) {
  // Brim and crown turned in one piece, then the band around it, just outside the crown wherever that is wide or narrow.
  const crown = (profile, y0, y1, { around = 20, sz = 1 } = {}) => {
    const at = y => { for (let i = profile.length - 1; i > 0; i--) { const [r0, h0] = profile[i - 1], [r1, h1] = profile[i]; if (y >= h0 && y <= h1) return r0 + (r1 - r0) * (y - h0) / (h1 - h0); } return profile[1][0]; };
    return [turned(profile, color, { around, sz }), turned([[at(y0) - 0.003, y0], [at(y0) + 0.005, y0], [at(y1) + 0.005, y1], [at(y1) - 0.003, y1]], band, { around, sz })];
  };
  if (style === 1) return crown([[HEAD_RIM, 1.7], [0.25, 1.71], [0.27, 1.74], [0.245, 1.74], [0.17, 1.725], [0.168, 1.81], [0.14, 1.88], [0.08, 1.915], [0.001, 1.925]], 1.73, 1.78);
  if (style === 2) return crown([[HEAD_RIM, 1.7], [0.45, 1.695], [0.55, 1.75], [0.52, 1.75], [0.4, 1.725], [0.17, 1.73], [0.11, 1.9], [0.075, 2], [0.001, 2.015]], 1.735, 1.785, { around: 24 });
  if (style === 3) return crown([[HEAD_RIM, 1.7], [0.25, 1.705], [0.275, 1.735], [0.25, 1.735], [0.165, 1.725], [0.158, 1.9], [0.172, 2.05], [0.16, 2.062], [0.001, 2.062]], 1.74, 1.79);
  if (style === 4) return crown([[HEAD_RIM, 1.7], [0.36, 1.702], [0.365, 1.716], [0.35, 1.722], [0.18, 1.725], [0.172, 1.85], [0.16, 1.865], [0.1, 1.85], [0.001, 1.85]], 1.735, 1.785);
  if (style === 5) {                                     // a fur cap with a ringed tail down the neck
    const fur = '#7d6247', dark = '#2f241a', tail = [0, 1, 2, 3, 4].map(i => ball(0.052 - i * 0.004, i % 2 ? dark : fur, 0, 1.72 - i * 0.062, 0.19 + i * 0.012, 1, 0.85, 1, 8, 6));
    color = fur; return [...crown([[HEAD_RIM, 1.695], [0.18, 1.705], [0.188, 1.775], [0.165, 1.855], [0.1, 1.905], [0.001, 1.92]], 1.735, 1.775), ...tail];
  }
  return crown([[HEAD_RIM, 1.7], [0.34, 1.71], [0.37, 1.76], [0.345, 1.765], [0.29, 1.735], [0.175, 1.73], [0.165, 1.86], [0.13, 1.905], [0.07, 1.885], [0.001, 1.88]], 1.735, 1.785, { sz: 1.06 });
}

// Both legs with boots, standing, in the figure's own coordinates.
function legParts(look) {
  return [-LEG_X, LEG_X].flatMap(x => [
    ...bone([x, HIP, 0], [x, KNEE, 0], 0.098, 0.076, look.legs),
    ...bone([x, KNEE, 0], [x, 0.14, 0], 0.076, 0.06, look.legs),
    turned([[0.066, 0.02], [0.072, 0.15], [0.084, 0.3], [0.07, 0.3]], LEATHER, { x, around: 10 }),       // boot shaft
    ...bone([x, 0.068, 0.02], [x, 0.058, -0.15], 0.066, 0.052, LEATHER, 8),                              // foot
    box(0.11, 0.035, 0.09, '#120b06', x, 0.018, 0.03),                                                    // heel
    box(0.026, 0.026, 0.06, BRASS, x, 0.085, 0.095), part(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 8).rotateZ(Math.PI / 2), BRASS, x, 0.085, 0.128),   // spur
  ]);
}
// The leg geometry with each point tied to a thigh, a shin or a foot (and to both around the knee and the ankle).
function skinned(look, pick = parts => parts) {
  const geo = bakeParts(pick(legParts(look))), pos = geo.attributes.position, index = [], weight = [];
  for (let i = 0; i < pos.count; i++) {
    const left = pos.getX(i) < 0, y = pos.getY(i), lower = THREE.MathUtils.clamp((KNEE + 0.06 - y) / 0.12, 0, 1), foot = THREE.MathUtils.clamp((ANKLE + 0.045 - y) / 0.05, 0, 1);
    index.push(left ? 1 : 3, left ? 2 : 4, left ? 5 : 6, 0); weight.push(1 - lower, lower - foot, foot, 0);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  return geo;
}

const cache = new Map();
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
// People have a faint rim in the colour of their side, which grows with the distance: up close the clothes say enough, at 40 m a
// cowboy is a dozen pixels. One material a side for the solid parts and one for the legs (sharing those would rebuild the shader all the time).
function withRim(shader) {
  shader.uniforms.rim = this.userData.rim;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rim;')
    .replace('#include <opaque_fragment>', `float rimEdge = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.5);
  outgoingLight += rim * rimEdge * mix(0.06, 0.55, smoothstep(10.0, 45.0, length(vViewPosition)));\n#include <opaque_fragment>`);
}
const rimMaterial = color => Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true, userData: { rim: { value: new THREE.Color(color) } } }), { onBeforeCompile: withRim });
const sides = Object.fromEntries(Object.entries(TEAM_LOOK).map(([team, look]) => [team, { solid: rimMaterial(look.band), legs: rimMaterial(look.band) }]));
const sideOf = team => sides[team] ?? sides.outlaws;
const cached = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
// The same shape for far away: fewer sides, and without what is too small to be seen there (a trigger, an eyebrow).
const TINY = 0.045;
const far = parts => parts.filter(m => { m.geometry.computeBoundingBox(); const s = m.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(m.scale).toArray().sort((a, b) => b - a); return s[0] > 0.2 || s[1] > TINY; });
function baked(key, build, look = material) {
  const mesh = new THREE.Mesh(cached(key, () => bakeParts(build())), look);
  mesh.userData.far = () => cached(`${key}-far`, () => bakeParts(far(coarsely(build))));
  mesh.userData.shared = true;                              // geometry and material are reused by everyone
  return mesh;
}
function makeLegs(team, look) {
  const mesh = new THREE.SkinnedMesh(cached(`legs-${palette}-${team}`, () => skinned(look)), sideOf(team).legs);
  mesh.name = 'legs'; mesh.userData.shared = true;
  mesh.userData.far = () => cached(`legs-${palette}-${team}-far`, () => coarsely(() => skinned(look, far)));
  const make = (name, x, y, parent) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, 0); parent?.add(b); return b; };
  const root = make('root', 0, 0), bones = [root];
  for (const [side, x] of [['left', -LEG_X], ['right', LEG_X]]) {
    const thigh = make(`thigh-${side}`, x, HIP, root), shin = make(`shin-${side}`, 0, KNEE - HIP, thigh);
    bones.push(thigh, shin);
  }
  for (const i of [2, 4]) bones.push(make(i === 2 ? 'foot-left' : 'foot-right', 0, ANKLE - KNEE, bones[i]));       // at the end: corpses.js counts on the first five
  mesh.add(root); root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 1);      // covers a full stride
  return mesh;
}

// Only the hat (it flies off a dead cowboy), without building a whole cowboy and its skeleton just to take it apart.
export function makeHat(team, hat = 0) {
  const look = TEAM_LOOK[team] ?? TEAM_LOOK.outlaws;
  return baked(`hat-${palette}-${team}-${hat}`, () => hatParts(hat, look.hat, look.band), sideOf(team).solid);
}

// The cigarette in the right corner of the mouth, under the moustache, a little down and outward. Made the first time he
// lights up (a cowboy who never smokes carries none), then shown only while he smokes.
export const CIGARETTE_MOUTH = [0.064, 1.527, -0.226];          // its glowing tip, in his own space: where the smoke rises from
const cigaretteParts = () => [
  ...bone([0.03, 1.538, -0.128], [0.036, 1.536, -0.148], 0.0085, 0.0085, '#c98a3c', 6),
  ...bone([0.036, 1.536, -0.148], [0.062, 1.528, -0.222], 0.008, 0.008, '#f2efe6', 6),
  ball(0.0095, '#ff5a1e', 0.063, 1.527, -0.224, 1, 1, 1, 6, 4),
];
export function mouthCigarette(model) {
  const d = model.userData;
  if (!d.cigarette) { d.cigarette = baked('cigarette', cigaretteParts); d.cigarette.name = 'cigarette'; d.upper.add(d.cigarette); }
  return d.cigarette;
}
export function makeCowboy(team, hat = 0, scarf = 0, weapon = 'revolver') {
  const look = TEAM_LOOK[team] ?? TEAM_LOOK.outlaws, group = new THREE.Group(), upper = new THREE.Group();
  const hatMesh = makeHat(team, hat);
  const legs = makeLegs(team, look);
  upper.add(hatMesh); group.add(upper, legs);
  group.userData = { team, hat, scarf, hatMesh, upper, bones: legs.skeleton.bones, gait: 0 };
  setHeld(group, weapon);
  return group;
}
// Each figure has its own skeleton, which has to be freed when he is taken out of the town.
export const freeCowboy = model => model.getObjectByName('legs')?.skeleton.dispose();

// Builds every look once while the page loads. In the middle of a fight that could cost a frame.
export function prepareCowboys() {
  const weapons = [...Object.keys(HELD), 'gatling'];
  for (const team of Object.keys(TEAM_LOOK)) {
    for (let i = 0; i < Math.max(HAT_NAMES.length, weapons.length); i++) setFar(makeCowboy(team, i % HAT_NAMES.length, 0, weapons[i % weapons.length]), true);
    for (let i = 0; i < SCARF_COLORS.length; i++) for (const weapon of ['revolver', 'rifle']) setFar(makeCowboy(team, 0, i, weapon), true);        // with the holster empty and full
  }
  droppedGun('bow');
}
export const builtShapes = () => cache.size;

// Crouched, the hips are LOW_DROP lower and the feet a little in front of them, flat on the ground: thigh and shin follow from where hip and ankle are.
const THIGH = HIP - KNEE, SHIN = KNEE - ANKLE, SQUAT_FEET = -0.16, SADDLE = { thigh: 0.95, out: 0.58, shin: -1.2 }, SHOULDERS = 1.37, DIP = 0.45;
// The angles of thigh and shin that bring the ankle to `z` in front of (-) or behind the hip and `down` below it.
function bend(z, down) {
  const far = Math.min(THIGH + SHIN - 1e-4, Math.hypot(z, down)), corner = (a, b, c) => Math.acos(THREE.MathUtils.clamp((a * a + b * b - c * c) / (2 * a * b), -1, 1));
  return [Math.atan2(-z, down) + corner(THIGH, far, SHIN), corner(THIGH, SHIN, far) - Math.PI];
}
const sole = new THREE.Quaternion(), AXIS_X = new THREE.Vector3(1, 0, 0);
const ease = (from, to, k) => from + (to - from) * Math.min(1, k);
// Call every frame: the stride fades in and out, and a standing man breathes.
// low: crouched, down on the haunches. riding: astride a horse. reloading: 0..1 through a reload, when the gun goes down to the belt and back.
export function walk(model, moving, time, { riding = false, low = false, reloading = 0, lean = null } = {}) {
  const d = model.userData, dt = Math.min(0.1, Math.max(0, time - (d.walkedAt ?? time - 0.016)));
  d.walkedAt = time;
  d.gait = ease(d.gait, moving ? 1 : 0, dt * 9);
  const seat = d.seat = ease(d.seat ?? 0, riding ? 1 : 0, dt * 9), down = d.down = ease(d.down ?? 0, low && !riding ? 1 : 0, dt * 12);
  const stride = d.gait * (1 - seat) * (1 - down * 0.6), gallop = d.gait * seat;
  const phase = time * 10 + (d.offset ??= (model.id % 7) * 0.9), [, thighL, shinL, thighR, shinR] = d.bones;      // not all in step
  const footL = d.bones[5], footR = d.bones[6], flat = Math.max(seat, down);
  for (const [thigh, shin, foot, p, side] of [[thighL, shinL, footL, phase, -1], [thighR, shinR, footR, phase + Math.PI, 1]]) {
    let up = Math.sin(p) * 0.6 * stride, knee = -Math.max(0, Math.cos(p)) * 0.95 * stride;    // lifts the foot while the leg swings forward
    const tread = up + knee;                                                  // how the foot is tilted while he walks upright
    if (down > 0) {
      const z = -THIGH * Math.sin(up) - SHIN * Math.sin(up + knee), y = HIP - THIGH * Math.cos(up) - SHIN * Math.cos(up + knee);                      // where the ankle is upright ...
      const step = SQUAT_FEET - Math.sin(p) * 0.14 * d.gait, lift = ANKLE + Math.max(0, Math.cos(p)) * 0.06 * d.gait;                                // ... and on the haunches
      [up, knee] = bend(z + (step - z) * down, HIP - LOW_DROP * down - (y + (lift - y) * down));
    }
    thigh.rotation.x = up + (SADDLE.thigh - up) * seat; thigh.position.y = HIP - LOW_DROP * down;
    thigh.rotation.z = side * SADDLE.out * seat;                                // knees out round the horse
    shin.rotation.x = knee + (SADDLE.shin - knee) * seat;
    if (flat > 0) foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(sole.setFromAxisAngle(AXIS_X, tread * (1 - flat))); else foot.quaternion.identity();        // the sole level: on the ground, in the stirrup
  }
  const bounce = Math.abs(Math.sin(phase)) * 0.035 * stride - 0.015 * stride + Math.abs(Math.sin(time * 8.5)) * 0.07 * gallop;
  d.upper.position.y = bounce - LOW_DROP * down + Math.sin(time * 2 + d.offset) * 0.004 * (1 - d.gait);
  d.upper.rotation.x = -0.06 * stride - 0.12 * gallop + (lean?.x ?? 0);                           // leans into the walk, or the gallop
  d.upper.rotation.z = Math.sin(phase) * 0.015 * stride + (lean?.z ?? 0);      // `lean`: thrown back by a hit
  const dip = reloading > 0 ? Math.sin(Math.min(1, reloading) * Math.PI) : 0;
  for (const name of ['arms', 'held']) {
    const o = model.getObjectByName(name);
    if (o) { const a = -DIP * dip; o.rotation.x = a; o.position.set(0, SHOULDERS * (1 - Math.cos(a)), -SHOULDERS * Math.sin(a)); }        // down to the belt, turning about the shoulders
  }
}
