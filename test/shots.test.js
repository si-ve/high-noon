// How tools/shots.js tells two pictures of the same spot apart.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { difference, summary } from '../tools/picture-diff.js';

const picture = (w, h, at) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) d.set([...at(i % w, Math.floor(i / w)), 255], i * 4); return d; };
const grey = () => [100, 100, 100];

test('the same picture has no difference, and grain within a block is none', () => {
  const a = picture(32, 32, grey); assert.equal(difference(a, a, 32, 32).share, 0);
  assert.equal(difference(a, picture(32, 32, (x, y) => ((x + y) % 2 ? [120, 120, 120] : [80, 80, 80])), 32, 32).share, 0);
});
test('what changed is counted as a share of the picture, and marked where it is', () => {
  const d = difference(picture(32, 32, grey), picture(32, 32, x => (x < 8 ? [200, 60, 60] : [100, 100, 100])), 32, 32);
  assert.equal(d.share, 0.25); assert.equal(d.across, 4); assert.equal(d.down, 4);
  assert.ok(d.blocks[0] > 0 && d.blocks[1] === 0);
});
test('a colour that changes at the same brightness counts too', () => {
  assert.equal(difference(picture(16, 16, () => [120, 80, 100]), picture(16, 16, () => [80, 120, 100]), 16, 16).share, 1);
});
test('a picture that is only on one side is said to be new or gone', () => {
  assert.deepEqual(summary([{ name: 'a', share: 0.004 }, { name: 'b', share: 0.3 }, { name: 'c', only: 'after' }, { name: 'd', only: 'before' }]),
    ['changed   30.0 %  b', 'new               c', 'gone              d', 'same       0.4 %  a']);
});
