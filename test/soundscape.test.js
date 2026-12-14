import { test } from 'node:test'; import assert from 'node:assert/strict';
import { announce, locate, lowHealth, materialAt, nearMiss } from '../public/js/soundscape.js';
import { MAP } from '../shared/map.js';

test('a sound on the right comes from the right, one behind is muffled', () => {
  // yaw 0 looks toward -z, so +x is to the right
  assert.ok(locate(0, [0, 0, 0], [10, 0, 0]).pan > 0.7); assert.ok(locate(0, [0, 0, 0], [-10, 0, 0]).pan < -0.7);
  assert.equal(locate(0, [0, 0, 0], [0, 0, -10]).behind, 0); assert.ok(locate(0, [0, 0, 0], [0, 0, 10]).behind > 0.9);
  assert.ok(locate(Math.PI, [0, 0, 0], [10, 0, 0]).pan < -0.7, 'turning round swaps the sides');
  assert.deepEqual(locate(1, [3, 0, 3], [3, 0, 3]), { pan: 0, behind: 0, distance: 0 });
});
test('a bullet that passes close by is heard, on the side it passed', () => {
  const head = [0, 1.6, 0];
  assert.ok(nearMiss([-10, 1.6, -0.8], [10, 1.6, -0.8], head), 'passes 0.8 m in front');
  assert.equal(nearMiss([-10, 1.6, -5], [10, 1.6, -5], head), null, 'too far');
  assert.equal(nearMiss([0, 1.6, -20], [0, 1.6, -8], head), null, 'stopped before reaching me');
  assert.deepEqual(nearMiss([-10, 1.6, -0.8], [10, 1.6, -0.8], head).point.map(Math.round), [0, 2, -1]);
});
test('impacts sound like what was hit', () => {
  const on = box => [(box.min[0] + box.max[0]) / 2, box.max[1], (box.min[2] + box.max[2]) / 2];
  assert.equal(materialAt([12, 0, 0.5], MAP.boxes), 'sand');
  assert.equal(materialAt(on(MAP.boxes.find(b => b.kind === 'cover')), MAP.boxes), 'wood');
  assert.equal(materialAt(on(MAP.boxes.find(b => b.kind === 'keg')), MAP.boxes), 'metal');
  assert.equal(materialAt([1, 30, 1], MAP.boxes), null, 'open sky');
});
test('the announcer calls the big moments only', () => {
  const view = { team: 'outlaws', teams: new Map([[1, 'outlaws'], [2, 'outlaws'], [3, 'lawmen'], [4, 'lawmen']]), alive: new Set([1, 2, 3, 4]), myId: 1, phase: 'live' };
  assert.equal(announce({ type: 'planted' }, view), 'Dynamite planted!');
  assert.equal(announce({ type: 'defused' }, view), 'Dynamite defused!');
  assert.equal(announce({ type: 'roundWon', team: 'lawmen' }, view), 'Lawmen win the round');
  assert.equal(announce({ type: 'matchWon', team: 'outlaws' }, view), 'The Outlaws take the town!');
  assert.equal(announce({ type: 'shot' }, view), null);
  assert.equal(announce({ type: 'kill', victim: 2 }, { ...view, alive: new Set([1, 3, 4]) }), 'You are the last one standing');
  assert.equal(announce({ type: 'kill', victim: 4 }, { ...view, alive: new Set([1, 2, 3]) }), 'One lawman left');
  assert.equal(announce({ type: 'kill', victim: 4 }, { ...view, alive: new Set([1, 2, 3]), phase: 'lobby' }), null);
});
test('the heart beats only when badly hurt, faster the worse it is', () => {
  assert.equal(lowHealth(100, true), 0); assert.equal(lowHealth(35, true), 0); assert.equal(lowHealth(20, false), 0, 'not when dead');
  assert.ok(lowHealth(30, true) > 0); assert.ok(lowHealth(5, true) > lowHealth(30, true)); assert.ok(lowHealth(1, true) <= 1);
});
