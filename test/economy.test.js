import { test } from 'node:test'; import assert from 'node:assert/strict';
import { lossBonus, roundPayout, addMoney, tryBuy } from '../server/economy.js';
import { createPlayer, resetLoadout } from '../server/player.js';
const P = () => { const p = createPlayer(1, 'A', 'outlaws'); resetLoadout(p); p.alive = true; return p; };
test('lossBonus', () => { assert.deepEqual([1,2,3,5,9].map(lossBonus), [1400,1900,2400,3400,3400]); });
test('roundPayout', () => { assert.equal(roundPayout(true, 4), 3250); assert.equal(roundPayout(false, 2), 1900); });
test('addMoney caps and floors', () => { const p = P(); addMoney(p, 99999); assert.equal(p.money, 16000); addMoney(p, -99999); assert.equal(p.money, 0); });
test('tryBuy reasons in order', () => {
  const p = P();
  assert.deepEqual(tryBuy(p, 'cannon', 'freeze'), { ok: false, reason: 'unknown-item' });
  assert.deepEqual(tryBuy(p, 'rifle', 'live'), { ok: false, reason: 'not-buy-time' });
  p.alive = false; assert.deepEqual(tryBuy(p, 'rifle', 'freeze'), { ok: false, reason: 'not-alive' }); p.alive = true;
  p.money = 5000; assert.equal(tryBuy(p, 'rifle', 'freeze').ok, true);
  assert.deepEqual(tryBuy(p, 'rifle', 'freeze'), { ok: false, reason: 'already-owned' });
  const q = P(); assert.deepEqual(tryBuy(q, 'shotgun', 'freeze'), { ok: false, reason: 'no-money' });   // 800 < 1800, no primary carried
});
test('tryBuy dynamite: 800 → 500, count 1; second buy already-owned', () => {
  const p = P(); assert.equal(tryBuy(p, 'dynamite', 'freeze').ok, true);
  assert.equal(p.money, 500); assert.equal(p.weapons.dynamite.count, 1);
  assert.deepEqual(tryBuy(p, 'dynamite', 'freeze'), { ok: false, reason: 'already-owned' });
});
test('tryBuy refuses a second primary weapon and keeps the first (no silent swap)', () => {
  const p = P(); p.money = 5000; assert.equal(tryBuy(p, 'rifle', 'freeze').ok, true);
  assert.deepEqual(tryBuy(p, 'shotgun', 'freeze'), { ok: false, reason: 'slot-taken' });
  assert.ok(p.weapons.rifle); assert.equal(p.weapons.shotgun, undefined); assert.equal(p.money, 2300);
});
