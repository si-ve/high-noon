import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bakeParts, part } from '../public/js/merge.js';
import { looseParts, piecesOf, surfaceGap, viewpoints } from '../tools/coherence.js';
import { makeCowboy, walk } from '../public/js/cowboy.js';

const box = (w, h, d, x, y, z) => part(new THREE.BoxGeometry(w, h, d), '#888888', x, y, z);
const model = (...parts) => new THREE.Mesh(bakeParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));

test('a baked model falls apart into the pieces it was made of', () => {
  assert.equal(piecesOf(model(box(1, 1, 1, 0, 0.5, 0), box(0.2, 0.2, 0.2, 0, 1.1, 0), box(0.2, 0.2, 0.2, 3, 0.1, 0))).length, 3);
});

test('a part that touches nothing is loose, with how far it is from the rest; one that touches or sticks in is not', () => {
  const hopper = looseParts(piecesOf(model(box(1, 1, 1, 0, 0.5, 0), box(0.2, 0.2, 0.2, 0, 1.15, 0))));
  assert.equal(hopper.length, 1); assert.ok(Math.abs(hopper[0].gap - 0.05) < 0.001, `${hopper[0].gap}`);
  assert.equal(looseParts(piecesOf(model(box(1, 1, 1, 0, 0.5, 0), box(0.2, 0.2, 0.2, 0, 1.1, 0)))).length, 0, 'it stands on top');
  assert.equal(looseParts(piecesOf(model(box(1, 1, 1, 0, 0.5, 0), box(4, 0.05, 0.05, 0, 0.5, 0)))).length, 0, 'a bar right through');
  assert.equal(looseParts(piecesOf(model(box(1, 1, 1, 0, 0.5, 0), box(0.2, 0.2, 0.2, 0, 0.5, 0)))).length, 0, 'hidden inside');
});

test('parts that hold on to each other are one loose thing, not many', () => {
  const far = looseParts(piecesOf(model(box(1, 1, 1, 0, 0.5, 0), box(0.2, 0.2, 0.2, 3, 2, 0), box(0.1, 0.1, 0.1, 3, 2.15, 0))));
  assert.equal(far.length, 1); assert.equal(far[0].pieces, 2);
});

test('with a floor, whatever neither stands on it nor hangs on something that does is loose', () => {
  const world = new THREE.Group(); world.add(box(1, 1, 1, 0, 0.5, 0), box(1, 1, 1, 5, 0.7, 0), box(1, 1, 1, 10, 0.3, 0));
  const loose = looseParts(piecesOf(world), { floor: 0 });
  assert.equal(loose.length, 1); assert.ok(Math.abs(loose[0].at[0] - 5) < 0.001); assert.ok(Math.abs(loose[0].gap - 0.2) < 0.001, 'the gap to the floor counts too');
});

test('to look at a spot closely: up to three free places around it, from different sides, with nothing in between', () => {
  const wall = { min: [-5, 0, 0], max: [5, 4, 0.5] }, spots = viewpoints([0, 2.5, -0.4], [wall]);
  assert.equal(spots.length, 3);
  for (const s of spots) assert.ok(s.z < -0.39, 'from the side of the wall where it hangs');
  for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.5, 'not three times the same picture');
  const s = spots[0], far = Math.hypot(s.x, s.z + 0.4), dx = -Math.sin(s.yaw), dz = -Math.cos(s.yaw);
  assert.ok(Math.abs(s.x + dx * far) < 0.01 && Math.abs(s.z + dz * far + 0.4) < 0.01, 'and it looks at the spot'); assert.ok(s.pitch > 0, 'which is above the eyes');
  assert.equal(viewpoints([0, 2, 0.25], [wall]).length, 0, 'the middle of a wall cannot be seen');
});

test('how far two surfaces are apart is measured also when one is inside the other, as with a hat that is too wide', () => {
  const hat = piecesOf(model(box(1, 1, 1, 0, 0, 0))), head = piecesOf(model(box(0.8, 0.8, 0.8, 0, 0, 0)));
  assert.ok(Math.abs(surfaceGap(hat, head) - 0.1) < 0.001); assert.equal(surfaceGap(hat, piecesOf(model(box(0.8, 0.8, 0.8, 0.1, 0, 0)))) <= 0.004, true, 'touching on one side is touching');
});

test('a figure is measured in the pose it is in, not in the one it was built in', () => {
  const c = makeCowboy('lawmen'), top = () => Math.max(...piecesOf(c.getObjectByName('legs')).map(p => p.box.max.y)), stood = top();
  for (let i = 0; i < 60; i++) walk(c, false, 1 + i / 30, { low: true });
  assert.ok(top() < stood - 0.2, `${top()} against ${stood}`);
});

test('a part of a figure is measured where the figure stands, also its bending legs', () => {
  const c = makeCowboy('lawmen'); c.position.y = 0.85;
  for (const name of ['legs', 'body']) assert.ok(Math.min(...piecesOf(c.getObjectByName(name)).map(p => p.box.min.y)) > 0.8, name);
});
