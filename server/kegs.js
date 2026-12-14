// Powder kegs: solid barrels that blow up when shot or caught in another blast. They are restored every round.
import { KEG_DAMAGE, KEG_RADIUS } from '../shared/constants.js';

export const kegBoxes = map => map.boxes.filter(b => b.kind === 'keg');
const centre = b => [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2);
const touches = (b, p) => [0, 1, 2].every(i => p[i] >= b.min[i] - 0.02 && p[i] <= b.max[i] + 0.02);

// A bullet that stopped on a keg's surface sets it off.
export function shootKegs(game, shooter, ends) {
  kegBoxes(game.map).forEach((box, i) => { if (ends.some(end => touches(box, end))) blowKeg(game, i, shooter); });
}
// Any blast at `pos` takes nearby kegs with it.
export function blastKegs(game, pos, radius, by) {
  kegBoxes(game.map).forEach((box, i) => { const c = centre(box); if (Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]) <= radius) blowKeg(game, i, by); });
}
export function blowKeg(game, i, by) {
  if (game.blownKegs.has(i)) return;
  game.blownKegs.add(i); game.kegsBackAt = game.time + 10;     // only the lobby warm-up restores them mid-phase
  const pos = centre(kegBoxes(game.map)[i]);
  game.events.push({ type: 'keg', i, pos });
  for (const p of [...game.players.values()]) {
    if (!p.alive) continue;
    const damage = Math.round(KEG_DAMAGE * (1 - Math.hypot(p.x - pos[0], p.y + 0.9 - pos[1], p.z - pos[2]) / KEG_RADIUS));
    if (damage <= 0) continue;
    // Only hits on the other side count for whoever set it off.
    game.applyDamage(by && by.team !== p.team ? by : null, p, damage, false, 'keg', pos);
  }
  blastKegs(game, pos, KEG_RADIUS, by);
}
