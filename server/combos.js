// Hidden cigarette combos: every trigger, limit and number lives here. Each fires once per player per match.
// Burning Habit made rules of six more (Rope Burn, No Smoking!, Short Fuse, Soggy, Firewater, Smoker's Cough): what a flame
// always does is in server/cigarette.js, server/blaze.js and server/habit.js.
import { MAX_HP } from '../shared/constants.js';
import { yawToward } from '../shared/physics.js';
import { addMoney } from './economy.js';
import { blowKeg } from './kegs.js';
import { holdFire } from './showdown.js';

const LAST_SMOKE_CALM = 12, FLASH_TIME = 2;
const LIGHT_REACH = 2.5, LIGHT_HEAL = 15;
const PEACE_REACH = 4, PEACE_ANGLE = Math.PI / 6, PEACE_TIME = 6;
const MATCH_WINDOW = 5, REVEAL_TIME = 3;
const BOUNTY_BONUS = 200, STARE_SWAY = 4;
const HOOKED_AT = 2, BUCK_ODDS = 0.5, BUCK_DAMAGE = 10;

const live = game => game.phase === 'live' || game.phase === 'roundEnd';      // not in the warm-up, not in buy time
const rivals = team => (team === 'outlaws' ? 'lawmen' : 'outlaws');
const others = (game, p) => [...game.players.values()].filter(q => q !== p);
const smoking = (game, q) => q.alive && q.smokeUntil > game.time;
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
export function resetRound(p) { Object.assign(p, { peace: null, boozeUntil: 0, gallop: false }); }
export function resetCombos(game) { game.startCount = { outlaws: 0, lawmen: 0 }; game.lights = []; game.stares = []; game.kegFuses = []; }
export function armCombos(game) {          // at the start of the fight
  resetCombos(game);
  for (const p of game.players.values()) if (p.alive) game.startCount[p.team]++;
}

// An angry horse never kills.
export function singe(game, attacker, target, amount, weaponId) {
  const damage = Math.min(amount, target.hp - 1);
  if (damage > 0) game.applyDamage(attacker, target, damage, false, weaponId);
}

// ---- lighting up ----
export const puff = (game, p) => game.events.push({ type: 'puff', id: p.id, only: rivals(p.team) });     // the other side sees it, but hears nothing


function lastSmoke(game, p) {
  if (game.startCount[p.team] < 2 || others(game, p).some(q => q.team === p.team && q.alive) || !fire(game, p, 'lastSmoke')) return;
  p.calmUntil = game.time + LAST_SMOKE_CALM;
  game.events.push({ type: 'flash', seconds: FLASH_TIME, onlyId: p.id });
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
  const before = new Set(game.lights.filter(l => l.team === p.team && game.time - l.at <= MATCH_WINDOW && game.players.get(l.id)?.alive).map(l => l.id));
  game.lights.push({ id: p.id, team: p.team, at: game.time });
  if (before.size === 2 && !before.has(p.id) && fire(game, p, 'threeOnAMatch')) game.events.push({ type: 'reveal', id: p.id, seconds: REVEAL_TIME, only: rivals(p.team) });
}

function playingItCool(game, p) {
  if (p.wanted && fire(game, p, 'playingItCool')) p.bountyBonus = BOUNTY_BONUS;
}
// Call when a round is won: the Wanted who smoked and lived keep the extra.
export function payBounties(game) {
  for (const p of game.players.values()) {
    if (!p.alive || !p.bountyBonus) continue;
    addMoney(p, p.bountyBonus); p.bountyBonus = 0; game.rosterDirty = true;
  }
}
// Lighting up in the showdown countdown: from DRAW on somebody's view sways.
function stareDown(game, p) {
  if (!holdFire(game) || !game.showdown.ids.includes(p.id)) return;
  const rival = game.players.get(game.showdown.ids.find(id => id !== p.id));
  if (!rival || !fire(game, p, 'stareDown')) return;
  const target = game.rng() < 0.5 ? rival : p;
  if (target === rival) tell(game, rival, 'stareDown');
  game.stares.push({ id: target.id, at: game.showdown.until });
}
// The bundle blows: whoever just lit up and is not even looking walks away unhurt.
export const walksAway = (game, p, bomb) => smoking(game, p) && offAim(p, bomb) > Math.PI / 2 && fire(game, p, 'coolGuys');

export function tickCombos(game) {
  const due = game.kegFuses.filter(f => game.time >= f.at);
  game.kegFuses = game.kegFuses.filter(f => game.time < f.at);
  for (const f of due) blowKeg(game, f.i, game.players.get(f.by) ?? null);
  for (const s of game.stares.filter(x => game.time >= x.at)) {
    const p = game.players.get(s.id);
    if (p?.alive) p.tipsyUntil = game.time + STARE_SWAY;
  }
  game.stares = game.stares.filter(x => game.time < x.at);
}

// ---- cigarettes for the horse ----
export function feedHorse(game, p, i) {
  if (!live(game)) return;
  const h = game.horses[i];                  // the horses are new every round, and so is their habit
  h.fed = (h.fed ?? 0) + 1;
  if (h.fed === HOOKED_AT && fire(game, p, 'nicotineHorse')) h.hookedBy = p.id;
}
// Call when somebody gets on a horse: true if it throws them off instead.
export function mountHooked(game, p, h) {
  if (h.hookedBy !== p.id) return false;
  h.hookedBy = null; tell(game, p, 'nicotineHorse');
  if (game.rng() < BUCK_ODDS) { h.fastFor = p.id; return false; }
  singe(game, null, p, BUCK_DAMAGE, 'horse'); return true;
}

// Every combo that starts with the player's own cigarette (called once it is lit, server/cigarette.js).
export function lightUp(game, p) {
  if (!live(game)) return;
  lastSmoke(game, p);
  gotALight(game, p);
  peacePipe(game, p);
  threeOnAMatch(game, p);
  playingItCool(game, p);
  stareDown(game, p);
}
