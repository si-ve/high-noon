import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from './helpers.js';
import { parseClientMessage } from '../shared/protocol.js';
import { surfaceNormal, streakText } from '../public/js/logic.js';
import { timeOfDay } from '../shared/hours.js';

test('a chosen hat and bandana travel with the player; nonsense is ignored', () => {
  const m = parseClientMessage(JSON.stringify({ t: 'join', name: 'x', look: { hat: 2, scarf: 4 } }));
  assert.deepEqual(m.look, { hat: 2, scarf: 4 });
  for (const look of [{ hat: 9, scarf: 0 }, { hat: -1 }, 'red', null]) assert.equal('look' in parseClientMessage(JSON.stringify({ t: 'join', name: 'x', look })), false);
  const g = newGame(); const a = g.addPlayer('A', undefined, { hat: 2, scarf: 4 }).player, b = g.addPlayer('B').player;
  const seen = g.snapshotFor(b.id).players.find(p => p.id === a.id); assert.deepEqual([seen.hat, seen.scarf], [2, 4]);
});
test('a bullet hole lies flat on the surface that was hit', () => {
  const boxes = [{ min: [0, 0, 0], max: [2, 3, 1], kind: 'building' }];
  assert.deepEqual(surfaceNormal([0, 1, 0.5], boxes), [-1, 0, 0]); assert.deepEqual(surfaceNormal([1, 1, 1], boxes), [0, 0, 1]);
  assert.deepEqual(surfaceNormal([5, 0, 5], boxes), [0, 1, 0], 'the ground'); assert.equal(surfaceNormal([5, 2, 5], boxes), null, 'thin air');
});
test('kill streaks get a shout', () => {
  assert.equal(streakText(1), ''); assert.ok(streakText(2)); assert.ok(streakText(3)); assert.notEqual(streakText(2), streakText(3)); assert.ok(streakText(9));
});
test('the time of day moves on every round and the lobby is bright', () => {
  assert.equal(timeOfDay(0), 'noon'); assert.deepEqual([1, 2, 3, 4, 5].map(timeOfDay), ['morning', 'noon', 'sunset', 'dusk', 'morning']);
});
