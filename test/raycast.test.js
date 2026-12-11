import { test } from 'node:test'; import assert from 'node:assert/strict';
import { viewDir, yawToward } from '../shared/physics.js';
import { rayAabb, rayWorld, rayPlayer } from '../shared/raycast.js';
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} !≈ ${b}`);
test('viewDir yaw 0 → -Z, yaw PI/2 → -X, pitch PI/2 → +Y', () => {
  const a = viewDir(0, 0); near(a[0], 0); near(a[1], 0); near(a[2], -1);
  const b = viewDir(Math.PI / 2, 0); near(b[0], -1); near(b[2], 0);
  const c = viewDir(0, Math.PI / 2); near(c[1], 1);
});
test('yawToward: +X target gives -PI/2; -Z target gives 0', () => {
  near(yawToward(0, 0, 5, 0), -Math.PI / 2); near(yawToward(0, 0, 0, -5), 0);
});
test('rayAabb hits box ahead at 5', () => assert.equal(rayAabb([0,1,0],[0,0,-1],[-1,0,-6],[1,2,-5]), 5));
test('rayAabb misses box behind', () => assert.equal(rayAabb([0,1,0],[0,0,-1],[-1,0,5],[1,2,6]), Infinity));
test('rayAabb from inside is 0', () => assert.equal(rayAabb([0,1,0],[0,0,-1],[-1,0,-1],[1,2,1]), 0));
test('rayAabb handles axis-parallel rays without NaN', () => {
  const t = rayAabb([5,1,0],[0,0,-1],[-1,0,-6],[1,2,-5]);
  assert.equal(t, Infinity);
  assert.ok(!Number.isNaN(rayAabb([1,1,0],[0,0,-1],[-1,0,-6],[1,2,-5])));
});
test('rayWorld returns nearest box and caps at maxDist', () => {
  const boxes = [{min:[-1,0,-9],max:[1,2,-8]},{min:[-1,0,-6],max:[1,2,-5]}];
  assert.equal(rayWorld([0,1,0],[0,0,-1],boxes,100), 5);
  assert.equal(rayWorld([0,1,0],[0,0,-1],[],100), 100);
  assert.equal(rayWorld([0,1,0],[0,0,-1],boxes,3), 3);
});
test('rayPlayer head at eye height', () => {
  const h = rayPlayer([0,1.7,0],[0,0,-1],{x:0,y:0,z:-10});
  assert.equal(h.headshot, true); near(h.t, 9.8);
});
test('rayPlayer body at chest height', () => {
  const h = rayPlayer([0,1.0,0],[0,0,-1],{x:0,y:0,z:-10});
  assert.equal(h.headshot, false); near(h.t, 9.7);
});
test('rayPlayer miss beside player returns null', () => assert.equal(rayPlayer([2,1.0,0],[0,0,-1],{x:0,y:0,z:-10}), null));
