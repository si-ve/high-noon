import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MAP } from '../shared/map.js';
import { playerAabb, overlapsAny } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';

test('boxes are well-formed (min < max on every axis)', () => {
  assert.ok(MAP.boxes.length > 30);
  for (const b of MAP.boxes) for (let i = 0; i < 3; i++) assert.ok(b.min[i] < b.max[i], JSON.stringify(b));
  for (const b of MAP.boxes) assert.match(b.color, /^#[0-9a-f]{6}$/i);
});
test('8 spawns per team on the correct side, y = 0', () => {
  assert.equal(MAP.spawns.outlaws.length, 8); assert.equal(MAP.spawns.lawmen.length, 8);
  for (const s of MAP.spawns.outlaws) { assert.ok(s[2] < -20); assert.equal(s[1], 0); }
  for (const s of MAP.spawns.lawmen) { assert.ok(s[2] > 20); assert.equal(s[1], 0); }
});
test('no spawn overlaps a box', () => {
  for (const s of [...MAP.spawns.outlaws, ...MAP.spawns.lawmen]) {
    const a = playerAabb(s[0], s[1], s[2]); assert.equal(overlapsAny(a.min, a.max, MAP.boxes), false, String(s));
  }
});
test('no obstacle top between 0.05 and 0.85 m', () => {
  for (const b of MAP.boxes) assert.ok(!(b.max[1] > 0.05 && b.max[1] < 0.85), JSON.stringify(b));
});
test('spawns are connected (1 m grid flood fill)', () => {
  const { minX, maxX, minZ, maxZ } = MAP.size;
  const W = maxX - minX, H = maxZ - minZ;
  const free = (i, j) => { const a = playerAabb(minX + i + 0.5, 0, minZ + j + 0.5); return !overlapsAny(a.min, a.max, MAP.boxes); };
  const cell = s => [Math.floor(s[0] - minX), Math.floor(s[2] - minZ)];
  const seen = new Set(); const [si, sj] = cell(MAP.spawns.outlaws[0]); const q = [[si, sj]]; seen.add(si + ',' + sj);
  while (q.length) {
    const [i, j] = q.pop();
    for (const [di, dj] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= W || nj >= H || seen.has(ni + ',' + nj) || !free(ni, nj)) continue;
      seen.add(ni + ',' + nj); q.push([ni, nj]);
    }
  }
  // a spawn may stand beside a box, so its own 1 m cell can be blocked: any cell next to it counts
  const near = ([i, j]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([di, dj]) => seen.has((i + di) + ',' + (j + dj)));
  for (const s of MAP.spawns.lawmen) assert.ok(near(cell(s)), 'unreachable ' + s);
  assert.ok(seen.size > 1500, 'reachable cells ' + seen.size);
});
test('no line of sight between spawn centroids at eye height', () => {
  const c = l => l.reduce((a, s) => [a[0] + s[0] / l.length, a[1] + s[2] / l.length], [0, 0]);
  const a = c(MAP.spawns.outlaws), b = c(MAP.spawns.lawmen);
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = rayWorld([a[0], 1.6, a[1]], [(b[0]-a[0])/d, 0, (b[1]-a[1])/d], MAP.boxes, d);
  assert.ok(t < d - 1e-6);
});
test('enclosed: 16 horizontal rays hit a box within 60 m', () => {
  for (let k = 0; k < 16; k++) {
    const ang = k / 16 * Math.PI * 2;
    assert.ok(rayWorld([0, 1.6, 5], [Math.cos(ang), 0, Math.sin(ang)], MAP.boxes, 60) < 60, 'ray ' + k);
  }
});
