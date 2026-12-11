import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createInterpolator } from '../public/js/interpolation.js';
const P = (x, o = {}) => ({ id: 1, team: 'outlaws', alive: true, x, y: 0, z: 0, yaw: 0, pitch: 0, weapon: 'revolver', moving: false, ...o });
test('sample halfway between two snaps lerps position', () => {
  const it = createInterpolator(0); it.push(0, [P(0)], 0); it.push(100, [P(10)], 100);
  assert.equal(it.sample(50).get(1).x, 5);
});
test('yaw lerps across ±PI the short way', () => {
  const it = createInterpolator(0); it.push(0, [P(0, { yaw: 3.0 })], 0); it.push(100, [P(0, { yaw: -3.0 })], 100);
  assert.ok(Math.abs(Math.cos(it.sample(50).get(1).yaw) + 1) < 0.01);
});
test('after the newest snap it holds the last position (no extrapolation)', () => {
  const it = createInterpolator(0); it.push(0, [P(0)], 0); it.push(100, [P(10)], 100);
  assert.equal(it.sample(500).get(1).x, 10);
});
test('a player absent from the newest snap is dropped', () => {
  const it = createInterpolator(0); it.push(0, [P(0), P(1, { id: 2 })], 0); it.push(100, [P(10)], 100);
  assert.equal(it.sample(500).has(2), false); assert.equal(it.sample(500).has(1), true);
});
test('render delay shifts sampling into the past', () => {
  const it = createInterpolator(70); it.push(0, [P(0)], 0); it.push(100, [P(10)], 100);
  assert.ok(Math.abs(it.sample(120).get(1).x - 5) < 1e-9);
});
test('empty buffer → empty map', () => assert.equal(createInterpolator().sample(0).size, 0));
