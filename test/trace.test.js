import { test } from 'node:test'; import assert from 'node:assert/strict';
import { makeImage } from '../tools/art-logic.js';
import { solidMask, components, largest, tidy, close, smooth, groupPieces, fillHoles, traceOutline, simplify, simplifyTo, materialOf, materialMask, toGun, formatOutline, keepRect, polygonArea } from '../tools/trace-logic.js';

// A picture on the flat green, with `paint(x, y)` giving the colour of the thing or null for the green.
function sheet(w, h, paint) {
  const img = makeImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = paint(x, y) ?? [0, 255, 0], i = (y * w + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2];
  }
  return img;
}
const inBox = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const STEEL = [70, 72, 80], WOOD = [120, 70, 35], BRASS = [200, 165, 60];
const maskOf = (w, h, on) => { const m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = on(x, y) ? 1 : 0; return m; };

test('the green is the background, everything else is the thing', () => {
  const img = sheet(20, 10, (x, y) => (inBox(x, y, 5, 2, 14, 6) ? STEEL : null)), m = solidMask(img);
  assert.equal(m[3 * 20 + 8], 1); assert.equal(m[0], 0); assert.equal(m.reduce((s, v) => s + v, 0), 10 * 5);
});

test('separate things are separate pieces, with their size and box', () => {
  const w = 40, h = 20, m = maskOf(w, h, (x, y) => inBox(x, y, 2, 2, 11, 7) || inBox(x, y, 20, 10, 35, 15));
  const { list } = components(m, w, h);
  assert.equal(list.length, 2);
  const big = list.find(c => c.area === 16 * 6);
  assert.deepEqual([big.x0, big.y0, big.x1, big.y1], [20, 10, 35, 15]);
});

test('touching only at a corner is one piece', () => {
  const w = 10, h = 10, m = maskOf(w, h, (x, y) => inBox(x, y, 1, 1, 3, 3) || inBox(x, y, 4, 4, 6, 6));
  assert.equal(components(m, w, h).list.length, 1);
});

test('crumbs join the nearest big piece, and the pieces come in reading order', () => {
  // Two guns in the top row, one below, and a loose front sight just left of the first gun.
  const w = 100, h = 60, m = maskOf(w, h, (x, y) => inBox(x, y, 10, 5, 40, 15) || inBox(x, y, 6, 4, 7, 5) || inBox(x, y, 60, 6, 90, 16) || inBox(x, y, 10, 35, 90, 45));
  const { labels, list } = components(m, w, h), guns = groupPieces(list, 50);
  assert.equal(guns.length, 3);
  assert.deepEqual(guns.map(g => [g.x0, g.y0]), [[6, 4], [60, 6], [10, 35]]);
  assert.equal(guns[0].ids.length, 2, 'the sight belongs to the first gun');
  assert.ok(guns[0].ids.includes(labels[4 * w + 6]));
});

test('rows that only touch are still separate rows', () => {
  // A long gun at the top, and a lower one to the left whose box just touches the first one's.
  const w = 100, h = 60, m = maskOf(w, h, (x, y) => inBox(x, y, 20, 5, 95, 30) || inBox(x, y, 2, 29, 95, 55));
  const { list } = components(m, w, h);
  assert.equal(list.length, 1, 'they touch, so they are one piece here');
  const guns = groupPieces([{ id: 0, area: 999, x0: 20, y0: 5, x1: 95, y1: 30 }, { id: 1, area: 999, x0: 2, y0: 29, x1: 95, y1: 55 }], 50);
  assert.deepEqual(guns.map(g => g.ids[0]), [0, 1]);
});

test('holes inside a piece are filled, the outside stays empty', () => {
  const w = 20, h = 12, m = maskOf(w, h, (x, y) => inBox(x, y, 2, 2, 17, 9) && !inBox(x, y, 6, 4, 12, 7)), f = fillHoles(m, w, h);
  assert.equal(f[5 * w + 8], 1, 'the window is closed');
  assert.equal(f[0], 0); assert.equal(f[11 * w + 19], 0);
  // A notch open to the outside is not a hole.
  const notch = maskOf(w, h, (x, y) => inBox(x, y, 2, 2, 17, 9) && !inBox(x, y, 6, 0, 9, 5));
  assert.equal(fillHoles(notch, w, h)[3 * w + 7], 0);
});

test('the outline of a rectangle goes round it, on the pixel edges', () => {
  const w = 12, h = 10, m = maskOf(w, h, (x, y) => inBox(x, y, 2, 3, 8, 6)), pts = traceOutline(m, w, h);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [1.5, 8.5, 2.5, 6.5]);
  assert.ok(Math.abs(Math.abs(polygonArea(pts)) - 7 * 4) < 1e-9, String(polygonArea(pts)));
});

test('a pixel that only touches at a corner is not part of the biggest piece, so the outline goes round the piece', () => {
  const w = 20, h = 20, m = maskOf(w, h, (x, y) => (x === 5 && y === 2) || inBox(x, y, 6, 3, 15, 12)), big = largest(m, w, h);
  assert.equal(big[2 * w + 5], 0);
  assert.ok(Math.abs(Math.abs(polygonArea(traceOutline(big, w, h))) - 100) < 1e-9);
});

test('the outline of a round blob encloses about its area', () => {
  const w = 60, h = 60, m = maskOf(w, h, (x, y) => (x - 30) ** 2 + (y - 30) ** 2 < 400), pts = traceOutline(m, w, h);
  const area = Math.abs(polygonArea(pts));
  assert.ok(Math.abs(area - Math.PI * 400) < 40, String(area));
});

test('smoothing rounds pixel steps but keeps the corners of long edges', () => {
  const square = [[0, 0], [100, 0], [100, 100], [0, 100]], s = smooth(square);
  assert.ok(Math.abs(polygonArea(s) - polygonArea(square)) < 1, String(polygonArea(s)));
  const steps = smooth([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [0, 2]]);
  assert.ok(steps.some(p => p[0] === 0.5 && p[1] === 0), 'a one-pixel step is cut in the middle');
});

test('simplifying keeps the corners and drops points on straight runs', () => {
  const square = [];
  for (let i = 0; i < 10; i++) square.push([i, 0]);
  for (let i = 0; i < 10; i++) square.push([10, i]);
  for (let i = 10; i > 0; i--) square.push([i, 10]);
  for (let i = 10; i > 0; i--) square.push([0, i]);
  const s = simplify(square, 0.1);
  assert.equal(s.length, 4);
  for (const corner of [[0, 0], [10, 0], [10, 10], [0, 10]]) assert.ok(s.some(p => p[0] === corner[0] && p[1] === corner[1]), JSON.stringify(corner));
});

test('simplifying to a number of points lands inside the range', () => {
  const w = 200, h = 200, m = maskOf(w, h, (x, y) => (x - 100) ** 2 / 8000 + (y - 100) ** 2 / 2000 < 1 && !(x > 150 && y < 100)), pts = traceOutline(m, w, h);
  const s = simplifyTo(pts, 40, 90);
  assert.ok(s.length >= 40 && s.length <= 90, String(s.length));
  assert.ok(Math.abs(polygonArea(s) - polygonArea(pts)) / Math.abs(polygonArea(pts)) < 0.02, 'the shape stays the shape');
});

test('simplifying never keeps the jitter of single pixels to reach the number of points', () => {
  const jagged = [];
  for (let i = 0; i < 100; i++) jagged.push([i, i % 2 ? 0.4 : 0]);
  jagged.push([100, 50], [0, 50]);
  assert.equal(simplifyTo(jagged, 40, 90).length, 4);
});

test('tidying a mask takes away lone pixels and fills one-pixel notches', () => {
  const w = 20, h = 20, m = maskOf(w, h, (x, y) => (inBox(x, y, 5, 5, 14, 14) && !(x === 9 && y === 5)) || (x === 1 && y === 1)), t = tidy(m, w, h);
  assert.equal(t[1 * w + 1], 0, 'the lone pixel'); assert.equal(t[5 * w + 9], 1, 'the notch'); assert.equal(t[10 * w + 10], 1);
});

test('closing a mask fills bites up to twice the radius wide and keeps the outside', () => {
  const w = 30, h = 30, m = maskOf(w, h, (x, y) => inBox(x, y, 5, 5, 24, 24) && !inBox(x, y, 12, 5, 15, 9)), c = close(m, w, h, 3);
  assert.equal(c[6 * w + 13], 1, 'the bite is gone');
  assert.equal(c[2 * w + 13], 0); assert.equal(c[5 * w + 4], 0, 'no growth outside');
  const n = c.reduce((s, v) => s + v, 0);
  assert.ok(n >= 20 * 20 - 4 && n <= 20 * 20, `${n}: at most the rim of the bite's mouth stays open`);
});

test('wood, brass and steel are told apart by colour', () => {
  assert.equal(materialOf(...WOOD), 'wood');
  assert.equal(materialOf(...BRASS), 'brass');
  assert.equal(materialOf(...STEEL), 'steel');
  assert.equal(materialOf(150, 92, 55), 'wood');
  assert.equal(materialOf(235, 230, 215), 'light');
  assert.equal(materialOf(20, 20, 22), 'steel');
});

test('a material mask keeps only that material inside the thing', () => {
  const img = sheet(30, 10, (x, y) => (inBox(x, y, 2, 2, 12, 7) ? STEEL : inBox(x, y, 13, 2, 27, 7) ? WOOD : null));
  const m = materialMask(img, solidMask(img), ['wood']);
  assert.equal(m[4 * 30 + 20], 1); assert.equal(m[4 * 30 + 5], 0); assert.equal(m[0], 0);
});

test('a box of the picture can be kept and the rest dropped', () => {
  const w = 10, h = 10, m = keepRect(maskOf(w, h, () => true), w, h, { x0: 2, y0: 3, x1: 5, y1: 4 });
  assert.equal(m.reduce((s, v) => s + v, 0), 4 * 2);
});

test('picture pixels become metres: muzzle to the front (-z), up is up', () => {
  // Muzzle at pixel x 10, butt at x 110 (100 px = 1 m), the top of the barrel at pixel y 20 is y 0.05.
  const pts = toGun([[10, 20], [110, 20], [110, 70]], { muzzle: 10, butt: 110, top: 20 }, { muzzle: -0.7, butt: 0.3, top: 0.05 });
  assert.deepEqual(pts, [[-0.7, 0.05], [0.3, 0.05], [0.3, -0.45]]);
});

test('an outline prints as code for plate()', () => {
  assert.equal(formatOutline([[-0.7, 0.05], [0.3, -0.45]]), '[[-0.7, 0.05], [0.3, -0.45]]');
});
