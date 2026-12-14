// The player character: a low-poly cowboy made of baked meshes (body, arms, weapon, hat, two legs) so the arms can
// hold what he is using, legs can walk and hats can fly.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { SCARF_COLORS } from '../../shared/constants.js';

export const TEAM_LOOK = {
  outlaws: { body: '#c0392b', vest: '#3a2418', hat: '#1b1612', legs: '#2f241d', tag: '#ff9a8a' },
  lawmen: { body: '#3b7bd8', vest: '#6b4a2a', hat: '#e0bd7c', legs: '#2b3648', tag: '#9cc4ff' },
};
export const HAT_NAMES = ['Stetson', 'Bowler', 'Sombrero'];
const HIP = 0.8;

const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const tube = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 12), color, 0, y, 0);

function bodyParts(team, look, scarf) {
  const parts = [
    box(0.56, 0.68, 0.3, look.body, 0, 1.13, 0),
    box(0.19, 0.6, 0.34, look.vest, -0.19, 1.15, 0), box(0.19, 0.6, 0.34, look.vest, 0.19, 1.15, 0),   // open vest
    box(0.6, 0.09, 0.34, '#24160c', 0, 0.82, 0), box(0.1, 0.08, 0.04, '#d4af37', 0, 0.82, -0.18),       // belt and buckle
    box(0.17, 0.14, 0.2, look.body, -0.35, 1.4, 0), box(0.17, 0.14, 0.2, look.body, 0.35, 1.4, 0),            // shoulders
    box(0.3, 0.3, 0.3, '#e8b88c', 0, 1.62, 0),
    box(0.06, 0.04, 0.02, '#241610', -0.07, 1.67, -0.16), box(0.06, 0.04, 0.02, '#241610', 0.07, 1.67, -0.16),   // eyes
    box(0.32, 0.1, 0.33, scarf, 0, 1.49, 0), box(0.2, 0.16, 0.05, scarf, 0, 1.42, -0.17),              // bandana
    box(0.14, 0.26, 0.12, '#3a2212', 0.32, 0.7, -0.02), box(0.05, 0.1, 0.06, '#222222', 0.32, 0.86, -0.06),   // holster
  ];
  if (team === 'lawmen') parts.push(box(0.12, 0.12, 0.03, '#ffd21f', 0.14, 1.28, -0.18));                  // star
  return parts;
}
// A limb from one joint to the next.
const UP = new THREE.Vector3(0, 1, 0);
function bone(from, to, r0, r1, color) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const m = part(new THREE.CylinderGeometry(r1, r0, d.length() + 0.04, 7), color);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
// Shoulder, elbow, hand for each arm. 'two': both hands on a long gun; 'one': gun hand out, the other loose.
const POSES = {
  one: { right: [[0.37, 1.4, 0], [0.42, 1.14, -0.02], [0.35, 1.14, -0.34]], left: [[-0.37, 1.4, 0], [-0.43, 1.1, 0.02], [-0.43, 0.82, -0.04]] },
  two: { right: [[0.37, 1.4, 0], [0.45, 1.13, 0.08], [0.17, 1.16, -0.14]], left: [[-0.37, 1.4, 0], [-0.33, 1.13, -0.3], [0, 1.19, -0.5]] },
};
function armParts(look, pose) {
  return Object.values(POSES[pose]).flatMap(([s, e, h]) => [bone(s, e, 0.085, 0.07, look.body), bone(e, h, 0.07, 0.055, look.body),
    part(new THREE.BoxGeometry(0.1, 0.11, 0.12), '#e8b88c', ...h)]);
}
const tubeZ = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 8), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
const tubeX = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 8), color, x, y, z); m.rotation.z = Math.PI / 2; return m; };
const tilted = (m, rx) => { m.rotation.x = rx; return m; };
const STEEL = '#3b3d42', BLUED = '#2b2e36', WOOD = '#7a4a25', GRAIN = '#946033', BRASS = '#c9a227';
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
  const id = manning || HELD[weapon] ? weapon : 'revolver', d = group.userData, pose = manning || id === 'rifle' || id === 'shotgun' ? 'two' : 'one';
  if (d.weapon === id) return;
  for (const name of ['arms', 'held']) group.getObjectByName(name)?.removeFromParent();
  const arms = baked(`arms-${d.team}-${pose}`, () => armParts(TEAM_LOOK[d.team] ?? TEAM_LOOK.outlaws, pose)); arms.name = 'arms';
  group.add(arms); d.weapon = id;
  if (manning) return;
  const held = baked(`held-${id}`, HELD[id]); held.name = 'held';
  group.add(held);
}
function hatParts(style, color) {
  const band = '#5a1a12';
  if (style === 1) return [tube(0.27, 0.27, 0.04, color, 1.78), tube(0.13, 0.2, 0.2, color, 1.89), tube(0.205, 0.205, 0.05, band, 1.81)];
  if (style === 2) return [tube(0.55, 0.55, 0.04, color, 1.78), tube(0.08, 0.2, 0.3, color, 1.94), tube(0.19, 0.2, 0.06, band, 1.83)];
  return [box(0.66, 0.04, 0.66, color, 0, 1.78, 0), box(0.34, 0.2, 0.34, color, 0, 1.9, 0), box(0.35, 0.05, 0.35, band, 0, 1.83, 0)];
}
// Built around the hip so that rotating the mesh swings the leg.
function legParts(look) {
  return [box(0.19, 0.74, 0.24, look.legs, 0, -0.37, 0), box(0.21, 0.16, 0.34, '#24160c', 0, -0.72, -0.04),
    box(0.04, 0.04, 0.09, '#d4af37', 0, -0.72, 0.17), box(0.02, 0.09, 0.09, '#d4af37', 0, -0.72, 0.22)];   // boot with spur
}

const cache = new Map();
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
function baked(key, build) {
  if (!cache.has(key)) cache.set(key, bakeParts(build()));
  const mesh = new THREE.Mesh(cache.get(key), material);
  mesh.userData.shared = true;                              // geometry and material are reused by everyone
  return mesh;
}

export function makeCowboy(team, hat = 0, scarf = 0, weapon = 'revolver') {
  const look = TEAM_LOOK[team] ?? TEAM_LOOK.outlaws, group = new THREE.Group();
  const body = baked(`body-${team}-${scarf}`, () => bodyParts(team, look, SCARF_COLORS[scarf])); group.add(body);
  const hatMesh = baked(`hat-${team}-${hat}`, () => hatParts(hat, look.hat));
  const legs = [-0.12, 0.12].map(x => { const leg = baked(`leg-${team}`, () => legParts(look)); leg.position.set(x, HIP, 0); return leg; });
  group.add(hatMesh, ...legs);
  group.userData = { team, hat, scarf, hatMesh, legs, body };
  setHeld(group, weapon);
  return group;
}
// Everything above the hips, by name: it bobs, leans and sways while the legs do the walking.
const UPPER = ['body', 'hat', 'arms', 'held'];
const ease = (from, to, k) => from + (to - from) * Math.min(1, k);
// state: riding (in the saddle), reloading (0..1 through the reload), dt for smoothing.
export function walk(model, moving, time, { riding = false, reloading = 0, dt = 0.016 } = {}) {
  const d = model.userData, stride = time * 10 + (d.offset ??= (model.id % 7) * 0.9);
  const swing = moving && !riding ? Math.sin(stride) * 0.6 : 0;
  d.legs[0].rotation.x = swing; d.legs[1].rotation.x = -swing;
  d.pace = ease(d.pace ?? 0, moving ? 1 : 0, dt * 8);
  const pace = d.pace, gallop = riding ? pace : 0, run = riding ? 0 : pace;
  // Walking: a bounce on every step and a slight lean into it. Riding: up and down with the horse. Standing: breathing.
  const lift = Math.abs(Math.sin(stride)) * 0.035 * run + Math.abs(Math.sin(time * 8.5)) * 0.07 * gallop + Math.sin(time * 1.7 + d.offset) * 0.006 * (1 - pace);
  const lean = -0.05 * run - 0.12 * gallop, sway = Math.sin(stride) * 0.035 * run;
  const dip = reloading > 0 ? Math.sin(Math.min(1, reloading) * Math.PI) : 0;          // hands down to the belt and back
  for (const name of UPPER) {
    const o = name === 'body' ? d.body : name === 'hat' ? d.hatMesh : model.getObjectByName(name);
    if (!o || (name === 'hat' && o.parent !== model)) continue;                       // a hat shot off flies by itself
    const hands = name === 'arms' || name === 'held';
    o.position.y = lift - (hands ? dip * 0.16 : 0);
    o.position.z = lean * -1.2 + (hands ? dip * 0.05 : 0);                              // lean: shoulders ahead of the hips
    o.rotation.x = lean * 0.5 + (hands ? dip * 0.12 : 0);
    o.rotation.z = hands ? sway : sway * 0.4;
    o.position.x = hands ? Math.sin(stride) * 0.012 * run : 0;
  }
}
