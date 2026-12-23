// Burning Habit, part 1: the cigarette. Z lights up (0.8 s, the gun lowered), it burns 10 s with a steady hand, and after 3 s
// the next shot is a Dead Calm shot (server/habit.js). Z again flicks the butt. A hit of 20 or more knocks it out of the
// mouth, still burning. While it is lit, whiskey is a burning bottle (3 s, then it bursts in the hand); smoking while tipsy
// is fire breath. Lighting up also burns through a lasso, fuses a keg close by and shortens the fuse of the dynamite in hand.
import { DYING_HP, HORSE_REACH, KNOCK_AT, LIGHT_TIME, SMOKE_TIME } from '../shared/constants.js';
import { inWater, yawToward } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { launch } from '../shared/throwing.js';
import { WEAPONS } from '../shared/weapons.js';
import { ember, fireOk, fuseKeg, ignite, setAlight } from './blaze.js';
import { feedHorse, lightUp, puff } from './combos.js';
import { lit, out, pay } from './habit.js';
import { kegBoxes } from './kegs.js';

export const FLICK_SPEED = 9, MOLOTOV_TIME = 3, KEG_NEAR = 2;
export const BREATH_REACH = 3, BREATH_ANGLE = Math.PI / 4, BREATH_DAMAGE = 25, BREATH_SELF = 1 / 3;
export const SHORT_FUSE = Object.freeze({ fuse: 1.2, radius: 8 });
// A flicked butt flies like a thrown thing and goes off where it first touches something.
export const BUTT = Object.freeze({ id: 'butt', kind: 'throw', effect: 'ember', fuse: 3, onImpact: true, throwSpeed: FLICK_SPEED });

const offAim = (p, q) => { const d = yawToward(p.x, p.z, q.x, q.z) - p.yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
export const lighting = p => p.lightUntil > 0;

export function resetCigarette(p) { Object.assign(p, { lightUntil: 0, smokeUntil: 0, litAt: 0, molotovUntil: 0, calmShotUsed: false, shortFuse: false, burnUntil: 0, burnBy: null }); }

// Z (or the 🚬 button). Standing by a horse, the horse has it; in water it fizzles; lit, it is flicked.
export function press(game, p) {
  if (!p.alive || game.paused || lighting(p)) return;
  if (p.smokeUntil > game.time) { flick(game, p); return; }
  let horse = -1, best = HORSE_REACH;
  if (!p.riding) (game.horses ?? []).forEach((h, i) => { const d = Math.hypot(p.x - h.x, p.z - h.z); if (d <= best && Math.abs(p.y - h.y) < 0.8) { best = d; horse = i; } });
  if (horse >= 0) { game.events.push({ type: 'smoke', only: p.team, id: p.id, horse }); feedHorse(game, p, horse); return; }
  if (!p.riding && p.y < 0.3 && inWater(game.boxes.water, p.x, p.z)) { game.events.push({ type: 'fizzle', pos: [p.x, p.y + 1.5, p.z] }); return; }     // wet tobacco: no price, no habit
  p.lightUntil = game.time + LIGHT_TIME; p.fanning = false; p.reloadUntil = 0;
  game.events.push({ type: 'lighting', id: p.id });
}

// Lighting up is done: the price, the cigarette, and everything that begins with it.
export function lightNow(game, p) {
  p.lightUntil = 0;
  if (!pay(game, p)) return;
  p.smokeUntil = game.time + SMOKE_TIME; p.litAt = game.time;
  game.events.push({ type: 'smoke', only: p.team, id: p.id, ...(p.hp < DYING_HP && { low: true }) });     // near death: he says so
  puff(game, p);
  lit(game, p, ember);
  rules(game, p);
  if (p.tipsyUntil > game.time && fireOk(game)) breath(game, p);
  lightUp(game, p);
}
// What a flame does wherever it is lit, every time.
function rules(game, p) {
  if (p.roped) p.roped = null;                                  // the rope burns through
  if (!fireOk(game)) return;                                    // buy time, a showdown's countdown: nothing catches
  if (p.current === 'dynamite') p.shortFuse = true;
  kegBoxes(game.map).forEach((k, i) => {
    const c = [(k.min[0] + k.max[0]) / 2, k.min[1], (k.min[2] + k.max[2]) / 2];
    if (Math.hypot(p.x - c[0], p.z - c[2]) <= KEG_NEAR && Math.abs(p.y - c[1]) < 1.5) fuseKeg(game, i, p);
  });
}
// The throw after lighting up with dynamite in hand: what is different about the stick, or null.
export function takeShortFuse(p) {
  if (!p.shortFuse) return null;
  p.shortFuse = false; return SHORT_FUSE;
}

export function putOut(game, p) { p.smokeUntil = 0; out(game, p); }
export function flick(game, p) {
  putOut(game, p);
  const id = game.nextDynId++;
  game.dynamites.set(id, { id, kind: 'butt', owner: p.id, team: p.team, ...launch(game.eye(p), p.yaw, p.pitch, FLICK_SPEED), explodeAt: game.time + BUTT.fuse });
}

export function tickCigarettes(game) {
  for (const p of game.players.values()) {
    if (lighting(p) && (!p.alive || game.time >= p.lightUntil)) { if (p.alive) lightNow(game, p); else p.lightUntil = 0; }
    if (p.smokeUntil > 0 && game.time >= p.smokeUntil) putOut(game, p);
    if (p.molotovUntil > 0 && !fireOk(game)) cork(p);                                                         // the guns stop
    if (p.molotovUntil > 0 && game.time >= p.molotovUntil) burstBottle(game, p, p);
  }
}
// Somebody was hurt and lives (Game.applyDamage).
// Burning hurts every second; that neither drops a cigarette being lit nor knocks one out.
export const TICKS = new Set(['fire', 'firebottle']);
export function hit(game, p, damage, attacker, weaponId) {
  if (TICKS.has(weaponId)) return;
  if (lighting(p)) { p.lightUntil = 0; return; }                // it drops before it is lit: no price, no habit
  if (!attacker || attacker === p || damage < KNOCK_AT) return;
  if (p.molotovUntil > 0) burstBottle(game, p, attacker);
  if (p.smokeUntil > game.time) { putOut(game, p); ember(game, [p.x, p.y, p.z], p); }
}
// Somebody dies (before the rest of the death).
export function died(game, p) {
  p.lightUntil = 0;
  if (p.molotovUntil > 0) burstBottle(game, p, p);
  if (p.smokeUntil > game.time) { putOut(game, p); ember(game, [p.x, p.y, p.z], p); }
}

// ---- whiskey and fire ----
// The drink key while smoking: a burning bottle instead of a drink. True when the press is taken.
export function drinkPressed(game, p) {
  if (!(p.smokeUntil > game.time) || !fireOk(game)) return false;
  if (p.molotovUntil > 0 || !(p.whiskey > 0) || p.roped || p.drinkUntil > 0) return true;
  p.whiskey--; p.molotovUntil = game.time + MOLOTOV_TIME; p.fanning = false; p.reloadUntil = 0;
  game.events.push({ type: 'molotov', id: p.id });
  return true;
}
// The trigger with a burning bottle in hand: away with it (a fire bottle that spreads where it lands).
export function throwPressed(game, p) {
  if (!(p.molotovUntil > 0)) return false;
  p.molotovUntil = 0; p.nextFireAt = game.time + 1;
  const id = game.nextDynId++, w = WEAPONS.firebottle;
  game.dynamites.set(id, { id, kind: 'firebottle', owner: p.id, team: p.team, ...launch(game.eye(p), p.yaw, p.pitch, w.throwSpeed), explodeAt: game.time + w.fuse });
  game.events.push({ type: 'throw', id: p.id });
  return true;
}
// Corked again, for later: nothing bursts while the guns are silent.
export function cork(p) { if (p.molotovUntil > 0) { p.molotovUntil = 0; p.whiskey = (p.whiskey ?? 0) + 1; } }
export function burstBottle(game, p, by) {
  if (!fireOk(game)) return cork(p);
  p.molotovUntil = 0;
  ignite(game, [p.x, p.y, p.z], by, WEAPONS.firebottle.radius, WEAPONS.firebottle);
  setAlight(game, p, by);
}
// Lit up still tipsy: a gout of flame from the mouth. 25 and alight to everyone in front within 3 m, and one time in three
// the smoker catches fire too.
export function breath(game, p) {
  game.events.push({ type: 'flame', id: p.id });
  const eye = game.eye(p);
  for (const q of game.players.values()) {
    if (q === p || !q.alive || Math.hypot(p.x - q.x, p.z - q.z) > BREATH_REACH || Math.abs(p.y - q.y) > 1.5 || offAim(p, q) > BREATH_ANGLE) continue;
    const to = [q.x - eye[0], q.y + 1.1 - eye[1], q.z - eye[2]], far = Math.hypot(...to);
    if (rayWorld(eye, to.map(v => v / far), game.boxes, far) < far) continue;
    game.applyDamage(q.team !== p.team ? p : null, q, BREATH_DAMAGE, false, 'flame', eye);
    setAlight(game, q, p);
  }
  if (game.rng() < (game.breathSelfOdds ?? BREATH_SELF)) setAlight(game, p, p);
}
