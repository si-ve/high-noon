import { test } from 'node:test'; import assert from 'node:assert/strict';
import { spreadDir, fireHitscan, fireMelee, explosionDamage, stepDynamite } from '../server/combat.js';
import { WEAPONS } from '../shared/weapons.js';
const rng = () => 0.5;
const enemy = (z, o = {}) => ({ id: 2, team: 'lawmen', alive: true, x: 0, y: 0, z, ...o });
const shooter = { id: 1, team: 'outlaws' };
const O = [0, 1.6, 0];
const shoot = (w, players, { pitch = 0, boxes = [] } = {}) =>
  fireHitscan({ origin: O, yaw: 0, pitch, weapon: WEAPONS[w], shooter, players, boxes, rng });
const aim = (z, y) => Math.atan2(y - 1.6, -z);   // pitch toward height y at distance |z|

test('spreadDir with rng .5 has zero spread', () => {
  const d = spreadDir(0, 0, 0.1, rng); assert.ok(Math.abs(d[2] + 1) < 1e-12);
});
test('revolver body shot → 30, not headshot', () => {
  const r = shoot('revolver', [enemy(-10)], { pitch: aim(-10, 1.0) });
  assert.deepEqual(r.hits, [{ targetId: 2, damage: 30, headshot: false }]);
});
test('revolver head shot → 60, headshot', () => {
  const r = shoot('revolver', [enemy(-10)]); assert.deepEqual(r.hits, [{ targetId: 2, damage: 60, headshot: true }]);
});
test('wall between blocks; end point lies on wall face', () => {
  const r = shoot('revolver', [enemy(-10)], { boxes: [{ min: [-2, 0, -6], max: [2, 3, -5] }] });
  assert.equal(r.hits.length, 0); assert.ok(Math.abs(r.ends[0][2] + 5) < 1e-9);
});
test('teammate in front ignored, enemy behind is hit', () => {
  const r = shoot('revolver', [enemy(-5, { id: 3, team: 'outlaws' }), enemy(-10)]);
  assert.deepEqual(r.hits.map(h => h.targetId), [2]);
});
test('revolver cannot hit at 85 m; rifle can', () => {
  assert.equal(shoot('revolver', [enemy(-85)]).hits.length, 0);
  assert.equal(shoot('rifle', [enemy(-85)]).hits.length, 1);
});
test('shotgun at 5 m: 9 pellets → one hit entry 126 damage, 9 ends', () => {
  const r = shoot('shotgun', [enemy(-5)], { pitch: aim(-5, 1.0) });
  assert.deepEqual(r.hits, [{ targetId: 2, damage: 126, headshot: false }]); assert.equal(r.ends.length, 9);
});
test('dead players are not hit', () => assert.equal(shoot('revolver', [enemy(-10, { alive: false })]).hits.length, 0));
test('knife hits at 1.5 m, misses at 3 m', () => {
  const m = (z) => fireMelee({ origin: O, yaw: 0, pitch: aim(z, 1.0), weapon: WEAPONS.knife, shooter, players: [enemy(z)], boxes: [], rng });
  assert.equal(m(-1.5).hits[0].damage, 55); assert.equal(m(-3).hits.length, 0);
});
test('explosionDamage falloff, enemies only', () => {
  const at = d => explosionDamage([0, 0.9, 0], WEAPONS.dynamite, [enemy(-d)], 'outlaws');
  assert.equal(at(0)[0].damage, 100); assert.equal(at(3)[0].damage, 50); assert.equal(at(7).length, 0);
  assert.equal(explosionDamage([0, 0.9, 0], WEAPONS.dynamite, [enemy(-1, { team: 'outlaws' })], 'outlaws').length, 0);
});
test('stepDynamite falls and sticks on ground; sticks at wall', () => {
  const d = { x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, stuck: false };
  for (let i = 0; i < 60; i++) stepDynamite(d, 1 / 30, []);
  assert.equal(d.stuck, true); assert.ok(d.y >= 0 && d.y < 0.5);
  const w = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: -14, stuck: false };
  for (let i = 0; i < 30; i++) stepDynamite(w, 1 / 30, [{ min: [-5, 0, -3], max: [5, 4, -2] }]);
  assert.equal(w.stuck, true); assert.ok(w.z > -2);
});
