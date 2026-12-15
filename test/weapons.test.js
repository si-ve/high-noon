import { test } from 'node:test'; import assert from 'node:assert/strict';
import { WEAPONS, weaponBySlot } from '../shared/weapons.js';
import { PHASE_RULES, TICK_DT } from '../shared/constants.js';
test('fifteen weapons', () => assert.deepEqual(Object.keys(WEAPONS).sort(), ['beartrap', 'bow', 'buffalo', 'carbine', 'colts', 'dynamite', 'evans', 'firebottle', 'knife', 'revolver', 'rifle', 'sawedoff', 'shotgun', 'smokepot', 'walker']));
test('starters are free, buyables cost money', () => {
  assert.equal(WEAPONS.revolver.price, 0); assert.equal(WEAPONS.knife.price, 0);
  for (const [id, w] of Object.entries(WEAPONS)) if (id !== 'revolver' && id !== 'knife') assert.ok(w.price > 0, id);
});
test('rifle and shotgun share slot 1', () => assert.equal(WEAPONS.rifle.slot, WEAPONS.shotgun.slot));
test('weaponBySlot picks the owned weapon in a slot', () => {
  assert.equal(weaponBySlot(1, ['knife','revolver','shotgun']), 'shotgun');
  assert.equal(weaponBySlot(1, ['knife','revolver']), null);
});
test('constants sanity', () => { assert.equal(TICK_DT, 1/30); assert.equal(PHASE_RULES.freeze.buy, true); assert.equal(PHASE_RULES.freeze.move, false); });

test('thrown things fly a quarter further than they did (a throw a little above level landed 7.3 m away)', async () => {
  const { predictThrow } = await import('../shared/throwing.js');
  for (const id of ['dynamite', 'smokepot', 'firebottle']) {
    const [x, , z] = predictThrow([0, 1.6, 0], 0, 0.2, WEAPONS[id], []).end;
    const metres = Math.hypot(x, z);
    assert.ok(metres > 7.3 * 1.22 && metres < 7.3 * 1.35, `${id} landed ${metres.toFixed(1)} m away`);
  }
});
