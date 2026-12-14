import { test } from 'node:test'; import assert from 'node:assert/strict';
import { WEAPONS, BUYABLE, weaponBySlot, ITEMS } from '../shared/weapons.js';
import { PHASE_RULES, TICK_DT } from '../shared/constants.js';
test('five MVP weapons', () => assert.deepEqual(Object.keys(WEAPONS).sort(), ['dynamite','knife','revolver','rifle','shotgun']));
test('starters are free, buyables cost money', () => {
  assert.equal(WEAPONS.revolver.price, 0); assert.equal(WEAPONS.knife.price, 0);
  assert.deepEqual(BUYABLE, ['rifle','shotgun','dynamite','whiskey','lasso']);
  assert.deepEqual(BUYABLE.map(id => (WEAPONS[id] ?? ITEMS[id]).price), [2700, 1800, 300, 300, 400]);
});
test('rifle and shotgun share slot 1', () => assert.equal(WEAPONS.rifle.slot, WEAPONS.shotgun.slot));
test('weaponBySlot picks the owned weapon in a slot', () => {
  assert.equal(weaponBySlot(1, ['knife','revolver','shotgun']), 'shotgun');
  assert.equal(weaponBySlot(1, ['knife','revolver']), null);
});
test('constants sanity', () => { assert.equal(TICK_DT, 1/30); assert.equal(PHASE_RULES.freeze.buy, true); assert.equal(PHASE_RULES.freeze.move, false); });
