// Burning Habit, part 3: fire. Three rules:
//  1. fire lights whatever burns: wood (shared/materials.js), powder (a keg hisses 3 s, then blows), people (4 s alight)
//  2. it spreads by itself, mostly with the wind: a patch on wood grows from 1.5 m to 3 m, burns 12 s, and every second has a
//     1 in 5 chance of starting another 2-3 m away (twice that downwind, never upwind); burnt wood stays charred for the round
//  3. water and a Smoke Pot's cloud put it out
// Patches are the fire clouds of server/hazards.js (kind 'fire'); each remembers who started it, and so does every patch that
// spreads from it. At most 24 burn at once. Nothing catches in buy time.
import { PHASE_RULES } from '../shared/constants.js';
import { holdFire } from './showdown.js';
import { fireRadius } from '../shared/fire.js';
import { burns } from '../shared/materials.js';
import { inWater } from '../shared/physics.js';
import { rayWorld } from '../shared/raycast.js';
import { floorUnder } from '../shared/throwing.js';
import { kegBoxes } from './kegs.js';

export const SMALL = 1.5, GROW_TO = 3, WOOD_TIME = 12, CAP = 24, CELL = 1.5;
export const SPREAD_EVERY = 1, SPREAD_ODDS = 0.2, SPREAD_MIN = 2, SPREAD_MAX = 3, CLIMB = 1.5;
export const BURN_TIME = 4, BURN_EVERY = 0.5, BURN_DAMAGE = 5, DRIP_EVERY = 1, KEG_FUSE = 3;
const WIND_TURN_ODDS = 0.5;

const woodOf = new WeakMap();
const wood = map => { if (!woodOf.has(map)) woodOf.set(map, map.boxes.filter(burns)); return woodOf.get(map); };
const fires = game => game.clouds.filter(c => c.kind === 'fire');
const cell = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const flatTo = (b, x, z) => Math.hypot(Math.max(b.min[0] - x, 0, x - b.max[0]), Math.max(b.min[2] - z, 0, z - b.max[2]));

// Does something that burns touch this spot: a wooden floor under it, or wood within `reach`?
export const woodNear = (game, /** @type {number[]} */ [x, y, z], reach = 1) => wood(game.map).some(b => y >= b.min[1] - 0.5 && y <= b.max[1] + 0.5 && flatTo(b, x, z) <= reach);
const wet = (game, /** @type {number[]} */ [x, y, z]) => y < 0.3 && inWater(game.boxes.water, x, z);
const insideCloud = (c, [x, y, z], pad = 0) => Math.hypot(x - c.x, z - c.z) <= c.r + pad && y > c.y - 2 && y < c.y + 6;
// Is a flame at this spot smothered by a Smoke Pot's cloud?
export const smothered = (game, pos) => game.clouds.some(c => c.kind === 'smoke' && insideCloud(c, pos));
const blaze = game => (game.blaze ??= { wind: 0, turnAt: Infinity, charred: new Set(), dripAt: new Map(), odds: SPREAD_ODDS });

// A new round (or a new map): fresh wood, a new wind that nobody is told, and maybe one turn of it later.
export function resetBlaze(game) {
  const b = blaze(game);
  b.charred.clear(); b.dripAt.clear(); b.odds = SPREAD_ODDS;
  b.wind = game.rng() * Math.PI * 2;
  b.turnAt = game.rng() < WIND_TURN_ODDS ? game.time + 20 + game.rng() * 70 : Infinity;
}
export const windOf = game => blaze(game).wind;
// Fire starts, spreads, bursts and hurts only while guns may fire: not in buy time, not in a showdown's countdown.
export const fireOk = game => PHASE_RULES[game.phase].fire && !holdFire(game);
// How much likelier a jump in direction `angle` is: 2 downwind, 1 across, 0 upwind.
export const windFactor = (game, angle) => Math.max(0, 1 + Math.cos(angle - blaze(game).wind));

// Fire at `pos` (any height: it settles on the floor). A spot on wood that has not burnt yet gets a patch that grows and
// spreads; elsewhere only a bottle burns (as before: its own radius and time). Returns the patch, or null.
export function ignite(game, /** @type {number[]} */ pos, by, radius = SMALL, bottle = null) {
  if (!fireOk(game) || fires(game).length >= CAP) return null;
  const at = [pos[0], floorUnder(pos[0], pos[1] + 0.3, pos[2], game.boxes), pos[2]];
  if (wet(game, at) || smothered(game, at)) return null;
  const b = blaze(game), key = cell(at[0], at[2]), onWood = woodNear(game, at) && !b.charred.has(key);
  if (!onWood && !bottle) return null;
  const c = { id: game.nextDynId++, kind: 'fire', x: at[0], y: at[1], z: at[2], r: radius, until: game.time + (onWood ? WOOD_TIME : bottle.duration), nextBurnAt: game.time, owner: by?.id ?? null, team: by?.team ?? null };
  if (onWood) { b.charred.add(key); Object.assign(c, { wood: true, r0: radius, grow: Math.max(radius, GROW_TO), born: game.time, nextSpread: game.time + SPREAD_EVERY }); }
  game.clouds.push(c);
  game.events.push({ type: 'cloud', kind: 'fire', pos: at });
  return c;
}
// A spot the fire may jump to from a patch, or null: no wall between, a floor under it not much higher or lower, wood there.
export function spotFor(game, from, angle, dist) {
  const dir = [Math.cos(angle), 0, Math.sin(angle)], eye = [from[0], from[1] + 0.5, from[2]];
  if (rayWorld(eye, dir, game.boxes, dist) < dist) return null;
  const x = from[0] + dir[0] * dist, z = from[2] + dir[2] * dist, y = floorUnder(x, from[1] + CLIMB, z, game.boxes);
  if (Math.abs(y - from[1]) > CLIMB || !woodNear(game, [x, y, z])) return null;
  return [x, y, z];
}
const fireNear = (game, /** @type {number[]} */ [x, , z], reach) => fires(game).some(c => Math.hypot(c.x - x, c.z - z) < reach);
export const fireAt = (game, [x, y, z], pad = 0) => fires(game).find(c => Math.hypot(x - c.x, z - c.z) <= c.r + pad && Math.abs(y - c.y) < 2) ?? null;

// A keg near a flame hisses for 3 s, then blows (server/combos.js keeps the fuses).
export function fuseKeg(game, i, by) {
  if (game.blownKegs.has(i) || game.kegFuses.some(f => f.i === i)) return;
  const k = kegBoxes(game.map)[i];
  game.kegFuses.push({ i, by: by?.id ?? null, at: game.time + KEG_FUSE });
  game.events.push({ type: 'hiss', pos: [(k.min[0] + k.max[0]) / 2, k.min[1], (k.min[2] + k.max[2]) / 2] });
}
export function setAlight(game, q, by) {
  if (!q.alive || wet(game, [q.x, q.y, q.z])) return;
  if (!(q.burnUntil > game.time)) q.nextBurnAt = game.time + BURN_EVERY;
  q.burnUntil = game.time + BURN_TIME; q.burnBy = by?.id ?? null;
}
const putOut = (game, q) => { q.burnUntil = 0; game.events.push({ type: 'steam', pos: [q.x, q.y, q.z] }); };

// Something hot lands at `pos`: a flicked butt, a dropped cigarette, careless ash. A keg hisses, a tipsy man catches, wood
// catches; anything else and it fizzles.
export function ember(game, pos, by) {
  const at = [pos[0], floorUnder(pos[0], pos[1] + 0.3, pos[2], game.boxes), pos[2]];
  const i = kegBoxes(game.map).findIndex((k, n) => !game.blownKegs.has(n) && flatTo(k, at[0], at[2]) <= 1 && Math.abs(k.min[1] - at[1]) < 1.5);
  if (i >= 0 && fireOk(game)) { fuseKeg(game, i, by); return; }
  const tipsy = [...game.players.values()].find(q => q.alive && q.tipsyUntil > game.time && Math.hypot(q.x - at[0], q.z - at[2]) <= 1 && Math.abs(q.y - at[1]) < 1.5);
  if (tipsy && fireOk(game)) { setAlight(game, tipsy, by); return; }
  if (!ignite(game, at, by)) game.events.push({ type: 'fizzle', pos: at });
}

export function tickBlaze(game) {
  const b = blaze(game), now = game.time;
  if (now >= b.turnAt) { b.wind = game.rng() * Math.PI * 2; b.turnAt = Infinity; }
  for (const s of game.clouds.filter(c => c.kind === 'smoke')) {             // a Smoke Pot smothers what burns under it
    game.clouds = game.clouds.filter(c => c.kind !== 'fire' || !insideCloud(s, [c.x, c.y, c.z], c.r * 0.5));
    for (const q of game.players.values()) if (q.burnUntil > now && insideCloud(s, [q.x, q.y, q.z])) putOut(game, q);
  }
  const kegs = kegBoxes(game.map);
  for (const c of fires(game)) {
    if (c.wood && c.r < c.grow) c.r = fireRadius({ r: c.r0, to: c.grow, born: c.born }, now);
    kegs.forEach((k, i) => { if (flatTo(k, c.x, c.z) <= c.r + 0.5 && Math.abs(k.min[1] - c.y) < 2 && fireOk(game)) fuseKeg(game, i, game.players.get(c.owner) ?? null); });
  }
  for (const c of fires(game)) {
    if (!c.wood || now < c.nextSpread) continue;
    c.nextSpread = now + SPREAD_EVERY;
    const angle = game.rng() * Math.PI * 2;
    if (game.rng() >= b.odds * windFactor(game, angle)) continue;
    const spot = spotFor(game, [c.x, c.y, c.z], angle, SPREAD_MIN + game.rng() * (SPREAD_MAX - SPREAD_MIN));
    if (spot && !fireNear(game, spot, CELL)) ignite(game, spot, game.players.get(c.owner) ?? (c.owner !== null ? { id: c.owner, team: c.team } : null));
  }
  for (const q of game.players.values()) {                                    // burning people: 5 every 0.5 s, and they carry the fire
    if (!(q.burnUntil > now)) continue;
    if (!q.alive) { q.burnUntil = 0; continue; }
    if (wet(game, [q.x, q.y, q.z])) { putOut(game, q); continue; }
    const by = game.players.get(q.burnBy) ?? null;
    if (now >= q.nextBurnAt) {
      q.nextBurnAt = now + BURN_EVERY;
      if (fireOk(game)) game.applyDamage(by && by.team !== q.team ? by : null, q, BURN_DAMAGE, false, 'fire', [q.x, q.y, q.z]);
      if (!q.alive) continue;
    }
    if (now >= (b.dripAt.get(q.id) ?? 0) && woodNear(game, [q.x, q.y, q.z]) && !fireAt(game, [q.x, q.y, q.z], -0.5)) {
      b.dripAt.set(q.id, now + DRIP_EVERY);
      ignite(game, [q.x, q.y, q.z], by ?? q);
    }
  }
}
