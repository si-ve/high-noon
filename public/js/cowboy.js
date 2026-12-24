// The player character: a rounded cowboy. Body, arms, weapon and hat are one baked mesh each, so the arms can hold
// what he is using and hats can fly. Both legs are one mesh on a small skeleton, so the knees bend when he walks.
// He fits the hit boxes: nothing of the head above HEAD_BOTTOM is wider than HEAD_HALF_WIDTH.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { ball, bone, coarsely, sidesOf, turned } from './shapes.js';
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
const HIP = 0.8, KNEE = 0.43, LEG_X = 0.11, SKIN = '#e8b88c', HAIR = '#4a2c16', LEATHER = '#24160c', BRASS = '#d4af37';

const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);

function bodyParts(team, look, scarf) {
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
  const drape = part(new THREE.ConeGeometry(0.11, 0.17, 8), scarf, 0, 1.39, -0.135); drape.rotation.x = Math.PI; drape.scale.set(1, 1, 0.3);
  parts.push(band, drape,
    ...bone([0.25, 0.8, -0.02], [0.275, 0.62, -0.02], 0.055, 0.035, '#3a2212', 8), ...bone([0.245, 0.83, -0.04], [0.24, 0.88, -0.085], 0.022, 0.018, '#222222', 6));
  if (team === 'lawmen') {                                                        // star
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, d = i % 2 ? 0.026 : 0.062; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * d, Math.sin(a) * d); }
    parts.push(part(new THREE.ExtrudeGeometry(star, { depth: 0.014, bevelEnabled: false }), '#ffd21f', 0.11, 1.28, -0.196));
  }
  return parts;
}
// Shoulder, elbow, hand for each arm. 'two': both hands on a long gun; 'one': gun hand out, the other loose.
export const POSES = {
  one: { right: [[0.27, 1.37, 0], [0.37, 1.14, -0.02], [0.35, 1.14, -0.34]], left: [[-0.27, 1.37, 0], [-0.37, 1.1, 0.02], [-0.36, 0.82, -0.04]] },
  two: { right: [[0.27, 1.37, 0], [0.4, 1.13, 0.08], [0.17, 1.16, -0.14]], left: [[-0.27, 1.37, 0], [-0.3, 1.13, -0.3], [0, 1.19, -0.5]] },
  twin: { right: [[0.27, 1.37, 0], [0.37, 1.14, -0.02], [0.35, 1.14, -0.34]], left: [[-0.27, 1.37, 0], [-0.37, 1.14, -0.02], [-0.35, 1.14, -0.34]] },
};
function armParts(look, pose) {
  return Object.values(POSES[pose]).flatMap(([s, e, h]) => {
    const towards = (f, v) => e.map((c, i) => c + (v[i] - c) * f), wrist = towards(0.82, h);
    return [...bone(s, e, 0.078, 0.062, look.body), ...bone(e, wrist, 0.06, 0.047, look.body),
      ...bone(towards(0.78, h), wrist, 0.054, 0.054, look.body, 9),                                  // cuff
      ...bone(wrist, h, 0.038, 0.048, SKIN, 8), ball(0.052, SKIN, ...h, 0.95, 0.9, 1.1),
      ...bone(h, [h[0] - Math.sign(h[0] || 1) * 0.02, h[1] + 0.05, h[2] - 0.03], 0.022, 0.015, SKIN, 6)];  // thumb
  });
}
const tubeZ = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, sidesOf(8)), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
const tubeX = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 8), color, x, y, z); m.rotation.z = Math.PI / 2; return m; };
const tilted = (m, rx) => { m.rotation.x = rx; return m; };
const STEEL = '#3b3d42', BLUED = '#2b2e36', WOOD = '#7a4a25', GRAIN = '#946033';
// What the others see in a cowboy's hands: the same guns as in first person, with fewer parts.
const HELD = {
  revolver: () => { const x = 0.35; return [
    tubeZ(0.02, 0.25, '#5a5e66', x, 1.225, -0.5), tubeZ(0.012, 0.2, STEEL, x, 1.195, -0.47), box(0.012, 0.03, 0.02, STEEL, x, 1.252, -0.61),       // barrel, ejector rod, front sight
    box(0.05, 0.085, 0.13, '#474b54', x, 1.2, -0.36), tubeZ(0.044, 0.09, STEEL, x, 1.2, -0.36),                                                // frame, cylinder
    ...[0, 1, 2, 3, 4, 5].map(i => tubeZ(0.012, 0.094, '#202226', x + Math.cos(i * Math.PI / 3) * 0.028, 1.2 + Math.sin(i * Math.PI / 3) * 0.028, -0.36)),   // chambers
    tilted(box(0.018, 0.05, 0.03, STEEL, x, 1.262, -0.285), -0.5), box(0.01, 0.012, 0.03, STEEL, x, 1.246, -0.3),                              // hammer, rear notch
    tilted(box(0.042, 0.15, 0.065, WOOD, x, 1.115, -0.292), 0.35), box(0.046, 0.02, 0.07, BRASS, x, 1.05, -0.268),                             // grip, butt plate
    tilted(box(0.008, 0.04, 0.012, STEEL, x, 1.14, -0.345), 0.3), box(0.012, 0.008, 0.07, BRASS, x, 1.118, -0.35), box(0.012, 0.035, 0.008, BRASS, x, 1.134, -0.385),   // trigger and guard
  ]; },
  rifle: () => { const x = 0.1; return [
    tubeZ(0.02, 0.66, BLUED, x, 1.25, -0.66), tubeZ(0.017, 0.5, '#191a1e', x, 1.207, -0.6), box(0.01, 0.028, 0.016, STEEL, x, 1.278, -0.97), box(0.05, 0.05, 0.03, BLUED, x, 1.225, -0.83),   // barrel, magazine, sight, band
    box(0.055, 0.06, 0.3, GRAIN, x, 1.19, -0.5), box(0.062, 0.105, 0.24, BRASS, x, 1.215, -0.22), box(0.064, 0.05, 0.1, STEEL, x, 1.235, -0.14),   // fore-end, receiver, bolt
    tilted(box(0.016, 0.045, 0.026, STEEL, x, 1.285, -0.115), -0.5), box(0.03, 0.02, 0.04, STEEL, x, 1.275, -0.27),                               // hammer, rear sight
    box(0.014, 0.012, 0.16, BRASS, x, 1.14, -0.17), box(0.014, 0.045, 0.012, BRASS, x, 1.16, -0.25), box(0.014, 0.05, 0.012, BRASS, x, 1.16, -0.09), tilted(box(0.008, 0.035, 0.01, STEEL, x, 1.16, -0.2), 0.3),   // lever loop, trigger
    tilted(box(0.058, 0.09, 0.16, WOOD, x + 0.02, 1.185, -0.03), -0.22), tilted(box(0.06, 0.12, 0.26, WOOD, x + 0.04, 1.15, 0.14), -0.12), box(0.064, 0.13, 0.02, BRASS, x + 0.05, 1.135, 0.275),   // wrist, stock, butt plate
  ]; },
  shotgun: () => { const x = 0.1; return [
    tubeZ(0.031, 0.62, BLUED, x - 0.033, 1.25, -0.56), tubeZ(0.031, 0.62, BLUED, x + 0.033, 1.25, -0.56), box(0.014, 0.014, 0.6, BLUED, x, 1.275, -0.56), box(0.012, 0.016, 0.012, BRASS, x, 1.29, -0.85),   // barrels, rib, bead
    box(0.1, 0.055, 0.26, GRAIN, x, 1.2, -0.47), box(0.115, 0.1, 0.15, '#6a6e77', x, 1.225, -0.2), tubeX(0.012, 0.13, STEEL, x, 1.2, -0.27),       // fore-end, action, hinge pin
    ...[-1, 1].map(k => tilted(box(0.016, 0.045, 0.024, STEEL, x + k * 0.033, 1.29, -0.135), -0.5)), box(0.02, 0.012, 0.05, STEEL, x, 1.282, -0.2),   // two hammers, top lever
    box(0.014, 0.01, 0.1, STEEL, x, 1.15, -0.17), box(0.014, 0.035, 0.01, STEEL, x, 1.165, -0.22), ...[-0.012, 0.014].map(k => tilted(box(0.008, 0.032, 0.01, STEEL, x, 1.167, -0.17 + k), 0.3)),   // guard, two triggers
    tilted(box(0.07, 0.09, 0.16, WOOD, x + 0.02, 1.18, -0.04), -0.22), tilted(box(0.072, 0.125, 0.27, WOOD, x + 0.04, 1.145, 0.14), -0.12), box(0.076, 0.135, 0.02, '#2a1a0e', x + 0.05, 1.13, 0.28),   // wrist, stock, pad
  ]; },
  knife: () => [box(0.012, 0.06, 0.26, '#d7dde2', 0.35, 1.16, -0.55), tilted(box(0.012, 0.045, 0.09, '#d7dde2', 0.35, 1.172, -0.7), 0.35), box(0.004, 0.01, 0.2, '#8a9299', 0.35, 1.18, -0.54),   // blade, clip point, fuller
    box(0.05, 0.12, 0.025, BRASS, 0.35, 1.155, -0.405), box(0.036, 0.048, 0.12, '#4a3320', 0.35, 1.15, -0.335), box(0.04, 0.054, 0.02, BRASS, 0.35, 1.15, -0.27)],
  dynamite: () => [...[[-0.035, 0], [0.035, 0], [0, -0.05]].flatMap(([x, z]) => [part(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 8), '#c0262a', 0.35 + x, 1.2, -0.37 + z),
    part(new THREE.CylinderGeometry(0.037, 0.037, 0.03, 8), '#e9dcc0', 0.35 + x, 1.33, -0.37 + z), part(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 4), '#3a3a3a', 0.35 + x, 1.38, -0.37 + z)]),
    box(0.15, 0.03, 0.13, '#2a1a0e', 0.35, 1.25, -0.39), box(0.15, 0.03, 0.13, '#2a1a0e', 0.35, 1.14, -0.39)],
};
// The newer ones, mostly the same shapes moved about. `x` is where the gun hand holds.
const sixgun = x => [tubeZ(0.02, 0.25, '#5a5e66', x, 1.225, -0.5), box(0.05, 0.085, 0.13, '#474b54', x, 1.2, -0.36), tubeZ(0.044, 0.09, STEEL, x, 1.2, -0.36),
  tilted(box(0.042, 0.15, 0.065, WOOD, x, 1.115, -0.292), 0.35), tilted(box(0.018, 0.05, 0.03, STEEL, x, 1.262, -0.285), -0.5)];
const stock = (x, color = WOOD) => [tilted(box(0.058, 0.09, 0.16, color, x + 0.02, 1.185, -0.03), -0.22), tilted(box(0.06, 0.12, 0.26, color, x + 0.04, 1.15, 0.14), -0.12)];
const receiver = (x, color) => [box(0.062, 0.105, 0.24, color, x, 1.215, -0.22), box(0.055, 0.06, 0.24, GRAIN, x, 1.19, -0.46), box(0.014, 0.012, 0.16, color, x, 1.14, -0.17)];
Object.assign(HELD, {
  walker: () => [...sixgun(0.35), tubeZ(0.028, 0.34, '#3a3d44', 0.35, 1.225, -0.55), box(0.012, 0.034, 0.02, BRASS, 0.35, 1.265, -0.7), tubeZ(0.055, 0.1, '#3a3d44', 0.35, 1.2, -0.36)],
  colts: () => [...sixgun(0.35), ...sixgun(-0.35)],
  sawedoff: () => [tubeZ(0.033, 0.3, BLUED, 0.317, 1.22, -0.5), tubeZ(0.033, 0.3, BLUED, 0.383, 1.22, -0.5), box(0.11, 0.09, 0.14, '#6a6e77', 0.35, 1.2, -0.32), tilted(box(0.06, 0.15, 0.075, WOOD, 0.35, 1.11, -0.27), 0.4)],
  carbine: () => [tubeZ(0.02, 0.46, BLUED, 0.1, 1.25, -0.57), tubeZ(0.017, 0.34, '#191a1e', 0.1, 1.207, -0.52), ...receiver(0.1, '#8a6a2a'), ...stock(0.1)],
  evans: () => [tubeZ(0.02, 0.66, BLUED, 0.1, 1.25, -0.66), tubeZ(0.034, 0.44, BRASS, 0.1, 1.2, -0.55), ...receiver(0.1, BRASS), ...stock(0.1), tilted(box(0.075, 0.08, 0.24, '#5a3418', 0.14, 1.11, 0.13), -0.12)],
  buffalo: () => [tubeZ(0.028, 0.92, '#3a3d44', 0.1, 1.25, -0.78), tubeZ(0.022, 0.42, BRASS, 0.1, 1.33, -0.27), box(0.02, 0.05, 0.03, STEEL, 0.1, 1.29, -0.42), box(0.02, 0.05, 0.03, STEEL, 0.1, 1.29, -0.12), ...receiver(0.1, '#474b54'), ...stock(0.1)],
  bow: () => { const limb = (y, rx) => tilted(box(0.022, 0.36, 0.028, WOOD, 0, y, -0.46), rx); return [limb(1.36, 0.32), limb(1.02, -0.32), box(0.04, 0.09, 0.035, '#2a1a0e', 0, 1.19, -0.515),
    box(0.004, 0.66, 0.004, '#e8d9b5', 0, 1.19, -0.4), tubeZ(0.007, 0.56, GRAIN, 0.02, 1.2, -0.42), box(0.004, 0.045, 0.07, '#b3262a', 0.02, 1.2, -0.17)]; },
  smokepot: () => [ball(0.09, '#8a5030', 0.35, 1.19, -0.37, 1, 0.95, 1), part(new THREE.CylinderGeometry(0.04, 0.048, 0.06, 10), '#6b3a22', 0.35, 1.29, -0.37)],
  firebottle: () => [part(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10), '#3f6b3a', 0.35, 1.18, -0.37), part(new THREE.CylinderGeometry(0.018, 0.046, 0.09, 10), '#3f6b3a', 0.35, 1.32, -0.37), box(0.035, 0.07, 0.025, '#c9a06a', 0.36, 1.4, -0.37)],
  beartrap: () => { const ring = part(new THREE.TorusGeometry(0.14, 0.016, 6, 18), '#3a3d44', 0.35, 1.02, -0.36); return [ring, box(0.29, 0.02, 0.04, STEEL, 0.35, 1.02, -0.36)]; },
});
// A weapon by itself, lying flat: what is left behind for somebody to pick up.
export function droppedGun(weapon) {
  const id = HELD[weapon] ? weapon : 'revolver', gun = baked(`held-${id}`, HELD[id]), flat = new THREE.Group();
  gun.geometry.computeBoundingBox();
  const centre = gun.geometry.boundingBox.getCenter(new THREE.Vector3());
  gun.position.copy(centre).negate(); flat.add(gun); flat.rotation.z = Math.PI / 2;
  return flat;
}
// Puts a weapon into the cowboy's hands (arms posed to match). Anything unknown is shown as the revolver.
export function setHeld(group, weapon) {
  const manning = weapon === 'gatling';                      // both hands on the gun on the roof, which is drawn by itself
  const id = manning || HELD[weapon] ? weapon : 'revolver', d = group.userData, pose = manning || WEAPONS[id]?.slot === 1 || id === 'bow' ? 'two' : id === 'colts' ? 'twin' : 'one';
  if (d.weapon === id) return;
  for (const name of ['arms', 'held']) group.getObjectByName(name)?.removeFromParent();
  const arms = baked(`arms-${palette}-${d.team}-${pose}`, () => armParts(TEAM_LOOK[d.team] ?? TEAM_LOOK.outlaws, pose), sideOf(d.team).solid); arms.name = 'arms';
  d.upper.add(arms); d.weapon = id; d.casts = false;             // the new arms throw no shadow yet (renderer.js)
  if (!manning) { const held = baked(`held-${id}`, HELD[id]); held.name = 'held'; d.upper.add(held); }
  if (d.far) { d.far = false; setFar(group, true); }
}
// From some way off a cowboy is drawn with a fraction of the triangles; nobody can tell at that size.
export function setFar(group, on) {
  const d = group.userData; if (!!d.far === on) return;
  d.far = on;
  group.traverse(o => { if (!o.userData.far || o === group) return; o.userData.near ??= o.geometry; o.geometry = on ? o.userData.far() : o.userData.near; });
}
function hatParts(style, color, band) {
  // Brim and crown turned in one piece, then the band around it.
  const crown = (profile, r, y, around = 20) => [turned(profile, color, { around }), turned([[r, y], [r * 0.98, y + 0.05]], band, { around })];
  if (style === 1) return crown([[0.14, 1.75], [0.25, 1.76], [0.27, 1.79], [0.245, 1.79], [0.17, 1.775], [0.168, 1.86], [0.14, 1.93], [0.08, 1.965], [0.001, 1.975]], 0.175, 1.78);
  if (style === 2) return crown([[0.14, 1.75], [0.45, 1.745], [0.55, 1.8], [0.52, 1.8], [0.4, 1.775], [0.17, 1.78], [0.11, 1.95], [0.075, 2.05], [0.001, 2.065]], 0.175, 1.79, 24);
  if (style === 3) return crown([[0.14, 1.75], [0.25, 1.755], [0.275, 1.785], [0.25, 1.785], [0.165, 1.775], [0.158, 1.95], [0.172, 2.1], [0.16, 2.112], [0.001, 2.112]], 0.169, 1.79);
  if (style === 4) return crown([[0.14, 1.75], [0.36, 1.752], [0.365, 1.766], [0.35, 1.772], [0.18, 1.775], [0.172, 1.9], [0.16, 1.915], [0.1, 1.9], [0.001, 1.9]], 0.18, 1.79);
  if (style === 5) {                                     // a fur cap with a ringed tail down the neck
    const fur = '#7d6247', dark = '#2f241a', tail = [0, 1, 2, 3, 4].map(i => ball(0.052 - i * 0.004, i % 2 ? dark : fur, 0.03, 1.74 - i * 0.062, 0.19 + i * 0.012, 1, 0.85, 1, 8, 6));
    return [...crown([[0.14, 1.72], [0.18, 1.73], [0.188, 1.8], [0.165, 1.88], [0.1, 1.93], [0.001, 1.945]], 0.19, 1.765).map((p, i) => (i ? p : turned([[0.14, 1.72], [0.18, 1.73], [0.188, 1.8], [0.165, 1.88], [0.1, 1.93], [0.001, 1.945]], fur, { around: 20 }))), ...tail];
  }
  const parts = crown([[0.14, 1.75], [0.34, 1.76], [0.37, 1.81], [0.345, 1.815], [0.29, 1.785], [0.175, 1.78], [0.165, 1.91], [0.13, 1.955], [0.07, 1.935], [0.001, 1.93]], 0.178, 1.79);
  parts[0].scale.set(1, 1, 1.06);
  return parts;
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
// The leg geometry with each point tied to a thigh or a shin (and both around the knee).
function skinned(look, pick = parts => parts) {
  const geo = bakeParts(pick(legParts(look))), pos = geo.attributes.position, index = [], weight = [];
  for (let i = 0; i < pos.count; i++) {
    const left = pos.getX(i) < 0, lower = THREE.MathUtils.clamp((KNEE + 0.06 - pos.getY(i)) / 0.12, 0, 1);
    index.push(left ? 1 : 3, left ? 2 : 4, 0, 0); weight.push(1 - lower, lower, 0, 0);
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
  const body = baked(`body-${palette}-${team}-${scarf}`, () => bodyParts(team, look, SCARF_COLORS[scarf]), sideOf(team).solid); body.name = 'body';
  const hatMesh = makeHat(team, hat);
  const legs = makeLegs(team, look);
  upper.add(body, hatMesh); group.add(upper, legs);
  group.userData = { team, hat, scarf, hatMesh, upper, bones: legs.skeleton.bones, gait: 0 };
  setHeld(group, weapon);
  return group;
}
// Each figure has its own skeleton, which has to be freed when he is taken out of the town.
export const freeCowboy = model => model.getObjectByName('legs')?.skeleton.dispose();

// Builds every look once while the page loads. In the middle of a fight that could cost a frame.
export function prepareCowboys() {
  for (const team of Object.keys(TEAM_LOOK)) for (let i = 0; i < Math.max(SCARF_COLORS.length, HAT_NAMES.length, Object.keys(HELD).length); i++)
    setFar(makeCowboy(team, i % HAT_NAMES.length, i % SCARF_COLORS.length, Object.keys(HELD)[i % Object.keys(HELD).length]), true);
}
export const builtShapes = () => cache.size;

const SQUAT = [1.9, -2.44];                         // thigh and shin of somebody who crouches: the boots stay on the ground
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
  for (const [thigh, shin, p, side] of [[thighL, shinL, phase, -1], [thighR, shinR, phase + Math.PI, 1]]) {
    thigh.rotation.x = Math.sin(p) * 0.6 * stride + 1.15 * seat + SQUAT[0] * down; thigh.position.y = HIP - LOW_DROP * down;
    thigh.rotation.z = side * 0.5 * seat;                                       // knees out round the horse
    shin.rotation.x = -Math.max(0, Math.cos(p)) * 0.95 * stride - 1.0 * seat + SQUAT[1] * down;    // lifts the foot while the leg swings forward
  }
  const bounce = Math.abs(Math.sin(phase)) * 0.035 * stride - 0.015 * stride + Math.abs(Math.sin(time * 8.5)) * 0.07 * gallop;
  d.upper.position.y = bounce - LOW_DROP * down + Math.sin(time * 2 + d.offset) * 0.004 * (1 - d.gait);
  d.upper.rotation.x = -0.06 * stride - 0.12 * gallop + (lean?.x ?? 0);                           // leans into the walk, or the gallop
  d.upper.rotation.z = Math.sin(phase) * 0.015 * stride + (lean?.z ?? 0);      // `lean`: thrown back by a hit
  const dip = reloading > 0 ? Math.sin(Math.min(1, reloading) * Math.PI) : 0;
  for (const name of ['arms', 'held']) {
    const o = model.getObjectByName(name);
    if (o) { o.position.set(0, -dip * 0.16, dip * 0.05); o.rotation.x = dip * 0.12; }
  }
}
