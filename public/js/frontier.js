// The models of the train and the Gatling gun. Each is baked into as few meshes as possible.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';

const box = (w, h, d, color, x, y, z) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const along = (axis, r, length, color, x, y, z, sides = 10) => {
  const m = part(new THREE.CylinderGeometry(r, r, length, sides), color, x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
};
const baked = (parts, material) => new THREE.Mesh(bakeParts(parts), material);

// The lens of a signal lamp, on top of its housing (which is part of the baked town). The renderer changes its colour: red when a train is on its way.
export function buildLamp() {
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshBasicMaterial({ color: '#46e06a', fog: false }));
  lens.userData.lens = lens; return lens;
}

// The train, 16 m long around its middle, heading towards +x. `halfWidth` and `height` come from the map's rails.
export function buildTrain({ halfWidth, height }) {
  const w = halfWidth * 1.8, IRON = '#22252b', DARK = '#15171b', RED = '#8a2a1a', GOLD = '#c9a227', parts = [];
  const wheels = (xs, r) => { for (const x of xs) for (const side of [-1, 1]) parts.push(along('z', r, 0.14, DARK, x, r, side * (w / 2 - 0.12), 14), along('z', r * 0.3, 0.16, GOLD, x, r, side * (w / 2 - 0.1))); };
  // Locomotive
  parts.push(along('x', 0.75, 3.6, IRON, 5.2, 1.55, 0, 16), along('x', 0.8, 0.2, GOLD, 7, 1.55, 0, 16), along('x', 0.62, 0.12, DARK, 7.12, 1.55, 0, 16));
  for (const x of [4.2, 5.4]) parts.push(along('x', 0.78, 0.1, GOLD, x, 1.55, 0, 16));
  parts.push(along('y', 0.2, 0.7, DARK, 6.4, 2.55, 0), along('y', 0.34, 0.25, DARK, 6.4, 3.0, 0), along('y', 0.26, 0.35, GOLD, 5.1, 2.35, 0));
  parts.push(box(2.0, 1.6, w, RED, 2.5, 1.7, 0), box(2.3, 0.18, w + 0.2, DARK, 2.5, 2.6, 0), box(0.7, 0.6, w + 0.04, '#27333d', 2.6, 2.0, 0));
  parts.push(box(6.6, 0.3, w * 0.9, DARK, 4.6, 0.75, 0), box(0.3, 0.3, 0.3, '#ffd27a', 6.9, 2.4, 0));
  for (let i = 0; i < 4; i++) parts.push(box(0.18, 0.12, w * (1 - i * 0.2), GOLD, 7.6 + i * 0.16, 0.65 - i * 0.14, 0));     // cow catcher
  wheels([2.3, 3.7], 0.55); wheels([5.5, 6.6], 0.38);
  // Coal car and one wagon
  parts.push(box(2.8, 1.2, w, IRON, -0.4, 1.35, 0), box(2.4, 0.35, w - 0.4, '#0d0d0f', -0.4, 2.05, 0), box(3, 0.25, w * 0.9, DARK, -0.4, 0.65, 0));
  wheels([-1.3, 0.5], 0.36);
  parts.push(box(5.6, height - 1.2, w, '#7a4a25', -5.2, 0.9 + (height - 1.2) / 2, 0), box(5.9, 0.16, w + 0.2, '#3a2414', -5.2, height - 0.22, 0), box(6, 0.25, w * 0.9, DARK, -5.2, 0.7, 0));
  for (let x = -7.6; x <= -2.8; x += 0.8) parts.push(box(0.07, height - 1.2, w + 0.04, '#5a3418', x, 0.9 + (height - 1.2) / 2, 0));
  parts.push(box(1.3, 1.4, w + 0.08, '#3a2414', -5.2, 1.7, 0));
  wheels([-7.2, -6.2, -4.2, -3.2], 0.36);
  for (const x of [-2.1, 1.3]) parts.push(box(0.6, 0.12, 0.2, IRON, x, 0.85, 0));                 // couplers
  return baked(parts, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// A Gatling gun on a tripod. The origin is its pivot (0.95 m above the roof); it points towards -z at yaw 0.
export function buildGatling() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true }), BRASS = '#c9a227', IRON = '#3b3d42', WOOD = '#6e4a2a';
  const root = new THREE.Group(), tilt = new THREE.Group(), legs = [];
  for (const [x, z] of [[-0.45, 0.35], [0.45, 0.35], [0, -0.5]]) {
    const leg = part(new THREE.CylinderGeometry(0.035, 0.045, 1.06, 8), WOOD, x / 2, -0.5, z / 2);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-x, 0.9, -z).normalize());
    legs.push(leg);
  }
  legs.push(along('y', 0.09, 0.2, IRON, 0, -0.12, 0));
  const body = [box(0.2, 0.2, 0.34, BRASS, 0, 0, 0.06), along('z', 0.11, 0.08, BRASS, 0, 0, -0.14), box(0.08, 0.09, 0.2, IRON, 0, 0.16, 0.02),
    box(0.05, 0.22, 0.05, WOOD, 0, -0.04, 0.3), along('x', 0.02, 0.16, IRON, 0.18, 0, 0.12), box(0.03, 0.03, 0.1, WOOD, 0.26, 0, 0.16)];
  const tubes = [along('z', 0.035, 0.74, IRON, 0, 0, -0.5), along('z', 0.09, 0.05, BRASS, 0, 0, -0.84)];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; tubes.push(along('z', 0.022, 0.78, '#5a5e66', Math.cos(a) * 0.065, Math.sin(a) * 0.065, -0.55, 8)); }
  const barrels = baked(tubes, material);
  tilt.add(baked(body, material), barrels); root.add(baked(legs, material), tilt);
  tilt.scale.setScalar(0.85);
  root.userData = { tilt, barrels };
  return root;
}
