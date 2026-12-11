import { test } from 'node:test'; import assert from 'node:assert/strict';
import { movePlayer, overlapsAny, playerAabb } from '../shared/physics.js';
import { TICK_DT, WALK_SPEED } from '../shared/constants.js';
const body = (o = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true, ...o });
const K = (o = {}) => ({ f: false, b: false, l: false, r: false, j: false, ...o });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} !≈ ${b}`);
test('forward at yaw 0 moves -Z by WALK_SPEED*dt', () => {
  const b = body(); movePlayer(b, K({ f: true }), 0, TICK_DT, []);
  near(b.z, -WALK_SPEED * TICK_DT); near(b.x, 0);
});
test('diagonal speed is normalized to WALK_SPEED', () => {
  const b = body(); movePlayer(b, K({ f: true, r: true }), 0, TICK_DT, []);
  near(Math.hypot(b.vx, b.vz), WALK_SPEED);
});
test('no keys → x/z unchanged', () => { const b = body(); movePlayer(b, K(), 1.2, TICK_DT, []); near(b.x, 0); near(b.z, 0); });
test('jump: airborne next tick, grounded within 1 s, apex ≈ 1.225 m', () => {
  const b = body(); let apex = 0;
  movePlayer(b, K({ j: true }), 0, TICK_DT, []); assert.equal(b.onGround, false);
  for (let i = 0; i < 29 && !b.onGround; i++) { movePlayer(b, K(), 0, TICK_DT, []); apex = Math.max(apex, b.y); }
  assert.equal(b.onGround, true); assert.ok(Math.abs(apex - 1.225) < 0.15, `apex ${apex}`);
});
test('wall stops player at face', () => {
  const b = body(); const boxes = [{ min: [-5, 0, -2], max: [5, 3, -1] }];
  for (let i = 0; i < 30; i++) movePlayer(b, K({ f: true }), 0, TICK_DT, boxes);
  assert.ok(Math.abs(b.z - -0.7) < 0.01, `z ${b.z}`);
});
test('falling onto 1 m crate lands at y=1 with onGround', () => {
  const b = body({ y: 3, onGround: false }); const boxes = [{ min: [-1, 0, -1], max: [1, 1, 1] }];
  for (let i = 0; i < 40; i++) movePlayer(b, K(), 0, TICK_DT, boxes);
  near(b.y, 1, 1e-3); assert.equal(b.onGround, true);
});
test('forward+jump from 0.5 m away climbs a 1 m crate', () => {
  const b = body({ z: -0.5 }); const boxes = [{ min: [-2, 0, -5], max: [2, 1, -1] }];
  movePlayer(b, K({ f: true, j: true }), 0, TICK_DT, boxes);
  for (let i = 0; i < 30; i++) movePlayer(b, K({ f: true }), 0, TICK_DT, boxes);
  near(b.y, 1, 1e-3);
});
test('deterministic: same inputs → identical state', () => {
  const run = () => { const b = body(); for (let i = 0; i < 60; i++) movePlayer(b, K({ f: i % 3 === 0, r: i % 5 === 0, j: i === 10 }), i * 0.1, TICK_DT, []); return JSON.stringify(b); };
  assert.equal(run(), run());
});
test('overlapsAny: touching faces are not overlap', () => {
  const a = playerAabb(0.3 + 1, 0, 0);
  assert.equal(overlapsAny(a.min, a.max, [{ min: [-1, 0, -1], max: [1, 2, 1] }]), false);
  const c = playerAabb(0.5, 0, 0);
  assert.equal(overlapsAny(c.min, c.max, [{ min: [-1, 0, -1], max: [1, 2, 1] }]), true);
});
