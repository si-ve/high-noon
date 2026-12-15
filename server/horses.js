// Horses to ride (map.horses). E next to a free horse mounts it: the rider is faster, sits higher and jumps further.
// E again gets off and leaves the horse where it stands. A new round puts every horse back at its post.
import { DEFUSE_RANGE, HORSE_REACH, HORSE_SEAT, HORSE_TRAMPLE, PHASE_RULES, PLAYER_HEIGHT } from '../shared/constants.js';
import { movePlayer } from '../shared/physics.js';
import { overlapsAny, playerAabb } from '../shared/physics.js';
import { mountHooked } from './combos.js';
import { inDuel } from './duel.js';

export const createHorses = map => (map.horses ?? []).map(({ x, z, yaw = 0 }) => ({ x, y: 0, z, yaw, by: null }));
export const horseOf = (game, p) => game.horses.find(h => h.by === p.id) ?? null;

// E means something else here: planting in the ring or defusing the bundle comes first.
function busy(game, p) {
  const b = game.bomb, site = game.map.site;
  if (b.state === 'carried' && b.carrier === p.id && site && Math.hypot(p.x - site.x, p.z - site.z) <= site.radius) return true;
  return b.state === 'planted' && p.team === 'lawmen' && Math.hypot(p.x - b.x, p.z - b.z) <= DEFUSE_RANGE;
}
function free(game, h) {
  const p = game.players.get(h.by);
  if (p) p.riding = p.gallop = false;
  h.by = null;
}
export function toggleHorse(game, p) {
  const mine = horseOf(game, p);
  if (mine) { if (p.onGround) free(game, mine); return; }
  if (!PHASE_RULES[game.phase].move || inDuel(game, p) || !p.onGround || busy(game, p)) return;
  const h = game.horses.find(o => o.by === null && Math.hypot(p.x - o.x, p.z - o.z) <= HORSE_REACH && Math.abs(p.y - o.y) < 0.8);
  if (!h) return;
  const a = playerAabb(h.x, h.y + 0.01, h.z);
  if (overlapsAny(a.min, [a.max[0], h.y + PLAYER_HEIGHT + HORSE_SEAT, a.max[2]], game.map.boxes)) return;   // no room to sit up there
  if (mountHooked(game, p, h)) return;                                                          // thrown off
  h.by = p.id; h.yaw = p.yaw;
  Object.assign(p, { x: h.x, y: h.y, z: h.z, vx: 0, vy: 0, vz: 0, riding: true, gallop: h.fastFor === p.id, sneaking: false, fanning: false, drinkUntil: 0 });
}
// A horse stops bullets like a crate (its body, not the gaps between its legs). A rider's own horse is not in their way.
export function horseBoxes(game, shooter) {
  return game.horses.filter(h => h.by === null || h.by !== shooter?.id).map(h => {
    const along = Math.abs(Math.cos(h.yaw)), across = Math.abs(Math.sin(h.yaw)), hx = 0.3 * along + 1.0 * across, hz = 1.0 * along + 0.3 * across;
    return { min: [h.x - hx, h.y + 0.55, h.z - hz], max: [h.x + hx, h.y + 1.5, h.z + hz], kind: 'horse' };
  });
}
// A rider who keeps pushing at something only their height stops them at (a doorway) gets off by themselves.
// Call before and after the rider's move with the state from before it.
export function ducksOff(game, p, before, keys, yaw, dt) {
  const pushing = keys.f || keys.b || keys.l || keys.r;
  if (!p.riding || !pushing || Math.hypot(p.vx, p.vz) > 0.5) { p.blocked = 0; return; }
  const walker = { ...before, riding: false }; movePlayer(walker, keys, yaw, dt, game.map.boxes);
  if (Math.hypot(walker.vx, walker.vz) < 2) { p.blocked = 0; return; }               // a wall: nobody gets through here
  if ((p.blocked = (p.blocked ?? 0) + 1) >= 6 && p.onGround) { const h = horseOf(game, p); if (h) free(game, h); p.blocked = 0; }
}
export function tickHorses(game) {
  for (const h of game.horses) {
    if (h.by === null) continue;
    const p = game.players.get(h.by);                // dead, gone, roped or put somewhere else: the horse stays behind
    if (!p || !p.alive || !p.riding || p.roped || inDuel(game, p)) { free(game, h); continue; }
    h.x = p.x; h.z = p.z; h.yaw = p.yaw;
    if (Math.hypot(p.vx, p.vz) > 7 && PHASE_RULES[game.phase].fire) {               // at a gallop: whoever stands in the way goes down
      for (const q of game.players.values()) {
        if (!q.alive || q.team === p.team || q.riding || game.time < (q.trampledUntil ?? 0) || Math.hypot(q.x - p.x, q.z - p.z) > 1.1 || Math.abs(q.y - p.y) > 1.5) continue;
        q.trampledUntil = game.time + 1.5;
        game.applyDamage(p, q, HORSE_TRAMPLE, false, 'horse');
      }
    }
    if (p.onGround) h.y = p.y;                       // a horse left in mid-air stands where it last touched the ground
  }
}
export const horsesView = game => game.horses.map(h => ({ x: h.x, y: h.y, z: h.z, yaw: h.yaw, by: h.by }));
