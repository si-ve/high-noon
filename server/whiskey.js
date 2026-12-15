// Whiskey: a swig restores health, but takes both hands and leaves the view swaying.
import { DRINK_TIME, MAX_HP, TIPSY_TIME, WHISKEY_HEAL } from '../shared/constants.js';

export function resetDrink(p) { p.drinkUntil = 0; p.tipsyUntil = 0; }

export function startDrink(game, p) {
  if (!p.alive || p.drinkUntil > 0 || !(p.whiskey > 0) || p.hp >= MAX_HP) return false;
  p.drinkUntil = game.time + DRINK_TIME; p.fanning = false; p.reloadUntil = 0;
  game.events.push({ type: 'drink', id: p.id });
  return true;
}
export function finishDrink(game, p) {
  if (!(p.drinkUntil > 0) || game.time < p.drinkUntil) return;
  p.drinkUntil = 0; p.whiskey--; p.hp = Math.min(MAX_HP, p.hp + WHISKEY_HEAL); p.tipsyUntil = p.boozeUntil = game.time + TIPSY_TIME;
}
