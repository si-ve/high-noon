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
const HELD = {
  revolver: () => [tubeZ(0.022, 0.24, '#5a5e66', 0.35, 1.22, -0.5), tubeZ(0.042, 0.09, '#3b3d42', 0.35, 1.2, -0.36), box(0.04, 0.13, 0.06, '#7a4a25', 0.35, 1.12, -0.31)],
  rifle: () => [tubeZ(0.022, 0.62, '#2b2e36', 0.1, 1.25, -0.63), tubeZ(0.018, 0.5, '#191a1e', 0.1, 1.2, -0.6), box(0.06, 0.07, 0.3, '#946033', 0.1, 1.2, -0.5),
    box(0.07, 0.11, 0.24, '#c9a227', 0.1, 1.21, -0.22), box(0.07, 0.14, 0.34, '#7a4a25', 0.14, 1.17, 0.04)],
  shotgun: () => [tubeZ(0.033, 0.6, '#2b2e36', 0.066, 1.25, -0.55), tubeZ(0.033, 0.6, '#2b2e36', 0.134, 1.25, -0.55), box(0.1, 0.06, 0.24, '#946033', 0.1, 1.2, -0.46),
    box(0.12, 0.11, 0.16, '#6a6e77', 0.1, 1.21, -0.2), box(0.08, 0.14, 0.34, '#7a4a25', 0.14, 1.16, 0.04)],
  knife: () => [box(0.015, 0.07, 0.3, '#d7dde2', 0.35, 1.16, -0.54), box(0.04, 0.11, 0.03, '#c9a227', 0.35, 1.15, -0.39), box(0.04, 0.05, 0.12, '#4a3320', 0.35, 1.14, -0.32)],
  dynamite: () => [...[[-0.035, 0], [0.035, 0], [0, -0.05]].map(([x, z]) => part(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 8), '#c0262a', 0.35 + x, 1.2, -0.37 + z)),
    box(0.14, 0.04, 0.12, '#2a1a0e', 0.35, 1.24, -0.39)],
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
  mesh.castShadow = true;
  return mesh;
}

export function makeCowboy(team, hat = 0, scarf = 0, weapon = 'revolver') {
  const look = TEAM_LOOK[team] ?? TEAM_LOOK.outlaws, group = new THREE.Group();
  group.add(baked(`body-${team}-${scarf}`, () => bodyParts(team, look, SCARF_COLORS[scarf])));
  const hatMesh = baked(`hat-${team}-${hat}`, () => hatParts(hat, look.hat));
  const legs = [-0.12, 0.12].map(x => { const leg = baked(`leg-${team}`, () => legParts(look)); leg.position.set(x, HIP, 0); return leg; });
  group.add(hatMesh, ...legs);
  group.userData = { team, hat, scarf, hatMesh, legs };
  setHeld(group, weapon);
  return group;
}
export function walk(model, moving, time) {
  const swing = moving ? Math.sin(time * 10) * 0.6 : 0;
  model.userData.legs[0].rotation.x = swing; model.userData.legs[1].rotation.x = -swing;
}
