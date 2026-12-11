import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createPlayer, resetLoadout, refillAmmo, giveWeapon, switchToSlot, startReload, finishReload, consumeAmmo } from '../server/player.js';
const P = () => { const p = createPlayer(1, 'A', 'outlaws'); resetLoadout(p); return p; };
test('resetLoadout gives knife + revolver 6/36, current revolver', () => {
  const p = P(); assert.deepEqual(Object.keys(p.weapons).sort(), ['knife', 'revolver']);
  assert.deepEqual(p.weapons.revolver, { mag: 6, reserve: 36 }); assert.equal(p.current, 'revolver');
});
test('giveWeapon rifle replaces shotgun (same slot) and selects it', () => {
  const p = P(); giveWeapon(p, 'shotgun'); assert.equal(p.current, 'shotgun');
  giveWeapon(p, 'rifle'); assert.equal(p.weapons.shotgun, undefined); assert.deepEqual(p.weapons.rifle, { mag: 8, reserve: 32 }); assert.equal(p.current, 'rifle');
});
test('switchToSlot ignores unowned slot, cancels reload', () => {
  const p = P(); assert.equal(switchToSlot(p, 1), false); assert.equal(p.current, 'revolver');
  p.weapons.revolver.mag = 2; startReload(p, 0); assert.ok(p.reloadUntil > 0);
  assert.equal(switchToSlot(p, 3), true); assert.equal(p.current, 'knife'); assert.equal(p.reloadUntil, 0);
});
test('reload: 2/36 → 6/32; reserve 3 with mag 0 → 3/0', () => {
  const p = P(); p.weapons.revolver.mag = 2;
  assert.equal(startReload(p, 10), true); finishReload(p, 11); assert.equal(p.weapons.revolver.mag, 2);
  finishReload(p, 12.2); assert.deepEqual(p.weapons.revolver, { mag: 6, reserve: 32 }); assert.equal(p.reloadUntil, 0);
  p.weapons.revolver = { mag: 0, reserve: 3 }; startReload(p, 0); finishReload(p, 5); assert.deepEqual(p.weapons.revolver, { mag: 3, reserve: 0 });
});
test('startReload false when mag full, reserve 0, or knife, or already reloading', () => {
  const p = P(); assert.equal(startReload(p, 0), false);
  p.weapons.revolver.mag = 1; p.weapons.revolver.reserve = 0; assert.equal(startReload(p, 0), false);
  p.weapons.revolver.reserve = 5; assert.equal(startReload(p, 0), true); assert.equal(startReload(p, 0.1), false);
  switchToSlot(p, 3); assert.equal(startReload(p, 0), false);
});
test('consumeAmmo', () => {
  const p = P(); assert.equal(consumeAmmo(p), true); assert.equal(p.weapons.revolver.mag, 5);
  p.weapons.revolver.mag = 0; assert.equal(consumeAmmo(p), false);
});
test('refillAmmo restores guns', () => {
  const p = P(); p.weapons.revolver = { mag: 1, reserve: 2 }; refillAmmo(p); assert.deepEqual(p.weapons.revolver, { mag: 6, reserve: 36 });
});
