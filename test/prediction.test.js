import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createPredictor } from '../public/js/prediction.js';
import { movePlayer } from '../shared/physics.js';
import { TICK_DT } from '../shared/constants.js';
const K = o => ({ f: false, b: false, l: false, r: false, j: false, ...o });
const mk = (seq, o = {}) => ({ seq, keys: K({ f: true }), yaw: 0.3, pitch: 0, ...o });
const fresh = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true });
const opts = (canMove = true) => ({ boxes: [], canMove });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !≈ ${b}`);

test('apply 10 forward cmds equals 10 direct movePlayer steps', () => {
  const p = createPredictor(), d = fresh();
  for (let i = 1; i <= 10; i++) { p.apply(mk(i), opts()); movePlayer(d, K({ f: true }), 0.3, TICK_DT, []); }
  near(p.body.x, d.x); near(p.body.z, d.z);
});
test('reconcile at ack 5 replays 6..10 → same result as no correction', () => {
  const p = createPredictor(), server = fresh();
  for (let i = 1; i <= 10; i++) p.apply(mk(i), opts());
  const expectX = p.body.x, expectZ = p.body.z;
  for (let i = 1; i <= 5; i++) movePlayer(server, K({ f: true }), 0.3, TICK_DT, []);
  p.reconcile({ ...server }, 5, opts()); near(p.body.x, expectX); near(p.body.z, expectZ);
});
test('server correction (+1 m x at ack 5) shifts final x by +1', () => {
  const p = createPredictor(), server = fresh();
  for (let i = 1; i <= 10; i++) p.apply(mk(i), opts());
  const before = p.body.x;
  for (let i = 1; i <= 5; i++) movePlayer(server, K({ f: true }), 0.3, TICK_DT, []);
  p.reconcile({ ...server, x: server.x + 1 }, 5, opts()); near(p.body.x, before + 1);
});
test('pending trimmed to seq > ack', () => {
  const p = createPredictor(); for (let i = 1; i <= 10; i++) p.apply(mk(i), opts());
  p.reconcile(fresh(), 7, opts()); assert.deepEqual(p.pending.map(c => c.seq), [8, 9, 10]);
});
test('canMove false → body only falls, no horizontal motion', () => {
  const p = createPredictor(); p.body.y = 2; p.body.onGround = false;
  for (let i = 1; i <= 5; i++) p.apply(mk(i), opts(false));
  assert.equal(p.body.x, 0); assert.equal(p.body.z, 0); assert.ok(p.body.y < 2);
});
test('pending is bounded', () => { const p = createPredictor(); for (let i = 1; i <= 500; i++) p.apply(mk(i), opts()); assert.ok(p.pending.length <= 120); });
test('reconcile returns the correction applied to the body (for camera smoothing)', () => {
  const p = createPredictor(), server = fresh();
  for (let i = 1; i <= 10; i++) p.apply(mk(i), opts());
  for (let i = 1; i <= 5; i++) movePlayer(server, K({ f: true }), 0.3, TICK_DT, []);
  const before = { x: p.body.x, y: p.body.y, z: p.body.z };
  const d = p.reconcile({ ...server, x: server.x + 1 }, 5, opts());
  near(d.dx, p.body.x - before.x); near(d.dz, p.body.z - before.z); near(d.dx, 1);
});
