// Rounded building blocks for figures, hands and animals. Each returns coloured parts for bakeParts().
import * as THREE from 'three';
import { part } from './merge.js';

const UP = new THREE.Vector3(0, 1, 0);

// A ball, or an egg when stretched.
export function ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, around = 10, down = 7) {
  const m = part(new THREE.SphereGeometry(r, around, down), color, x, y, z); m.scale.set(sx, sy, sz); return m;
}
// A tapered limb from one joint to the next with rounded ends, so two of them meet without a notch.
export function bone(from, to, r0, r1, color, sides = 9) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const tube = part(new THREE.CylinderGeometry(r1, r0, d.length(), sides, 1, true), color);
  tube.position.copy(a).add(b).multiplyScalar(0.5); tube.quaternion.setFromUnitVectors(UP, d.normalize());
  return [tube, ball(r0, color, ...from, 1, 1, 1, sides, 5), ball(r1, color, ...to, 1, 1, 1, sides, 5)];
}
// A turned shape: `profile` lists [radius, height] from bottom to top. `from`/`length` leave a gap (radians, 0 faces +z).
export function turned(profile, color, { x = 0, y = 0, z = 0, sx = 1, sz = 1, around = 16, from = 0, length = Math.PI * 2 } = {}) {
  const m = part(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), around, from, length), color, x, y, z);
  m.scale.set(sx, 1, sz); return m;
}
