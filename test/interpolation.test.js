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
test('a late snapshot widens the delay, and steady snapshots let it shrink again', () => {
  const it = createInterpolator(70);
  for (let k = 0; k < 10; k++) it.push(k * 33, [P(k)], k * 33);
  assert.equal(it.delay, 70);
  it.push(10 * 33, [P(10)], 10 * 33 + 90);                       // 90 ms late
  assert.ok(it.delay > 140 && it.delay <= 200, `widened, got ${it.delay}`);
  let now = 10 * 33 + 90;
  for (let k = 11; k < 400; k++) { now += 33; it.push(k * 33, [P(k)], now); }
  assert.ok(it.delay < 85, `back near the base, got ${it.delay}`);
});
test('the delay never grows past the cap and a restart does not count as lateness', () => {
  const it = createInterpolator(70);
  it.push(0, [P(0)], 0); it.push(33, [P(1)], 33); it.push(66, [P(2)], 5000);
  assert.equal(it.delay, 70, 'a jump in the clock is a pause, not jitter');
  it.push(99, [P(3)], 5033); it.push(132, [P(4)], 5033 + 132 + 900);
  assert.equal(it.delay, 200);
});
