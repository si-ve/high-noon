import { LOSS_BASE, LOSS_MAX, LOSS_STEP, MAX_MONEY, WIN_REWARD } from '../shared/constants.js';
import { WEAPONS, BUYABLE, ITEMS } from '../shared/weapons.js';
import { buyProblem } from '../shared/shop.js';
import { PHASE_RULES } from '../shared/constants.js';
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
  if (!free) p.money -= (WEAPONS[itemId] ?? ITEMS[itemId]).price;
  if (ITEMS[itemId]) p[itemId] = 1;                     // carried one at a time, apart from the weapons
  else giveWeapon(p, itemId);
  return { ok: true };
}
