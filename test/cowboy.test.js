import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeCowboy, setHeld } from '../public/js/cowboy.js';
import { bakeStatic, part } from '../public/js/merge.js';
import { buildGatling, buildTrain } from '../public/js/frontier.js';
import { WEAPONS } from '../shared/weapons.js';

const named = (g, n) => g.getObjectByName(n);
const front = mesh => { mesh.geometry.computeBoundingBox(); return mesh.geometry.boundingBox.min.z; };

test('a cowboy holds the weapon he is actually using', () => {
  const c = makeCowboy('outlaws', 0, 0, 'revolver'), shapes = new Set(), reach = {};
  for (const w of ['revolver', 'rifle', 'shotgun', 'knife', 'dynamite']) {
    setHeld(c, w); assert.equal(c.userData.weapon, w);
    shapes.add(named(c, 'held').geometry.uuid); reach[w] = front(named(c, 'held'));
  }
  assert.equal(shapes.size, 5);
  assert.ok(reach.rifle < reach.revolver - 0.2, 'a rifle reaches much farther than a revolver');
});
test('long guns are held in both hands', () => {
  const left = c => { const p = named(c, 'arms').geometry.attributes.position; let z = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) < 0) z = Math.min(z, p.getZ(i)); return z; };
  assert.ok(left(makeCowboy('lawmen', 0, 0, 'rifle')) < left(makeCowboy('lawmen', 0, 0, 'revolver')) - 0.2);
});
test('a cowboy costs few draw calls and shares its shapes with others', () => {
  const a = makeCowboy('outlaws', 1, 2, 'shotgun'), b = makeCowboy('outlaws', 1, 2, 'shotgun');
  let n = 0; a.traverse(o => { if (o.isMesh) n++; }); assert.ok(n <= 6, `${n} meshes`);
  assert.equal(named(a, 'arms').geometry, named(b, 'arms').geometry);
});
test('behind the Gatling he holds it with empty hands reaching forward', () => {
  const c = makeCowboy('outlaws', 0, 0, 'revolver'); setHeld(c, 'gatling');
  assert.equal(named(c, 'held'), undefined); assert.ok(front(named(c, 'arms')) < -0.4);
});
test('nothing that moves casts a real shadow by itself: the shadow map is painted once per map, except on high', () => {
  for (const [what, model] of [['cowboy', makeCowboy('outlaws', 0, 0, 'rifle')], ['train', buildTrain({ halfWidth: 1.1, height: 3 })], ['gatling', buildGatling()]])
    model.traverse(o => assert.ok(!o.castShadow, `${what} casts a shadow`));
});
test('an unknown weapon is shown as a revolver', () => {
  const c = makeCowboy('outlaws', 0, 0, 'bottle'); assert.ok(named(c, 'held'));
});
test('baked walls carry texture coordinates in metres, for the wood grain', () => {
  const g = new THREE.Group(); g.add(part(new THREE.BoxGeometry(4, 3, 1), '#8a5a33', 10, 1.5, 0));
  const mesh = bakeStatic(g).children[0], uv = mesh.geometry.attributes.uv, n = mesh.geometry.attributes.normal;
  assert.equal(uv.count, mesh.geometry.attributes.position.count);
  const us = []; for (let i = 0; i < n.count; i++) if (n.getZ(i) > 0.9) us.push(uv.getX(i));
  assert.ok(Math.abs(Math.max(...us) - Math.min(...us) - 4) < 1e-6);
});
test('every weapon looks like itself in another man’s hands', () => {
  const c = makeCowboy('outlaws', 0, 0, 'revolver'), shapes = new Set();
  for (const w of Object.keys(WEAPONS)) { setHeld(c, w); assert.equal(c.userData.weapon, w); shapes.add(named(c, 'held').geometry.uuid); }
  assert.equal(shapes.size, Object.keys(WEAPONS).length);
});
