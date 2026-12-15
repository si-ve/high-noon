import { HEADSHOT_MULTIPLIER } from '../shared/constants.js';
import { viewDir } from '../shared/physics.js';
import { rayAabb, rayPlayer, rayWorld } from '../shared/raycast.js';
export { stepThrown as stepDynamite } from '../shared/throwing.js';

export function spreadDir(yaw, pitch, spread, rng) {
  return viewDir(yaw + (rng() * 2 - 1) * spread, pitch + (rng() * 2 - 1) * spread);
}

// Buckshot spreads its punch too: full up to `near`, down to FAR_SHARE of it at `far` and beyond.
const FAR_SHARE = 0.25;
export const punch = (weapon, distance) => {
  if (!weapon.falloff) return 1;
  const [near, far] = weapon.falloff;
  return 1 - (1 - FAR_SHARE) * Math.max(0, Math.min(1, (distance - near) / (far - near)));
};

export function fireHitscan({ origin, yaw, pitch, weapon, shooter, players, boxes, rng, extraSpread = 0 }) {
  const perTarget = new Map(), ends = [];
  const pellets = weapon.pellets ?? 1, spread = (weapon.spread ?? 0) + extraSpread;
  // Bullets go through thin wood (at half strength); a blade does not.
  const solid = weapon.kind === 'melee' ? boxes : boxes.filter(b => !b.thin);
  for (let i = 0; i < pellets; i++) {
    const dir = spread > 0 ? spreadDir(yaw, pitch, spread, rng) : viewDir(yaw, pitch);
    let best = rayWorld(origin, dir, solid, weapon.range), hit = null;
    for (const p of players) {
      if (!p.alive || p.id === shooter.id || p.team === shooter.team) continue;
      const h = rayPlayer(origin, dir, p);
      if (h && h.t < best) { best = h.t; hit = { p, h }; }
    }
    ends.push([origin[0] + dir[0] * best, origin[1] + dir[1] * best, origin[2] + dir[2] * best]);
    if (hit) {
      const through = solid !== boxes && boxes.some(b => b.thin && rayAabb(origin, dir, b.min, b.max) < best);
      const dmg = weapon.damage * (hit.h.headshot ? weapon.headshot ?? HEADSHOT_MULTIPLIER : 1) * (through ? 0.5 : 1) * punch(weapon, best);
      const e = perTarget.get(hit.p.id) ?? { targetId: hit.p.id, damage: 0, headshot: false };
      e.damage += dmg; e.headshot ||= hit.h.headshot; perTarget.set(hit.p.id, e);
    }
  }
  return { hits: [...perTarget.values()], ends };
}

export function fireMelee(args) {
  return fireHitscan({ ...args, extraSpread: 0, weapon: { ...args.weapon, pellets: 1, spread: 0 } });
}

export function explosionDamage(pos, weapon, players, throwerTeam) {
  const out = [];
  for (const p of players) {
    if (!p.alive || p.team === throwerTeam) continue;
    const d = Math.hypot(p.x - pos[0], p.y + 0.9 - pos[1], p.z - pos[2]);
    const dmg = Math.round(weapon.damage * (1 - d / weapon.radius));
    if (dmg > 0) out.push({ targetId: p.id, damage: dmg });
  }
  return out;
}
