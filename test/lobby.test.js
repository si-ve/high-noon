import { test } from 'node:test'; import assert from 'node:assert/strict';
import { sanitizeName, uniqueName, pickTeam, canSwitch, isFull } from '../server/lobby.js';
test('sanitizeName trims, strips markup chars, caps length, defaults', () => {
  assert.equal(sanitizeName('  Wyatt  '), 'Wyatt'); assert.equal(sanitizeName('<b>Doc</b>'), 'bDocb');
  assert.equal(sanitizeName(''), 'Cowboy'); assert.equal(sanitizeName(null), 'Cowboy');
  assert.equal(sanitizeName('x'.repeat(40)).length, 16); assert.equal(sanitizeName('Jürgen Ölmann'), 'Jürgen Ölmann');
  assert.equal(sanitizeName('a    b'), 'a b'); assert.equal(sanitizeName(12345), 'Cowboy');
});
test('uniqueName appends counters', () => {
  assert.equal(uniqueName('Doc', []), 'Doc');
  assert.equal(uniqueName('Doc', ['Doc']), 'Doc (2)');
  assert.equal(uniqueName('Doc', ['Doc', 'Doc (2)']), 'Doc (3)');
  const r = uniqueName('x'.repeat(16), ['x'.repeat(16)]); assert.ok(r.length <= 16); assert.ok(r.endsWith(' (2)'));
});
test('pickTeam balances, tie → outlaws', () => {
  assert.equal(pickTeam({ outlaws: 0, lawmen: 0 }), 'outlaws');
  assert.equal(pickTeam({ outlaws: 1, lawmen: 0 }), 'lawmen');
  assert.equal(pickTeam({ outlaws: 2, lawmen: 3 }), 'outlaws');
});
test('canSwitch only if balance stays within 1', () => {
  assert.equal(canSwitch({ outlaws: 2, lawmen: 1 }, 'outlaws', 'lawmen'), true);
  assert.equal(canSwitch({ outlaws: 1, lawmen: 2 }, 'outlaws', 'lawmen'), false);
  assert.equal(canSwitch({ outlaws: 2, lawmen: 1 }, 'outlaws', 'outlaws'), false);
});
test('isFull at 16', () => { assert.equal(isFull(15), false); assert.equal(isFull(16), true); });
