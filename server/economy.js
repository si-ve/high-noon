import { LOSS_BASE, LOSS_MAX, LOSS_STEP, MAX_MONEY, PHASE_RULES, WIN_REWARD } from '../shared/constants.js';
import { WEAPONS, BUYABLE, ITEMS } from '../shared/weapons.js';
import { buyProblem } from '../shared/shop.js';
import { giveWeapon } from './player.js';

export const lossBonus = streak => Math.min(LOSS_BASE + LOSS_STEP * (Math.max(1, streak) - 1), LOSS_MAX);
export const roundPayout = (won, lossStreak) => (won ? WIN_REWARD : lossBonus(lossStreak));
export function addMoney(p, amount) { p.money = Math.max(0, Math.min(MAX_MONEY, p.money + amount)); return p.money; }
export function tryBuy(p, itemId, phase) {
  if (!BUYABLE.includes(itemId)) return { ok: false, reason: 'unknown-item' };
  if (!PHASE_RULES[phase]?.buy) return { ok: false, reason: 'not-buy-time' };
  if (!p.alive) return { ok: false, reason: 'not-alive' };
  const free = phase === 'lobby';       // warm-up: take what you like
  const carried = [...Object.keys(p.weapons), ...Object.keys(ITEMS).filter(id => p[id] > 0)];
  const reason = buyProblem(carried, p.money, itemId, free);
  if (reason) return { ok: false, reason };
  if (!free) {
    const { price } = WEAPONS[itemId] ?? ITEMS[itemId];
    p.money -= price; p.bought.push({ id: itemId, price });
  }
  if (ITEMS[itemId]) p[itemId] = 1;                     // carried one at a time, apart from the weapons
  else giveWeapon(p, itemId);
  return { ok: true };
}
// Back on the shelf for the full price, as long as it is still the buy time it was bought in. (`bought` is emptied each round.)
export function tryUndo(p, itemId, phase) {
  if (phase !== 'freeze') return { ok: false, reason: 'not-buy-time' };
  const i = p.bought.findIndex(b => b.id === itemId);
  if (!p.alive || i < 0 || !(ITEMS[itemId] ? p[itemId] > 0 : p.weapons[itemId])) return { ok: false, reason: 'not-bought-now' };
  const [{ price }] = p.bought.splice(i, 1);
  p.money += price;
  if (ITEMS[itemId]) p[itemId] = 0;
  else {
    const inHand = p.current === itemId; delete p.weapons[itemId];
    if (WEAPONS[itemId].slot === WEAPONS.revolver.slot) giveWeapon(p, 'revolver');        // it had made room
    if (inHand) p.current = Object.keys(p.weapons).find(id => WEAPONS[id].slot === 2) ?? 'knife';
  }
  return { ok: true };
}
