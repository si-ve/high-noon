import { test } from 'node:test'; import assert from 'node:assert/strict';
import { makeImage, gridRects, detail, turn, atlas } from '../tools/art-logic.js';

const px = (img, x, y) => Array.from(img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4));
function filled(w, h, at) {
  const img = makeImage(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img.data.set(at(x, y), (y * w + x) * 4);
  return img;
}

test('a sheet of swatches is cut into its cells, each taken from well inside its border', () => {
  const r = gridRects(300, 200, 3, 2, 0.1);
  assert.equal(r.length, 6);
  assert.deepEqual(r[0], { x: 10, y: 10, w: 80, h: 80 });
  assert.deepEqual(r[4], { x: 110, y: 110, w: 80, h: 80 }, 'reading order: the second row starts at the fourth');
});

test('a detail picture keeps the pattern around a middle grey, so that it multiplies onto a colour without changing it', () => {
  const img = filled(4, 1, x => [[100, 50, 20, 255], [140, 70, 28, 255], [60, 30, 12, 255], [100, 50, 20, 255]][x]), d = detail(img, 1);
  const mean = k => [0, 1, 2, 3].reduce((s, x) => s + px(d, x, 0)[k], 0) / 4;
  for (const k of [0, 1, 2]) assert.ok(Math.abs(mean(k) - 128) < 1, `channel ${k} averages ${mean(k)}`);
  assert.deepEqual(px(d, 1, 0).slice(0, 3), [179, 179, 179], 'brighter by the same share in every channel');
  const soft = detail(img, 0.5);
  assert.ok(px(soft, 1, 0)[0] < px(d, 1, 0)[0] && px(soft, 1, 0)[0] > 128, 'half the strength, half the pattern');
});

test('without its tint a detail picture is grey: the colour underneath keeps its hue', () => {
  const img = filled(2, 1, x => [[150, 60, 20, 255], [50, 40, 30, 255]][x]), d = detail(img, 1, false);
  for (const x of [0, 1]) { const [r, g, b] = px(d, x, 0); assert.ok(r === g && g === b, `${r},${g},${b}`); }
  assert.ok(px(d, 0, 0)[0] > 128 && px(d, 1, 0)[0] < 128, 'the light one lighter, the dark one darker');
});

test('a picture can be turned a quarter, so that wood grain runs along the gun', () => {
  const img = filled(3, 2, (x, y) => [x * 10, y * 10, 0, 255]), t = turn(img);
  assert.deepEqual([t.w, t.h], [2, 3]);
  assert.deepEqual(px(t, 0, 0).slice(0, 2), [0, 10], 'the bottom left comes to the top left');
  assert.deepEqual(px(t, 1, 2).slice(0, 2), [20, 0]);
});

test('equal cells are laid out in rows into one picture', () => {
  const cells = [0, 1, 2, 3].map(k => filled(2, 2, () => [k * 50, 0, 0, 255])), a = atlas(cells, 3);
  assert.deepEqual([a.w, a.h], [6, 4]);
  assert.equal(px(a, 0, 0)[0], 0); assert.equal(px(a, 5, 1)[0], 100); assert.equal(px(a, 1, 3)[0], 150);
  assert.equal(px(a, 3, 3)[3], 255, 'an empty place is plain grey, not see-through');
});
