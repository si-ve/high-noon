import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FALLS, fallOf, fallPose } from '../public/js/falls.js';
import { createBits } from '../public/js/bits.js';
import { materialAt, stepsHeard } from '../public/js/soundscape.js';
import { mapById } from '../shared/maps.js';
import { SNEAK_FACTOR, WADE_FACTOR, WALK_SPEED } from '../shared/constants.js';

const at = { x: 0, z: 0 }, lying = (fall, yaw = 0) => {      // where the head points once he is down
  const p = fallPose(fall, 10); return new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...p.axis), p.tip).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)));
};
test('a cowboy falls away from the shot, whichever way he was looking', () => {
  for (const [from, x, z] of [[[0, 1, 10], 0, -1], [[0, 1, -10], 0, 1], [[10, 1, 0], -1, 0], [[-10, 1, 0], 1, 0]]) for (const yaw of [0, 1.3, 3]) {
    const head = lying(fallOf({ at, yaw, from, damage: 60, roll: 0.9 }), yaw); assert.ok(head.x * x + head.z * z > 0.95 && head.y < 0.1, `${from}: ${head.toArray().map(n => n.toFixed(2))}`);
  }
});
test('without a shooter (a fall, a fire) he drops forward, and nothing breaks', () => {
  const head = lying(fallOf({ at, yaw: 0, from: null, damage: 0, roll: 0.9 })); assert.ok(head.z < -0.95); assert.ok(Object.values(fallPose(fallOf({ at, yaw: 0, from: [0, 1, 0], damage: 5, roll: 0.9 }), 1)).flat().every(Number.isFinite));
});
test('a shot in the body may bring him to his knees first; a headshot or a shotgun never does', () => {
  const shot = { at, yaw: 0, from: [0, 1, 10], damage: 40, roll: 0.1 };
  assert.equal(fallOf(shot).kind, 'knees'); assert.equal(fallOf({ ...shot, headshot: true }).kind, 'snap'); assert.equal(fallOf({ ...shot, damage: 95 }).kind, 'thrown'); assert.equal(fallOf({ ...shot, roll: 0.9 }).kind, 'tip');
  const early = fallPose(fallOf(shot), 0.3), late = fallPose(fallOf(shot), 3); assert.ok(early.sink > 0.3 && early.tip < 0.3 && early.knees > 0.8, JSON.stringify(early)); assert.ok(late.tip > 1.5 && late.knees < 0.1 && late.sink < 0.01, 'then he lies flat');
  assert.deepEqual(Object.keys(FALLS).sort(), ['knees', 'snap', 'thrown', 'tip']);
});
test('only a heavy hit throws him, and not far', () => {
  const slide = damage => { const s = fallPose(fallOf({ at, yaw: 0, from: [0, 1, 10], damage, roll: 0.9 }), 3).slide; return Math.hypot(...s); };
  assert.equal(slide(40), 0); assert.ok(slide(95) > 0.3 && slide(95) < 1);
});

test('everything that flies off is one mesh, however many shots land', () => {
  const bits = createBits(20); for (let i = 0; i < 50; i++) bits.add({ at: [i, 1, 0], v: [0, 1, 0], size: [0.02, 0.02, 0.07], color: '#c9a06a', life: 0.5 }, 0);
  bits.update(0.1); assert.equal(bits.mesh.count, 20, 'the oldest make room'); assert.ok(bits.mesh.isInstancedMesh); bits.update(0.6); assert.equal(bits.mesh.count, 0, 'gone when their time is up');
  bits.add({ at: [1, 2, 3], v: [1, 0, 0], size: [1, 1, 1], color: '#ffffff', life: 1 }, 1); bits.update(1.5); const m = new THREE.Matrix4(), p = new THREE.Vector3(); bits.mesh.getMatrixAt(0, m); p.setFromMatrixPosition(m); assert.ok(Math.abs(p.x - 1.5) < 1e-6 && p.y < 2, 'flies on, and falls');
});
test('a bullet in the creek meets water, one on a bridge wood, one on the bank sand', () => {
  const boxes = mapById('creek').boxes, [x0, x1, z0, z1] = boxes.water[0], x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  assert.equal(materialAt([x, 0.01, z], boxes), 'water'); assert.equal(materialAt([500, 0.01, 0], boxes), 'sand'); assert.equal(materialAt([500, 0.01, 0], [{ min: [499, 0, -1], max: [501, 0.02, 1], kind: 'wood' }]), 'wood');
});
test('you hear your own steps whenever the others do: wading too, but not sneaking', () => {
  for (const [wet, factor] of [[false, 1], [true, WADE_FACTOR]]) { assert.ok(stepsHeard(WALK_SPEED * factor, wet)); assert.ok(!stepsHeard(WALK_SPEED * SNEAK_FACTOR * factor, wet)); }
});
