import { test } from 'node:test'; import assert from 'node:assert/strict';
import { nextSlot, hitAngle, musicFor, awardText, roundText } from '../public/js/logic.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !≈ ${b}`);

test('nextSlot cycles only owned weapons, both directions', () => {
  const w = { knife: {}, revolver: {}, dynamite: {} };      // slots 3, 2, 4
  assert.equal(nextSlot(w, 'revolver', 1), 3); assert.equal(nextSlot(w, 'dynamite', 1), 2); assert.equal(nextSlot(w, 'revolver', -1), 4);
});
test('hitAngle: 0 = from the front, +PI/2 = from the right, PI = behind', () => {
  const me = { x: 0, z: 0 };
  near(hitAngle(0, me, [0, 1, -5]), 0); near(hitAngle(0, me, [5, 1, 0]), Math.PI / 2); near(hitAngle(0, me, [-5, 1, 0]), -Math.PI / 2);
  near(Math.abs(hitAngle(0, me, [0, 1, 5])), Math.PI);
  near(hitAngle(-Math.PI / 2, me, [5, 1, 0]), 0);           // looking +X, shot from +X
});
test('musicFor: menu/lobby cowboys, buy time and round end desert, silent in the fight, match result', () => {
  assert.equal(musicFor('menu'), 'cowboys'); assert.equal(musicFor('lobby'), 'cowboys');
  assert.equal(musicFor('freeze'), 'desert'); assert.equal(musicFor('roundEnd'), 'desert'); assert.equal(musicFor('live'), null);
  assert.equal(musicFor('matchEnd', true), 'cowboys'); assert.equal(musicFor('matchEnd', false), 'failure');
});
test('award and round lines read like sentences', () => {
  assert.equal(awardText({ title: 'Gunslinger', name: 'Ann', value: 1, unit: 'kill' }), 'Gunslinger: Ann — 1 kill');
  assert.equal(awardText({ title: 'Powder monkey', name: 'Ben', value: 2, unit: 'keg kill' }), 'Powder monkey: Ben — 2 keg kills');
  assert.equal(roundText('timeout', 'lawmen'), 'Lawmen win the round! (time ran out)');
});
