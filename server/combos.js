// Hidden cigarette combos: every trigger, limit and number lives here. Each fires once per player per match.
import { CALM_EVERY } from '../shared/constants.js';
import { inWater } from '../shared/physics.js';

export const LIT_TIME = 6;          // "smoking" means this long after lighting up
const LAST_SMOKE_CALM = 12, FLASH_TIME = 2, COUGH_AT = 3;

const live = game => game.phase === 'live' || game.phase === 'roundEnd';      // not in the warm-up, not in buy time
const rivals = team => (team === 'outlaws' ? 'lawmen' : 'outlaws');
const others = (game, p) => [...game.players.values()].filter(q => q !== p);

// ---- once a match ----
export const canFire = (game, p, combo) => live(game) && !p.used.has(combo);
export function tell(game, p, combo) { game.events.push({ type: 'combo', combo, onlyId: p.id }); }     // a pop-up, nothing used up
export function fire(game, p, combo) {
  if (!canFire(game, p, combo)) return false;
  p.used.add(combo); tell(game, p, combo); return true;
}

// ---- what lasts no longer than a round ----
export function resetRound(p) { Object.assign(p, { litUntil: 0, smokes: 0, wet: false, shortFuse: false, peace: null, boozeUntil: 0, gallop: false }); }
export function resetCombos(game) { game.startCount = { outlaws: 0, lawmen: 0 }; }
export function armCombos(game) {          // at the start of the fight
  resetCombos(game);
  for (const p of game.players.values()) if (p.alive) game.startCount[p.team]++;
}

// ---- lighting up ----
export const puff = (game, p) => game.events.push({ type: 'puff', id: p.id, only: rivals(p.team) });     // the other side sees it, but hears nothing

// Lighting up in the creek: true if this cigarette got wet (no steady hand, and the next one fizzles).
export function soaked(game, p) {
  if (p.riding || p.y >= 0.3 || !inWater(game.map.boxes.water, p.x, p.z) || !fire(game, p, 'soggy')) return false;
  p.wet = true; return true;
}
export function fizzle(game, p) {
  if (!p.wet) return false;
  p.wet = false; tell(game, p, 'soggy'); return true;
}

function lastSmoke(game, p) {
  if (game.startCount[p.team] < 2 || others(game, p).some(q => q.team === p.team && q.alive) || !fire(game, p, 'lastSmoke')) return;
  p.calmUntil = game.time + LAST_SMOKE_CALM; p.nextCalmAt = game.time + CALM_EVERY;
  game.events.push({ type: 'flash', seconds: FLASH_TIME, onlyId: p.id });
}
function smokersCough(game, p) {
  if (p.smokes === COUGH_AT && fire(game, p, 'smokersCough')) game.events.push({ type: 'cough', id: p.id });
}

// Every combo that starts with the player's own cigarette.
export function lightUp(game, p) {
  if (!live(game)) return;
  p.litUntil = game.time + LIT_TIME; p.smokes++;
  lastSmoke(game, p);
  smokersCough(game, p);
}
