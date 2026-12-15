import { test } from 'node:test'; import assert from 'node:assert/strict';
import { walkLength, openings, longestLine, seesEachOther } from '../tools/map-analysis.js';

const wall = (a, b) => ({ min: a, max: b, color: '#888888', kind: 'wall' });
const field = (boxes = []) => ({
  size: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 },
  boxes: [wall([-31, 0, -31], [-30, 6, 31]), wall([30, 0, -31], [31, 6, 31]), wall([-31, 0, -31], [31, 6, -30]), wall([-31, 0, 30], [31, 6, 31]), ...boxes],
});

test('a walk across open ground is about the straight distance', () => {
  const d = walkLength(field(), [-10, 0], [10, 0]);
  assert.ok(d > 19.5 && d < 21, String(d));
});
test('a wall in the way makes the walk longer, a sealed room makes it impossible', () => {
  const around = walkLength(field([wall([-1, 0, -10], [1, 4, 10])]), [-10, 0], [10, 0]);
  assert.ok(around > 24, String(around));
  const sealed = field([wall([5, 0, -5], [15, 4, -4]), wall([5, 0, 4], [15, 5, 5]), wall([5, 0, -5], [6, 4, 5]), wall([14, 0, -5], [15, 4, 5])]);
  assert.equal(walkLength(sealed, [-10, 0], [10, 0]), Infinity);
});
test('a ring inside a room with three doors has three openings', () => {
  const room = field([
    wall([-8, 0, -8], [8, 4, -7]),                      // north wall, closed
    wall([-8, 0, 7], [-1, 4, 8]), wall([1, 0, 7], [8, 4, 8]),     // south wall with a door at x = 0
    wall([-8, 0, -7], [-7, 4, -1]), wall([-8, 0, 1], [-7, 4, 7]), // west wall with a door at z = 0
    wall([7, 0, -7], [8, 4, -1]), wall([7, 0, 1], [8, 4, 7]),     // east wall with a door at z = 0
  ]);
  assert.equal(openings(room, { x: 0, z: 0, radius: 3 }, 10), 3);
});
test('the longest line of sight of an open yard is its length, a wall cuts it', () => {
  const open = longestLine(field());
  assert.ok(open.max > 55, String(open.max));
  const cut = longestLine(field([wall([-1, 0, -30], [1, 4, 30])]));
  assert.ok(cut.max < open.max - 10, `${cut.max} against ${open.max}`);
});
test('seesEachOther: a wall blocks it', () => {
  assert.equal(seesEachOther(field(), [-10, 0], [10, 0]), true);
  assert.equal(seesEachOther(field([wall([-1, 0, -10], [1, 4, 10])]), [-10, 0], [10, 0]), false);
});
