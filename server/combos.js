// Hidden cigarette combos: every trigger, limit and number lives here. Each fires once per player per match.
import { CALM_EVERY, MAX_HP } from '../shared/constants.js';
import { inWater, yawToward } from '../shared/physics.js';

export const LIT_TIME = 6;          // "smoking" means this long after lighting up
const LAST_SMOKE_CALM = 12, FLASH_TIME = 2, COUGH_AT = 3;
const LIGHT_REACH = 2.5, LIGHT_HEAL = 15;
const PEACE_REACH = 4, PEACE_ANGLE = Math.PI / 6, PEACE_TIME = 6;
const MATCH_WINDOW = 5, REVEAL_TIME = 3;

const live = game => game.phase === 'live' || game.phase === 'roundEnd';      // not in the warm-up, not in buy time
const rivals = team => (team === 'outlaws' ? 'lawmen' : 'outlaws');
const others = (game, p) => [...game.players.values()].filter(q => q !== p);
const smoking = (game, q) => q.alive && q.litUntil > game.time;
const near = (a, b, reach) => Math.hypot(a.x - b.x, a.z - b.z) <= reach && Math.abs(a.y - b.y) < 1.5;
// How far (in radians) p is looking past a spot.
function offAim(p, at) { const d = yawToward(p.x, p.z, at.x, at.z) - p.yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }

// ---- once a match ----
export const canFire = (game, p, combo) => live(game) && !p.used.has(combo);
export function tell(game, p, combo) { game.events.push({ type: 'combo', combo, onlyId: p.id }); }     // a pop-up, nothing used up
export function fire(game, p, combo) {
  if (!canFire(game, p, combo)) return false;
  p.used.add(combo); tell(game, p, combo); return true;
}

// ---- what lasts no longer than a round ----
export function resetRound(p) { Object.assign(p, { litUntil: 0, smokes: 0, wet: false, shortFuse: false, peace: null, boozeUntil: 0, gallop: false }); }
export function resetCombos(game) { game.startCount = { outlaws: 0, lawmen: 0 }; game.lights = []; }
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

function gotALight(game, p) {
  const mate = others(game, p).find(q => q.team === p.team && smoking(game, q) && near(p, q, LIGHT_REACH));
  if (!mate) return;
  for (const q of [p, mate]) if (fire(game, q, 'gotALight')) q.hp = Math.min(MAX_HP, q.hp + LIGHT_HEAL);     // each gets it once
}
// Peace Pipe binds two, so both have to have it still.
function peacePipe(game, p) {
  if (!canFire(game, p, 'peacePipe')) return;
  const q = others(game, p).find(o => o.team !== p.team && smoking(game, o) && canFire(game, o, 'peacePipe') && near(p, o, PEACE_REACH) && offAim(p, o) <= PEACE_ANGLE && offAim(o, p) <= PEACE_ANGLE);
  if (!q) return;
  for (const [x, y] of [[p, q], [q, p]]) { fire(game, x, 'peacePipe'); x.peace = { id: y.id, until: game.time + PEACE_TIME }; }
}
export const atPeace = (game, p, q) => p.peace?.id === q.id && p.peace.until > game.time;
function threeOnAMatch(game, p) {
  const before = new Set(game.lights.filter(l => l.team === p.team && game.time - l.at <= MATCH_WINDOW).map(l => l.id));
  game.lights.push({ id: p.id, team: p.team, at: game.time });
  if (before.size === 2 && !before.has(p.id) && fire(game, p, 'threeOnAMatch')) game.events.push({ type: 'reveal', id: p.id, seconds: REVEAL_TIME, only: rivals(p.team) });
}

// Every combo that starts with the player's own cigarette.
export function lightUp(game, p) {
  if (!live(game)) return;
  p.litUntil = game.time + LIT_TIME; p.smokes++;
  lastSmoke(game, p);
  smokersCough(game, p);
  gotALight(game, p);
  peacePipe(game, p);
  threeOnAMatch(game, p);
}
