// Lobby warm-up: the dead are back at once, at a random open spot, preferably not right next to anybody.
import { navFor } from './navmap.js';

const APART = 8, TRIES = 30;

// Returns [x, y, z], or undefined (= team spawn) if no open spot was found.
export function randomSpot(game, self) {
  const nav = navFor(game.map), { minX, maxX, minZ, maxZ } = game.map.size;
  const others = [...game.players.values()].filter(q => q !== self && q.alive);
  let best, room = -1;
  for (let i = 0; i < TRIES && room < APART; i++) {
    const x = minX + game.rng() * (maxX - minX), z = minZ + game.rng() * (maxZ - minZ);
    const rails = game.map.train;
    if (!nav.walkable(x, z) || (rails && Math.abs(z - rails.z) < rails.halfWidth + 0.5)) continue;
    const free = Math.min(APART, ...others.map(q => Math.hypot(q.x - x, q.z - z)));
    if (free > room) { best = [x, 0, z]; room = free; }
  }
  return best;
}
