import { test } from 'node:test'; import assert from 'node:assert/strict';
import { advance, liveGame, place } from './helpers.js';
import { recordPositions, rewindLimit, rewound } from '../server/lagcomp.js';
import { MAX_REWIND } from '../shared/constants.js';
import { exactInput, packInput } from '../shared/input.js';
import { parseClientMessage } from '../shared/protocol.js';
import { createDecoder, createEncoder } from '../shared/wire.js';

test('a shot looks back no farther than the shooter’s own connection explains', () => {
  assert.ok(rewindLimit(4, 1) < 0.2, 'good Wi-Fi: ' + rewindLimit(4, 1)); assert.ok(rewindLimit(4, 1) >= 0.17, 'the drawing delay and a late packet are always allowed');
  assert.ok(rewindLimit(60, 5) > rewindLimit(4, 1)); assert.ok(rewindLimit(20, 40) > rewindLimit(20, 2), 'an uneven connection draws later'); assert.equal(rewindLimit(900, 0), MAX_REWIND); assert.equal(rewindLimit(null, 0), MAX_REWIND, 'not measured yet');
  const { game, a, b } = liveGame(); b.history = [];
  for (let i = 0; i < 30; i++) { b.x = i * 0.1; game.time += 1 / 30; recordPositions(game); }
  const x = limit => rewound(game, 0, limit).find(p => p.id === b.id).x; assert.ok(x(0.1) > x(0.3) + 0.5); assert.ok(a);
});
test('the limit of a player is used for the shots', () => {
  const { game, a, b } = liveGame(); place(a, 0, 0); place(b, 0, -10); a.spread = 0; advance(game, 0.4); place(b, 20, -10); advance(game, 0.2);
  a.viewTime = game.time - 0.28; a.rewindLimit = 0.1; a.pitch = -0.05; a.yaw = 0; a.nextFireAt = 0; game.tryFire(a); assert.equal(b.hp, 100, 'half a second ago is not what they can have seen');
  a.rewindLimit = undefined; a.nextFireAt = 0; a.viewTime = game.time - 0.28; game.tryFire(a); assert.ok(b.hp < 100);
});

const FULL = { seq: 4711, keys: { f: true, b: false, l: false, r: true, j: true, walk: false, c: true }, yaw: -1.234567891, pitch: 0.4567891234, fire: true, alt: false, aim: true, reload: false, slot: 3, use: true, drink: false, at: 123.456789 };
test('an input travels as a short row of numbers and arrives as it was', () => {
  const cmd = exactInput(FULL), raw = JSON.stringify(packInput(cmd));
  assert.deepEqual(parseClientMessage(raw), { t: 'input', ...cmd });
  assert.ok(raw.length < 45, raw); assert.ok(raw.length * 4 < JSON.stringify({ t: 'input', ...FULL }).length);
  const stick = exactInput({ ...FULL, keys: { ...FULL.keys, x: 0.123456, y: -0.98765 }, at: undefined }); const back = parseClientMessage(JSON.stringify(packInput(stick)));
  assert.deepEqual(back.keys, stick.keys); assert.equal('at' in back, false);
});
test('nonsense in the short form is refused like in the long one, and the long one still works', () => {
  for (const bad of ['[]', '[1]', '[1,2,"x",0]', '[-1,0,0,0]', '[1.5,0,0,0]', '[1,-1,0,0]', '[1,99999999999,0,0]', '[1,0,null,0]', '[[1],0,0,0]']) assert.equal(parseClientMessage(bad), null, bad);
  assert.equal(parseClientMessage('[1,0,99,99]').pitch, 1.5); assert.equal(parseClientMessage('[1,0,0,0,9]').slot, 0);
  assert.equal(parseClientMessage(JSON.stringify({ t: 'input', ...FULL })).seq, 4711);
});

test('what everybody gets alike is written once a tick, and each connection receives exactly what it did before', () => {
  const { game, a, b } = liveGame(); const names = [a, b], old = names.map(() => createEncoder()), now = names.map(() => createEncoder()), mine = names.map(() => createDecoder());
  for (let i = 0; i < 40; i++) {
    a.x += 0.13; if (i === 10) a.weapons.revolver.mag--; if (i === 20) b.alive = false;
    advance(game, 1 / 30); const ev = i % 7 ? [] : [{ type: 'throw', id: a.id }];
    game.sendToAll(shared => names.forEach((p, k) => {
      const snap = game.snapshotFor(p.id); snap.ev = ev; const text = now[k].text(snap, shared), plain = JSON.parse(JSON.stringify(old[k](snap)));
      assert.deepEqual(JSON.parse(text), plain); assert.equal(mine[k](JSON.parse(text)).me.hp, p.hp);
    }));
  }
});
test('sending does not copy the weapons, reading a snapshot for oneself does', () => {
  const { game, a } = liveGame(); assert.notEqual(game.snapshotFor(a.id).me.weapons.revolver, a.weapons.revolver);
  game.sendToAll(() => assert.equal(game.snapshotFor(a.id).me.weapons, a.weapons));
});
