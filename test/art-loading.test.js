import { test } from 'node:test'; import assert from 'node:assert/strict';

// A browser as far as art.js needs one: canvases to stand in, and pictures that arrive when we say so.
const arrive = [];
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({}) }) };
globalThis.Image = class { set src(v) { this.requested = v; this.naturalWidth = 512; this.naturalHeight = 512; arrive.push(() => this.onload()); } };
const { art } = await import('../public/js/art.js');

test('one picture is fetched once however many repeat sizes use it, and they all share it', () => {
  const a = art.tile('planks', 2), b = art.tile('planks', 1.2), again = art.tile('planks', 2);
  assert.equal(a, again, 'the same use is the same texture');
  assert.notEqual(a, b);
  assert.deepEqual([a.repeat.x, b.repeat.x], [0.5, 1 / 1.2]);
  assert.equal(arrive.length, 1, 'one request for the planks');
});

test('when the picture arrives every texture of it is released and refilled, so none keeps the 2 px stand-in', () => {
  const a = art.tile('planks', 2), b = art.tile('planks', 1.2);
  let released = 0; for (const t of [a, b]) t.addEventListener('dispose', () => released++);
  const versions = [a.version, b.version];
  arrive.shift()();
  assert.equal(released, 2);
  assert.ok(a.version > versions[0] && b.version > versions[1]);
  assert.equal(a.image, b.image, 'the same picture');
  assert.equal(art.tile('planks', 3).image, a.image, 'a texture made later starts with the picture already in it');
});

test('a picture of cells is used as it is: no smaller copies (they would mix neighbouring cells), and it says when it is there', async () => {
  const THREE = await import('three');
  const a = art.atlas('gun-finishes');
  assert.equal(art.atlas('gun-finishes'), a, 'one texture');
  assert.equal(a.generateMipmaps, false); assert.equal(a.minFilter, THREE.LinearFilter); assert.equal(a.colorSpace, THREE.NoColorSpace);
  assert.equal(art.ready(a), false, 'the 2 px stand-in is not the picture');
  arrive.shift()();
  assert.equal(art.ready(a), true);
});
