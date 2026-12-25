// The Almighty Piñata as it looks: a donkey of striped paper on a string, which swings when it is hit, and a small one on the hat of
// whoever broke it. All made of boxes, one mesh each.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { rayWorld } from '../../shared/raycast.js';
import { PINATA_HANG } from '../../shared/pinata.js';

export const PAPER = ['#ff4fa3', '#ffd23a', '#35c9e0', '#63c44a', '#ff8a2a', '#9a5bdc'];
const STRING = 14, PULL = 0.5, SWING = 2.6, CALM = 1.1;           // metres of string at most; metres a stroke moves it; radians a second; how fast it comes to rest
const strip = (w, h, d, i, x, y, z) => part(new THREE.BoxGeometry(w, h, d), PAPER[i % PAPER.length], x, y, z);

// Its nose looks to -z, as the cowboys do; the middle of the belly is at 0.
function donkeyParts() {
  const out = [];
  for (let i = 0; i < 9; i++) { const f = 0.012 * (i % 2); out.push(strip(0.4 + f, 0.38 + f, 0.1, i, 0, 0, -0.4 + i * 0.1)); }        // the belly, in rings; every other one stands out a little
  for (let i = 0; i < 4; i++) out.push(strip(0.22, 0.12, 0.24, i + 2, 0, 0.2 + i * 0.11, -0.4 - i * 0.05));                       // the neck
  for (let i = 0; i < 4; i++) out.push(strip(0.24 - i * 0.012, 0.23 - i * 0.02, 0.1, i, 0, 0.62 - i * 0.02, -0.52 - i * 0.1));      // the head
  for (const side of [-1, 1]) {
    out.push(strip(0.06, 0.26, 0.07, 0, side * 0.08, 0.84, -0.5), part(new THREE.BoxGeometry(0.02, 0.05, 0.05), '#1c1410', side * 0.122, 0.67, -0.62));       // ears and eyes
    for (const z of [-0.32, 0.32]) for (let i = 0; i < 4; i++) out.push(strip(0.12, 0.11, 0.12, i + (z > 0 ? 3 : 0), side * 0.13, -0.24 - i * 0.11, z));
  }
  for (let i = 0; i < 3; i++) out.push(strip(0.05, 0.13, 0.05, i + 1, 0, 0.06 - i * 0.12, 0.48));                                 // the tail
  return out;
}
let shape = null;
const look = new THREE.MeshLambertMaterial({ vertexColors: true });
export function donkey() {
  shape ??= bakeParts(donkeyParts());
  const m = new THREE.Mesh(shape, look); m.userData.shared = true; return m;
}
// Stands on top of this hat.
export function pinataHat(hat) {
  hat.geometry.computeBoundingBox();
  const m = donkey(), size = 0.42; shape.computeBoundingBox();
  m.scale.setScalar(size); m.position.y = hat.geometry.boundingBox.max.y - shape.boundingBox.min.y * size - 0.03; m.name = 'pinata-hat'; return m;
}

// scene; now(): the picture's clock.
export function createPinataView({ scene, now }) {
  const pivot = new THREE.Group(), body = donkey(), string = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5), new THREE.MeshBasicMaterial({ color: '#efe2c4' }));
  body.name = 'pinata'; pivot.add(body, string); pivot.visible = false; scene.add(pivot);
  let spot = '', length = STRING, hitAt = -Infinity, turn = 0;
  return {
    shown: () => pivot.visible,
    sync(view, boxes) {
      pivot.visible = view?.x !== undefined;
      if (!pivot.visible || spot === (spot = `${view.x},${view.z},${boxes.length}`)) return;
      const back = 0.18;                                                    // the string comes out of the top of its back
      length = rayWorld([view.x, PINATA_HANG + back, view.z], [0, 1, 0], boxes, STRING) + back;
      pivot.position.set(view.x, PINATA_HANG + length, view.z); body.position.y = -length; string.scale.y = length - back; string.position.y = -(length - back) / 2;
    },
    hit() { hitAt = now(); turn = Math.random() * Math.PI * 2; },
    update() {
      if (!pivot.visible) return;
      const t = now(), since = t - hitAt, swing = since < 8 ? PULL / length * Math.exp(-since * CALM) * Math.sin(since * SWING * 2) : 0, sway = 0.05 / length * Math.sin(t * 1.3);
      pivot.rotation.set(Math.cos(turn) * swing + sway, 0, Math.sin(turn) * swing);
      body.rotation.y = t * 0.35 + (since < 8 ? Math.exp(-since) * Math.sin(since * 5) * 1.2 : 0);
    },
  };
}
