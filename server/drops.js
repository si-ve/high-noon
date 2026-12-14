// Long guns stay where their owner fell. Walk over one to take it if you carry none; E swaps.
import { PHASE_RULES, PICKUP_RANGE } from '../shared/constants.js';

const LONG = ['rifle', 'shotgun'];
const WARMUP_LIFE = 20;          // seconds; during a match they stay until the next round

const carried = p => LONG.find(w => p.weapons[w]);
const near = (p, d) => Math.hypot(p.x - d.x, p.z - d.z) <= PICKUP_RANGE && Math.abs(p.y - d.y) < 1.5;

// Also called when somebody dies: their long gun (with the rounds in it) falls where they are.
export function dropGun(game, p) {
  const weapon = carried(p);
  if (!weapon) return;
  const id = game.nextDropId++, state = p.weapons[weapon];
  delete p.weapons[weapon];
  if (p.current === weapon) { p.current = 'revolver'; p.reloadUntil = 0; }
  game.drops.set(id, { id, weapon, state, x: p.x, y: p.y, z: p.z, until: game.phase === 'lobby' ? game.time + WARMUP_LIFE : Infinity });
}
function take(game, p, drop) {
  game.drops.delete(drop.id);
  p.weapons[drop.weapon] = drop.state; p.current = drop.weapon; p.reloadUntil = 0; p.drinkUntil = 0;
  game.events.push({ type: 'pickup', id: p.id, weapon: drop.weapon });
}
export function tickDrops(game) {
  for (const d of game.drops.values()) if (game.time >= d.until) game.drops.delete(d.id);
  for (const p of game.players.values()) {
    const pressed = p.using && !p.useHeld; p.useHeld = p.using;
    if (!p.alive || !game.drops.size || !PHASE_RULES[game.phase].move) continue;
    const drop = [...game.drops.values()].find(d => near(p, d));
    if (!drop) continue;
    if (!carried(p)) take(game, p, drop);
    else if (pressed) { dropGun(game, p); take(game, p, drop); }
  }
}
export const dropsView = game => [...game.drops.values()].map(({ id, weapon, x, y, z }) => ({ id, weapon, x, y, z }));
