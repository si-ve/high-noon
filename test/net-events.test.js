import { test } from 'node:test'; import assert from 'node:assert/strict';
import { carryEvents, MAX_QUEUED_EVENTS } from '../server/net.js';

test('events wait for a backed-up connection and go with its next snapshot, in order', () => {
  const s = {};
  assert.deepEqual(carryEvents(s, [{ type: 'a' }], false), [{ type: 'a' }]);
  assert.equal(carryEvents(s, [{ type: 'kill' }], true), null);
  assert.equal(carryEvents(s, [{ type: 'roundWon' }], true), null);
  assert.deepEqual(carryEvents(s, [{ type: 'c' }], false).map(e => e.type), ['kill', 'roundWon', 'c']);
  assert.deepEqual(carryEvents(s, [{ type: 'd' }], false).map(e => e.type), ['d'], 'what was sent is not sent twice');
});

test('a connection that stays backed up keeps only the newest events', () => {
  const s = {};
  for (let i = 0; i < MAX_QUEUED_EVENTS + 50; i++) carryEvents(s, [{ type: 'e', i }], true);
  const sent = carryEvents(s, [], false);
  assert.equal(sent.length, MAX_QUEUED_EVENTS);
  assert.equal(sent.at(-1).i, MAX_QUEUED_EVENTS + 49);
});

test('the events array of the tick is never changed for the other connections', () => {
  const ev = [{ type: 'x' }], s = {};
  carryEvents(s, ev, true); carryEvents(s, [{ type: 'y' }], true);
  assert.deepEqual(ev, [{ type: 'x' }]);
});

test('sending one tick to everybody builds the shared part once and still tells each viewer their own dynamite', async () => {
  const { newGame } = await import('./helpers.js');
  const g = newGame(), a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  let inside;
  g.sendToAll(() => { inside = [g.snapshotFor(a.id), g.snapshotFor(b.id), g.spectatorSnapshot()]; });
  assert.equal(inside[0].players, inside[1].players, 'built once');
  assert.equal(inside[1].players, inside[2].players);
  assert.notEqual(inside[0].me.id, inside[1].me.id);
  g.players.get(a.id).x = 3.5;
  const after = g.snapshotFor(a.id);
  assert.notEqual(after.players, inside[0].players, 'outside of the send nothing is kept');
  assert.equal(after.players.find(p => p.id === a.id).x, 3.5);
  assert.equal(g.sharedSnapshot, null);
});
