// A saddled horse waiting behind a spawn: body, neck and tail are one mesh each, so the last two can move.
// It faces -z and stands on y = 0.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { ball, bone, turned } from './shapes.js';

const MANE = '#1c120a', HOOF = '#120c08', SADDLE = '#5a2a14', BLANKET = '#8a2a1a', BRASS = '#c9a227';
const NECK_AT = [0, 1.3, -0.6], TAIL_AT = [0, 1.35, 0.78];
const material = new THREE.MeshLambertMaterial({ vertexColors: true });

function bodyParts(coat) {
  const legs = [-1, 1].flatMap(s => [
    // Front legs are straight; hind legs have the bent hock.
    ...bone([s * 0.2, 1.05, -0.55], [s * 0.21, 0.55, -0.57], 0.13, 0.07, coat), ...bone([s * 0.21, 0.55, -0.57], [s * 0.21, 0.09, -0.55], 0.065, 0.05, coat),
    ...bone([s * 0.22, 1.1, 0.55], [s * 0.23, 0.62, 0.72], 0.17, 0.07, coat), ...bone([s * 0.23, 0.62, 0.72], [s * 0.23, 0.09, 0.6], 0.065, 0.05, coat),
    part(new THREE.CylinderGeometry(0.062, 0.082, 0.1, 10), HOOF, s * 0.21, 0.05, -0.56), part(new THREE.CylinderGeometry(0.062, 0.082, 0.1, 10), HOOF, s * 0.23, 0.05, 0.59),
    ...bone([s * 0.34, 1.45, -0.02], [s * 0.37, 1.0, -0.04], 0.018, 0.018, SADDLE, 6),                                    // stirrup strap
    (() => { const ring = part(new THREE.TorusGeometry(0.07, 0.014, 6, 12), BRASS, s * 0.37, 0.94, -0.04); ring.rotation.y = Math.PI / 2; return ring; })(),
  ]);
  return [
    ball(0.36, coat, 0, 1.2, -0.02, 0.92, 0.98, 1.95, 18, 12), ball(0.33, coat, 0, 1.22, -0.45, 0.98, 1.05, 1.1, 14, 10), ball(0.34, coat, 0, 1.24, 0.46, 1, 1.03, 1.15, 14, 10),
    turned([[0.33, -0.02], [0.36, 0.02]], BLANKET, { y: 1.5, z: 0.02, sx: 0.95, sz: 0.9 }),
    ball(0.25, SADDLE, 0, 1.52, 0.02, 1.15, 0.45, 1.25), ...bone([0, 1.58, -0.24], [0, 1.68, -0.27], 0.05, 0.035, SADDLE, 8), ball(0.11, SADDLE, 0, 1.6, 0.26, 1.7, 0.75, 0.6),
    ...legs,
  ];
}
// Drawn around the shoulder, so that turning the mesh nods the head.
function neckParts(coat) {
  const parts = [
    ...bone([0, 0, 0], [0, 0.55, -0.34], 0.22, 0.12, coat),
    ...bone([0, 0.62, -0.34], [0, 0.42, -0.74], 0.14, 0.085, coat),                                     // head
    ball(0.092, '#2a1a10', 0, 0.4, -0.76, 1, 0.9, 1),                                                    // muzzle
    ...[-1, 1].flatMap(s => [
      part(new THREE.ConeGeometry(0.045, 0.16, 8), coat, s * 0.075, 0.79, -0.3),                          // ear
      ball(0.028, '#0c0806', s * 0.115, 0.62, -0.46),                                                    // eye
      ...bone([s * 0.1, 0.56, -0.5], [s * 0.095, 0.4, -0.72], 0.012, 0.012, SADDLE, 5),                   // bridle
    ]),
  ];
  for (let i = 0; i < 7; i++) parts.push(ball(0.075, MANE, 0, 0.14 + i * 0.09, 0.09 - i * 0.062, 0.6, 1.1, 1, 8, 6));
  parts.push(ball(0.06, MANE, 0, 0.74, -0.38, 0.8, 0.9, 1.1, 8, 6));                                      // forelock
  return parts;
}
const tailParts = () => [...bone([0, 0, 0], [0, -0.22, 0.2], 0.055, 0.085, MANE, 8), ...bone([0, -0.22, 0.2], [0, -0.78, 0.24], 0.085, 0.03, MANE, 8)];

const cache = new Map();
function baked(name, key, build) {
  if (!cache.has(key)) cache.set(key, bakeParts(build()));
  const mesh = new THREE.Mesh(cache.get(key), material);
  mesh.name = name; mesh.userData.shared = true;
  return mesh;
}
export function makeHorse(coat) {
  const horse = new THREE.Group(), neck = baked('neck', `neck-${coat}`, () => neckParts(coat)), tail = baked('tail', 'tail', tailParts);
  neck.position.set(...NECK_AT); tail.position.set(...TAIL_AT);
  horse.add(baked('body', `body-${coat}`, () => bodyParts(coat)), neck, tail);
  return horse;
}
// Now and then the head dips to the ground; the tail swishes all the time.
export function animateHorse(horse, time) {
  const t = time + horse.position.z * 0.37 + horse.position.x * 0.11, graze = Math.max(0, Math.sin(t * 0.35)) ** 4;
  horse.getObjectByName('neck').rotation.x = -graze * 1.05 + Math.sin(t * 1.3) * 0.04;
  const tail = horse.getObjectByName('tail');
  tail.rotation.z = Math.sin(t * 2.2) * 0.22 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.8)));
  tail.rotation.x = Math.sin(t * 1.1) * 0.08;
}
