import { test } from 'node:test'; import assert from 'node:assert/strict';
import { parseClientMessage as P, MSG } from '../shared/protocol.js';
const j = o => JSON.stringify(o);
test('valid input round-trips with coercion', () => {
  const m = P(j({ t: 'input', seq: 5, keys: { f: true, b: 'yes', l: false, r: 1 }, yaw: 1, pitch: 0.2, fire: true, reload: false, slot: 2 }));
  assert.deepEqual(m, { t: 'input', seq: 5, keys: { f: true, b: false, l: false, r: false, j: false, walk: false, c: false }, yaw: 1, pitch: 0.2, fire: true, reload: false, slot: 2, use: false, drink: false, alt: false, aim: false });
});
test('join, buy, team parse', () => {
  assert.deepEqual(P(j({ t: 'join', name: 'Doc' })), { t: 'join', name: 'Doc' });
  assert.deepEqual(P(j({ t: 'buy', item: 'rifle' })), { t: 'buy', item: 'rifle' });
  assert.deepEqual(P(j({ t: 'team', team: 'lawmen' })), { t: 'team', team: 'lawmen' });
  assert.equal(MSG.SNAP, 'snap');
});
test('bad JSON, unknown type, oversize → null', () => {
  assert.equal(P('{nope'), null); assert.equal(P(j({ t: 'hack' })), null); assert.equal(P(j([1])), null); assert.equal(P('null'), null);
  assert.equal(P(j({ t: 'join', name: 'x'.repeat(3000) })), null);
});
test('non-finite yaw → null', () => {
  assert.equal(P('{"t":"input","seq":1,"yaw":1e999,"pitch":0}'), null);
  assert.equal(P(j({ t: 'input', seq: 1, yaw: 'a', pitch: 0 })), null);
});
test('pitch clamped, yaw wrapped', () => {
  const m = P(j({ t: 'input', seq: 1, yaw: 7, pitch: 3 }));
  assert.equal(m.pitch, 1.5); assert.ok(Math.abs(m.yaw - (7 - 2 * Math.PI)) < 1e-9);
});
test('bad buy item / team → null; missing keys → all false; slot 9 → 0', () => {
  assert.equal(P(j({ t: 'buy', item: 'cannon' })), null); assert.equal(P(j({ t: 'team', team: 'sheriffs' })), null);
  const m = P(j({ t: 'input', seq: 1, yaw: 0, pitch: 0, slot: 9 })); assert.equal(m.slot, 0); assert.equal(m.keys.f, false);
});
test('bad seq → null', () => { assert.equal(P(j({ t: 'input', seq: -1, yaw: 0, pitch: 0 })), null); assert.equal(P(j({ t: 'input', seq: 1.5, yaw: 0, pitch: 0 })), null); });
test('use and walk flags are coerced to booleans', () => {
  const m = P(j({ t: 'input', seq: 1, yaw: 0, pitch: 0, use: true, keys: { walk: true } })); assert.equal(m.use, true); assert.equal(m.keys.walk, true);
  assert.equal(P(j({ t: 'input', seq: 1, yaw: 0, pitch: 0, use: 'yes' })).use, false);
});
