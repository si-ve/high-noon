// What a thrown pot or a set trap leaves in the town: clouds of smoke, patches of fire and bear traps.
import { PHASE_RULES } from '../shared/constants.js';
import { floorUnder, trapSpot } from '../shared/throwing.js';
import { rayWorld } from '../shared/raycast.js';
import { WEAPONS } from '../shared/weapons.js';
import { inDuel } from './duel.js';
import { arena } from './modes.js';
import { fireOk, ignite, setAlight } from './blaze.js';

const WARMUP_LIFE = 20, ARENA_LIFE = 60;      // seconds a trap stays in the warm-up and in a match without rounds; else until the next round

export function clearHazards(game) { game.clouds.length = 0; game.traps.length = 0; }

export function openCloud(game, thrown, weapon) {
  if (weapon.effect === 'fire') { ignite(game, [thrown.x, thrown.y, thrown.z], game.players.get(thrown.owner) ?? { id: thrown.owner, team: thrown.team }, weapon.radius, weapon); return; }     // on wood it spreads (server/blaze.js)
  const y = floorUnder(thrown.x, thrown.y, thrown.z, game.boxes);
  const cloud = { id: thrown.id, kind: weapon.effect, x: thrown.x, y, z: thrown.z, r: weapon.radius, until: game.time + weapon.duration, nextBurnAt: game.time, owner: thrown.owner, team: thrown.team };
  game.clouds.push(cloud);
  game.events.push({ type: 'cloud', kind: cloud.kind, pos: [cloud.x, cloud.y, cloud.z] });
}
// Fire takes friend and foe alike, but not through a wall, and sets them alight. Only enemies count for whoever started it.
function burn(game, cloud) {
  const fire = WEAPONS.firebottle, from = [cloud.x, cloud.y + 0.5, cloud.z];
  const owner = game.players.get(cloud.owner) ?? null;
  for (const p of [...game.players.values()]) {
    if (!p.alive || Math.hypot(p.x - cloud.x, p.z - cloud.z) > cloud.r || Math.abs(p.y - cloud.y) > 2.2) continue;
    const to = [p.x - from[0], p.y + 0.9 - from[1], p.z - from[2]], far = Math.hypot(...to);
    if (far > 0.01 && rayWorld(from, to.map(v => v / far), game.boxes, far) < far - 0.01) continue;
    game.applyDamage(owner && owner.team !== p.team ? owner : null, p, fire.damage, false, 'firebottle', from);
    setAlight(game, p, owner);
  }
}
export function placeTrap(game, p, weapon) {
  if (!p.onGround) return false;
  const [x, y, z] = trapSpot(p, p.yaw, game.boxes);
  game.traps.push({ id: game.nextDynId++, x, y, z, owner: p.id, team: p.team, until: game.phase === 'lobby' ? game.time + WARMUP_LIFE : arena(game) ? game.time + ARENA_LIFE : Infinity });
  game.events.push({ type: 'trapSet', id: p.id, pos: [x, y, z] });
  return true;
}
function spring(game) {
  const trap = WEAPONS.beartrap;
  game.traps = game.traps.filter(t => {
    if (game.time >= t.until) return false;
    const p = [...game.players.values()].find(q => q.alive && q.team !== t.team && !inDuel(game, q) && Math.hypot(q.x - t.x, q.z - t.z) <= trap.radius && Math.abs(q.y - t.y) < 0.6);
    if (!p || !PHASE_RULES[game.phase].fire) return true;
    p.trappedUntil = game.time + trap.hold;
    game.events.push({ type: 'trapSprung', target: p.id, pos: [t.x, t.y, t.z] });
    game.applyDamage(game.players.get(t.owner) ?? null, p, trap.damage, false, 'beartrap', [t.x, t.y, t.z]);
    return false;
  });
}
export function tickHazards(game) {
  game.clouds = game.clouds.filter(c => game.time < c.until);
  for (const c of game.clouds) {
    if (c.kind !== 'fire' || !fireOk(game)) continue;                          // no burning in buy time or a showdown's countdown
    if (game.time >= c.nextBurnAt) { c.nextBurnAt = game.time + WEAPONS.firebottle.every; burn(game, c); }
  }
  spring(game);
}
// Does a line from `a` to `b` go through smoke? Bots cannot see through it.
export function smoked(game, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  return game.clouds.some(c => {
    if (c.kind !== 'smoke') return false;
    const m = [c.x, c.y + 1.2, c.z], t = len2 ? Math.max(0, Math.min(1, ((m[0] - a[0]) * d[0] + (m[1] - a[1]) * d[1] + (m[2] - a[2]) * d[2]) / len2)) : 0;
    return Math.hypot(a[0] + d[0] * t - m[0], a[1] + d[1] * t - m[1], a[2] + d[2] * t - m[2]) < c.r * 0.85;
  });
}
// A fire on wood grows: how it does is told once (shared/fire.js), not its size every tick.
export const cloudsView = game => game.clouds.map(c => ({ id: c.id, kind: c.kind, x: c.x, y: c.y, z: c.z, r: c.r0 ?? c.r, ...(c.wood && { to: c.grow, born: c.born }) }));
// An enemy's trap has to be looked for: it is only told to who is close by, a little sooner to who sneaks. The big screen, which
// everybody in the room can read, shows none.
export const TRAP_SEEN = 4, TRAP_SEEN_SNEAKING = 8;
export function trapsView(game, viewer) {
  const near = !viewer?.alive ? 0 : viewer.sneaking ? TRAP_SEEN_SNEAKING : TRAP_SEEN;
  return game.traps.filter(t => viewer && viewer.id !== null && (t.team === viewer.team || (Math.hypot(t.x - viewer.x, t.z - viewer.z) <= near && Math.abs(t.y - viewer.y) < 3)))
    .map(({ id, x, y, z, team }) => ({ id, x, y, z, team }));
}
