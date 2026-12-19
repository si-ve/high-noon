import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDecoder, createEncoder } from '../shared/wire.js';
import { advance, cmd, newGame } from './helpers.js';

// 16 players in a running round, walking and looking around at awkward angles.
function fullGame() {
  const game = newGame({ freezeTime: 0.1, roundTime: 90, roundsToWin: 8 });
  const players = Array.from({ length: 16 }, (_, i) => game.addPlayer(`Player number ${i}`).player);
  game.startMatch(); advance(game, 0.2);
  let seq = 0;
  const step = () => {
    seq++;
    players.forEach((p, i) => game.queueInput(p.id, cmd(seq, { keys: { f: true, b: false, l: i % 2 === 0, r: false, j: false }, yaw: i * 0.4137 - 3, pitch: 0.1234567 })));
    advance(game, 1 / 30);
  };
  for (let i = 0; i < 20; i++) step();
  return { game, players, step };
}
const overTheWire = x => JSON.parse(JSON.stringify(x));
// Equal but for the rounding: positions to a centimetre, everything else to a thousandth.
function assertClose(actual, expected, path = 'snap') {
  if (typeof expected === 'number') { assert.ok(typeof actual === 'number' && Math.abs(actual - expected) <= 0.0051, `${path}: ${actual} != ${expected}`); return; }
  if (expected === null || typeof expected !== 'object') { assert.equal(actual, expected, path); return; }
  assert.ok(actual && typeof actual === 'object', `${path} is ${actual}`);
  for (const k of Object.keys({ ...expected, ...actual })) assertClose(actual[k] ?? null, expected[k] ?? null, `${path}.${k}`);
}

test('a snapshot comes out of the wire format as it went in', () => {
  const { game, players } = fullGame(), snap = game.snapshotFor(players[0].id);
  snap.ev = [];
  const out = createDecoder()(overTheWire(createEncoder()(snap)));
  assertClose(out, overTheWire(snap));
});

test('later snapshots carry only what changed, and still decode to the whole picture', () => {
  const { game, players, step } = fullGame(), id = players[0].id, encode = createEncoder(), decode = createDecoder();
  const first = overTheWire(encode({ ...game.snapshotFor(id), ev: [] }));
  decode(first);
  for (let i = 0; i < 5; i++) {
    step();
    const snap = { ...game.snapshotFor(id), ev: [] }, wire = overTheWire(encode(snap));
    for (const key of ['map', 'score', 'roundsToWin', 'horses', 'gatlings']) assert.ok(!(key in wire), `${key} sent again`);
    assert.ok(!('weapons' in (wire.me ?? {})), 'unchanged weapons sent again');
    assertClose(decode(wire), overTheWire(snap));
  }
});

test('something that goes away is cleared, not remembered', () => {
  const { game, players } = fullGame(), id = players[0].id, encode = createEncoder(), decode = createDecoder();
  const snap = () => ({ ...game.snapshotFor(id), ev: [] });
  const withExtras = snap();
  withExtras.duel = { a: 1, b: 2, drawn: true }; withExtras.me.gatling = { rounds: 40, cooling: false };
  decode(overTheWire(encode(withExtras)));
  const without = snap();
  without.duel = null; without.me.gatling = undefined;
  const out = decode(overTheWire(encode(without)));
  assert.equal(out.duel, null); assert.ok(!out.me.gatling);
});

test('the big screen gets no `me` and no `ack`, and events pass through', () => {
  const { game } = fullGame(), decode = createDecoder(), snap = game.spectatorSnapshot();
  snap.ev = [{ type: 'shot', from: [1.23456, 2, 3], weapon: 'rifle' }];
  const out = decode(overTheWire(createEncoder()(snap)));
  assert.ok(!('me' in out) && !('ack' in out));
  assert.equal(out.ev[0].type, 'shot'); assert.ok(Math.abs(out.ev[0].from[0] - 1.23456) < 0.001);
});

test('messages other than snapshots are left alone', () => {
  const roster = { t: 'roster', players: [] };
  assert.equal(createDecoder()(roster), roster);
});

test('a running 16-player snapshot stays under 1.2 KB', () => {
  const { game, players, step } = fullGame(), id = players[0].id, encode = createEncoder();
  encode({ ...game.snapshotFor(id), ev: [] });
  let largest = 0;
  for (let i = 0; i < 30; i++) { step(); largest = Math.max(largest, Buffer.byteLength(JSON.stringify(encode({ ...game.snapshotFor(id), ev: [] })))); }
  assert.ok(largest <= 1200, `${largest} bytes`);
});

test('a smoker and a burning man arrive as such: the cigarette in the mouth and the flames are seen by everybody', () => {
  const { game, players: [a, b] } = fullGame();
  a.smokeUntil = game.time + 5; b.burnUntil = game.time + 5;
  const out = createDecoder()(createEncoder()(game.publicSnapshot(a.id)));
  const pa = out.players.find(p => p.id === a.id), pb = out.players.find(p => p.id === b.id);
  assert.equal(pa.smoking, true); assert.equal(pb.burning, true);
  assert.ok(!pb.smoking && !pa.burning);
});
