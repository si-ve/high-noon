import { LOSS_BASE, LOSS_MAX, LOSS_STEP, MAX_MONEY, WIN_REWARD } from '../shared/constants.js';
import { WEAPONS, BUYABLE, ITEMS } from '../shared/weapons.js';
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
  const item = ITEMS[itemId];
  if (item) {                            // carried one at a time, apart from the weapons
    if (p[itemId] > 0) return { ok: false, reason: 'already-owned' };
    if (!free && p.money < item.price) return { ok: false, reason: 'no-money' };
    if (!free) p.money -= item.price; p[itemId] = 1;
    return { ok: true };
  }
  const w = WEAPONS[itemId];
  const owned = w.kind === 'throw' ? (p.weapons[itemId]?.count ?? 0) >= w.maxCarry : !!p.weapons[itemId];
  if (owned) return { ok: false, reason: 'already-owned' };
  if (!free && Object.keys(p.weapons).some(o => o !== itemId && WEAPONS[o].slot === w.slot)) return { ok: false, reason: 'slot-taken' };
  if (!free && p.money < w.price) return { ok: false, reason: 'no-money' };
  if (!free) p.money -= w.price;
  giveWeapon(p, itemId);
  return { ok: true };
}
