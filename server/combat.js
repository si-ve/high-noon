import { GRAVITY, HEADSHOT_MULTIPLIER } from '../shared/constants.js';
import { viewDir } from '../shared/physics.js';
import { rayAabb, rayPlayer, rayWorld } from '../shared/raycast.js';

export function spreadDir(yaw, pitch, spread, rng) {
  return viewDir(yaw + (rng() * 2 - 1) * spread, pitch + (rng() * 2 - 1) * spread);
}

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
      const dmg = weapon.damage * (hit.h.headshot ? HEADSHOT_MULTIPLIER : 1) * (through ? 0.5 : 1);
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

const inside = (x, y, z, b) => x > b.min[0] && x < b.max[0] && y > b.min[1] && y < b.max[1] && z > b.min[2] && z < b.max[2];
export function stepDynamite(d, dt, boxes) {
  if (d.stuck) return;
  d.vy -= GRAVITY * dt;
  const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt, nz = d.z + d.vz * dt;
  if (ny < 0.05 || boxes.some(b => inside(nx, ny, nz, b))) {
    d.stuck = true; d.vx = d.vy = d.vz = 0; return;
  }
  d.x = nx; d.y = ny; d.z = nz;
}
