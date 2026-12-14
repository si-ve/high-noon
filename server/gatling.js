// Gatling guns on the roofs (map.gatlings). E mans one: the gunner stands behind it, fires very fast and has to let it
// cool when the magazine is through. E leaves it again.
import { PHASE_RULES } from '../shared/constants.js';
import { GATLING } from '../shared/weapons.js';
import { inDuel } from './duel.js';

const REACH = 1.6;

export const createGatlings = map => (map.gatlings ?? []).map(({ x, y, z }) => ({ x, y, z, by: null, rounds: GATLING.mag, coolUntil: 0 }));
export const gatlingOf = (game, p) => game.gatlings.find(g => g.by === p.id) ?? null;

export function toggleGatling(game, p) {
  const mine = gatlingOf(game, p);
  if (mine) { mine.by = null; return; }
  if (!PHASE_RULES[game.phase].move || inDuel(game, p)) return;
  const gun = game.gatlings.find(g => g.by === null && Math.hypot(p.x - g.x, p.z - g.z) <= REACH && Math.abs(p.y - g.y) < 0.6);
  if (!gun) return;
  gun.by = p.id;
  Object.assign(p, { x: gun.x, y: gun.y, z: gun.z, vx: 0, vy: 0, vz: 0, fanning: false, drinkUntil: 0, reloadUntil: 0 });
}
export function tickGatlings(game) {
  for (const g of game.gatlings) {
    if (g.rounds <= 0 && game.time >= g.coolUntil) g.rounds = GATLING.mag;
    if (g.by === null) continue;
    const p = game.players.get(g.by);              // dead, gone, dragged off or respawned elsewhere: the gun is free
    if (!p || !p.alive || p.roped || Math.hypot(p.x - g.x, p.z - g.z) > 0.6 || Math.abs(p.y - g.y) > 0.6) g.by = null;
  }
}
export const gatlingView = game => game.gatlings.map(g => ({ by: g.by, cooling: g.rounds <= 0 }));
