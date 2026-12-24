import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createResolution } from '../public/js/quality.js';
import { makeCowboy, setFar, setHeld, walk } from '../public/js/cowboy.js';

// Feeds frames for `seconds`; a device that needs `cost(scale)` ms for a frame, on a 60 Hz screen.
function play(res, cost, seconds, from) {
  let t = from; const seen = [];
  while (t < from + seconds * 1000) { const ms = Math.max(1000 / 60, cost(res.scale())); t += ms; const s = res.frame(ms, t); if (s) seen.push(s); }
  return { seen, t };
}
test('a phone that cannot keep up draws fewer pixels, step by step, until it can', () => {
  const res = createResolution(), { seen } = play(res, s => 24 * s * s, 9, 0);
  assert.ok(seen.length >= 1 && seen.every((s, i) => s < (seen[i - 1] ?? 1)), String(seen)); assert.ok(24 * res.scale() ** 2 < 1000 / 52, String(res.scale()));
});
test('it says when there is nothing left to give', () => {
  const res = createResolution(); assert.equal(res.spent(), false); play(res, () => 60, 30, 0); assert.equal(res.spent(), true); assert.ok(res.scale() >= 0.55);
  res.reset(); assert.deepEqual([res.scale(), res.spent()], [1, false]);
});
test('after a fight it gets sharp again', () => {
  const res = createResolution(), a = play(res, s => 26 * s * s, 15, 0), low = res.scale(); play(res, () => 6, 60, a.t); assert.ok(low < 1); assert.equal(res.scale(), 1);
});
test('it does not go back and forth all the time: a step up that did not hold is tried again much later', () => {
  const res = createResolution(); play(res, s => 21 * s * s, 30, 0); const { seen } = play(res, s => 21 * s * s, 240, 30000); assert.ok(seen.length <= 12, `${seen.length} changes in four minutes`);
});
test('a smooth game is left alone, and so is one with a limit on its frames', () => {
  assert.deepEqual(play(createResolution(), () => 8, 60, 0).seen, []);
  const res = createResolution(); res.setCap(30); let t = 0; while (t < 30000) { t += 1000 / 30; assert.equal(res.frame(1000 / 30, t), null); }
});

const triangles = model => { let n = 0; model.traverse(o => { if (o.isMesh) n += o.geometry.attributes.position.count / 3; }); return n; };
const size = model => { model.updateMatrixWorld(true); const box = { min: [9, 9, 9], max: [-9, -9, -9] }; model.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, k) => { box.min[k] = Math.min(box.min[k], v); box.max[k] = Math.max(box.max[k], v); }); }); return box; };
test('a cowboy far away is made of far fewer triangles, and just as big', () => {
  const near = makeCowboy('outlaws', 0, 0, 'rifle'), far = makeCowboy('outlaws', 0, 0, 'rifle'); setFar(far, true);
  assert.ok(triangles(far) < triangles(near) * 0.45, `${triangles(far)} of ${triangles(near)}`);
  const a = size(near), b = size(far); for (const end of ['min', 'max']) a[end].forEach((v, k) => assert.ok(Math.abs(v - b[end][k]) < 0.05, `${end} ${k}: ${v} against ${b[end][k]}`));
});
test('coming closer brings the details back, whatever he picked up meanwhile', () => {
  const c = makeCowboy('lawmen', 1, 2, 'revolver'), fresh = makeCowboy('lawmen', 1, 2, 'shotgun'); setFar(c, true); setHeld(c, 'shotgun');
  const near = triangles(fresh); assert.ok(triangles(c) < near * 0.5); setFar(c, false); assert.equal(triangles(c), near); walk(c, true, 1); setFar(c, true); walk(c, true, 1.1);
});
