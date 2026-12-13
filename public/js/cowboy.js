// The player character: a low-poly cowboy made of four baked meshes (body, hat, two legs) so legs can walk and hats can fly.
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
    box(0.14, 0.66, 0.18, look.body, -0.37, 1.12, 0), box(0.14, 0.66, 0.18, look.body, 0.37, 1.12, 0),
    box(0.12, 0.13, 0.14, '#e8b88c', -0.37, 0.74, 0), box(0.12, 0.13, 0.14, '#e8b88c', 0.37, 0.8, -0.02),
    box(0.3, 0.3, 0.3, '#e8b88c', 0, 1.62, 0),
    box(0.06, 0.04, 0.02, '#241610', -0.07, 1.67, -0.16), box(0.06, 0.04, 0.02, '#241610', 0.07, 1.67, -0.16),   // eyes
    box(0.32, 0.1, 0.33, scarf, 0, 1.49, 0), box(0.2, 0.16, 0.05, scarf, 0, 1.42, -0.17),              // bandana
    box(0.14, 0.26, 0.12, '#3a2212', 0.32, 0.7, -0.02), box(0.05, 0.1, 0.06, '#222222', 0.32, 0.86, -0.06),   // holster
    box(0.07, 0.1, 0.55, '#2b2b2b', 0.37, 0.98, -0.3),                                                   // gun in hand
  ];
  if (team === 'lawmen') parts.push(box(0.12, 0.12, 0.03, '#ffd21f', 0.14, 1.28, -0.18));                  // star
  return parts;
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

export function makeCowboy(team, hat = 0, scarf = 0) {
  const look = TEAM_LOOK[team] ?? TEAM_LOOK.outlaws, group = new THREE.Group();
  group.add(baked(`body-${team}-${scarf}`, () => bodyParts(team, look, SCARF_COLORS[scarf])));
  const hatMesh = baked(`hat-${team}-${hat}`, () => hatParts(hat, look.hat));
  const legs = [-0.12, 0.12].map(x => { const leg = baked(`leg-${team}`, () => legParts(look)); leg.position.set(x, HIP, 0); return leg; });
  group.add(hatMesh, ...legs);
  group.userData = { team, hat, scarf, hatMesh, legs };
  return group;
}
export function walk(model, moving, time) {
  const swing = moving ? Math.sin(time * 10) * 0.6 : 0;
  model.userData.legs[0].rotation.x = swing; model.userData.legs[1].rotation.x = -swing;
}
