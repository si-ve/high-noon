import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bakeStatic, brightenInside, INTERIOR_LIGHT, lightWalls, mergeColored } from '../public/js/merge.js';
import { MAP } from '../shared/map.js';

const box = (color, x, extra) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color, ...extra })); m.position.x = x; return m; };

test('plain coloured boxes are baked into one mesh that keeps their places and colours', () => {
  const g = new THREE.Group(), sub = new THREE.Group(); sub.position.z = 10;
  sub.add(box('#0000ff', 5)); g.add(box('#ff0000', -5), sub, box('#ffd27a', 0, { emissive: '#ffb23c' }));
  bakeStatic(g);
  const meshes = []; g.traverse(o => { if (o.isMesh) meshes.push(o); });
  assert.equal(meshes.length, 2, 'one baked mesh plus the glowing lantern');
  const baked = meshes.find(m => m.material.vertexColors), geo = baked.geometry;
  geo.computeBoundingBox();
  assert.deepEqual([geo.boundingBox.min.x, geo.boundingBox.max.x, geo.boundingBox.max.z], [-5.5, 5.5, 10.5]);
  const pos = geo.attributes.position, col = geo.attributes.color;
  for (let i = 0; i < pos.count; i++) assert.equal(pos.getX(i) < 0 ? col.getX(i) : col.getZ(i), 1, 'red on the left, blue on the right');
});

test('surfaces facing into a room are brightened, the outside of the same wall is not', () => {
  const wall = box('#808080', 0); wall.scale.set(1, 3, 12); wall.position.set(-39.5, 1.5, -17); wall.updateMatrixWorld(true);   // the Saloon's outer wall
  const geo = mergeColored([wall]), before = geo.attributes.color.getX(0);
  brightenInside(geo, MAP.interiors, 1.6);
  const n = geo.attributes.normal, c = geo.attributes.color;
  for (let i = 0; i < c.count; i++) if (n.getX(i) !== 0) assert.ok(Math.abs(c.getX(i) - before * (n.getX(i) > 0 ? 1.6 : 1)) < 1e-6, `normal ${n.getX(i)} colour ${c.getX(i)}`);
  assert.equal(MAP.interiors.length, 6, 'Saloon, Hotel and the Bank hall, north and south');
});

test('a wall of a room is lit once: its inside face is exactly INTERIOR_LIGHT brighter, not twice over', () => {
  const wall = box('#808080', 0); wall.scale.set(1, 3, 12); wall.position.set(-39.5, 1.5, -17); wall.updateMatrixWorld(true);
  const geo = mergeColored([wall]), before = geo.attributes.color.getX(0);
  lightWalls(geo, MAP.interiors);
  const n = geo.attributes.normal, c = geo.attributes.color, p = geo.attributes.position;
  let checked = 0;
  for (let i = 0; i < c.count; i++) if (n.getX(i) > 0.5 && p.getY(i) > 0.5) { assert.ok(Math.abs(c.getX(i) / before - INTERIOR_LIGHT) < 1e-6, `inside face is ${(c.getX(i) / before).toFixed(2)} times its colour`); checked++; }
  assert.ok(checked > 0);
});

test('a part may say which finish it has: the baked mesh carries it for every one of its corners', () => {
  const a = box('#ff0000', 0), b = box('#00ff00', 3), plain = box('#0000ff', 6); a.userData.finish = 2; b.userData.finish = 5;
  for (const m of [a, b, plain]) m.updateMatrixWorld(true);
  const geo = mergeColored([a, b, plain]), f = geo.attributes.finish, per = f.count / 3;
  assert.equal(f.count, geo.attributes.position.count);
  assert.deepEqual([f.getX(0), f.getX(per), f.getX(2 * per)], [2, 5, 0], 'a part without one gets 0, no finish');
  assert.equal(mergeColored([plain]).attributes.finish, undefined, 'nothing asked, nothing added');
});
