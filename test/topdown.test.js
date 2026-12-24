// What the map viewer (/maps) draws and counts, without a browser.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { blocks, countBy, floorAt, heat, inkFor, seenFrom, sees, walkSeconds, planWidth } from '../public/js/topdown.js';
import { MAPS } from '../shared/maps.js';

const box = (x0, y0, z0, x1, y1, z1, kind = 'wall') => ({ min: [x0, y0, z0], max: [x1, y1, z1], kind });
const yard = { size: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, boxes: [box(2, 0, -3, 3, 4, 3), box(-3, 0, -1, -2, 1, 1, 'cover'), box(5, 3, 5, 8, 3.2, 8, 'roof')] };

test('what stands on the ground is drawn low to high, and roofs are told apart', () => {
  assert.deepEqual(blocks(yard).map(b => [b.high, b.over]), [['low', false], ['full', false], ['full', true]]);
});
test('a wall hides what is behind it, a crate does not', () => {
  assert.equal(sees(yard, [0, 0], [6, 0]), false); assert.equal(sees(yard, [0, 0], [-6, 0]), true); assert.equal(sees(yard, [0, 0], [6, 9]), true);
  const area = seenFrom(yard, [0, 0], { rays: 360 }), reach = deg => area[deg]; assert.equal(area.length, 360);
  assert.ok(Math.abs(reach(0)[0] - 2) < 0.01, 'stops at the wall'); assert.ok(Math.abs(reach(180)[0] + 10) < 0.01, 'goes over the crate to the edge of the map');
});
test('from on top of a wall one looks over it', () => {
  assert.equal(floorAt(yard, 2.5, 0), 4); assert.equal(floorAt(yard, 0, 0), 0);
  assert.equal(floorAt(yard, 6, 6), 0, 'under a roof one stands on the ground');
  assert.equal(sees(yard, [2.5, 0], [6, 0], { from: 4 }), true);
});
test('deaths are counted in squares, and the ones off the map are left out', () => {
  const at = (x, z) => ({ at: [x, 0, z], weapon: 'rifle' }), h = heat([at(0.5, 0.5), at(1.5, 1.5), at(-0.5, 0.5), at(99, 0)], yard.size, 2);
  assert.equal(h.max, 2); assert.equal(h.total, 3); assert.deepEqual(h.cells.map(c => [c.x, c.z, c.n]), [[0, 0, 2], [-2, 0, 1]], 'the worst square first');
});
test('the ink goes from the first step for one death to the last for the worst square', () => {
  assert.equal(inkFor(1, 10, 5), 0); assert.equal(inkFor(10, 10, 5), 4); assert.equal(inkFor(1, 1, 5), 4);
  let last = 0; for (let n = 1; n <= 10; n++) { const i = inkFor(n, 10, 5); assert.ok(i >= last && i < 5); last = i; }
});
test('weapons are listed by how often they killed', () => {
  assert.deepEqual(countBy([{ weapon: 'rifle' }, { weapon: 'knife' }, { weapon: 'rifle' }], d => d.weapon), [['rifle', 2], ['knife', 1]]);
});
test('every map can be drawn, and a way takes the time it takes at a run', () => {
  assert.equal(walkSeconds(55).toFixed(1), '10.0');
  for (const map of Object.values(MAPS)) { assert.ok(blocks(map).length > 20, map.id); assert.equal(seenFrom(map, [0, 0], { rays: 36 }).length, 36); }
});
test('the plan fits beside the table, and a window without a size yet does not break it', () => {
  const size = { minX: -28, maxX: 28, minZ: -30, maxZ: 30 };
  assert.equal(planWidth(2000, 740, size), 560, 'as high as the window has room for'); assert.equal(planWidth(860, 740, size), 500, 'or as wide');
  assert.equal(planWidth(0, 0, size), 200); assert.equal(planWidth(0, 740, size), 200);
});
