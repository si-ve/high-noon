// A map from above, as numbers: what to draw, what can be seen from a point, where people died. Pure; mapview.js draws it.
import { EYE_HEIGHT, WALK_SPEED } from '../../shared/constants.js';
import { rayWorld } from '../../shared/raycast.js';

const OVERHEAD = 1.8;                                       // what starts higher than this has room to walk under it
// Every box, the lowest first: `high` is 'low' (to shoot over), 'mid' (taller than a person's eyes) or 'full', `over` hangs above heads.
export const blocks = map => map.boxes.map(b => ({ x: b.min[0], z: b.min[2], w: b.max[0] - b.min[0], d: b.max[2] - b.min[2], top: b.max[1], kind: b.kind, over: b.min[1] > OVERHEAD, high: b.max[1] < EYE_HEIGHT ? 'low' : b.max[1] < 3 ? 'mid' : 'full' })).sort((a, b) => a.over - b.over || a.top - b.top);

const covers = (b, x, z) => x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2];
// How high somebody stands who is put here: on the ground where there is room, or else on top of what stands there.
export const floorAt = (map, x, z) => map.boxes.reduce((top, b) => (covers(b, x, z) && b.min[1] <= OVERHEAD && b.max[1] > top ? b.max[1] : top), 0);

// `from`: how high the floor is where somebody stands. Everybody looked at stands on the ground.
export function sees(map, [x, z], [tx, tz], { from = 0 } = {}) {
  const d = [tx - x, from ? -from : 0, tz - z], dist = Math.hypot(...d); if (dist < 1e-6) return true;
  return rayWorld([x, from + EYE_HEIGHT, z], d.map(v => v / dist), map.boxes, dist) >= dist - 1e-6;
}
// How far the look goes at eye height, all the way round: a ring of [x, z].
export function seenFrom(map, [x, z], { rays = 720, from = 0 } = {}) {
  const { minX, maxX, minZ, maxZ } = map.size, ring = [];
  for (let i = 0; i < rays; i++) {
    const a = i * 2 * Math.PI / rays, dx = Math.cos(a), dz = Math.sin(a);
    const edge = Math.min(dx > 0 ? (maxX - x) / dx : dx < 0 ? (minX - x) / dx : Infinity, dz > 0 ? (maxZ - z) / dz : dz < 0 ? (minZ - z) / dz : Infinity);
    const t = rayWorld([x, from + EYE_HEIGHT, z], [dx, 0, dz], map.boxes, Math.max(0, edge));
    ring.push([x + dx * t, z + dz * t]);
  }
  return ring;
}
export const walkSeconds = metres => metres / WALK_SPEED;

// Deaths in squares of `cell` metres, the worst square first.
export function heat(deaths, size, cell = 2, spot = d => d.at) {
  const found = new Map(); let total = 0;
  for (const d of deaths) {
    const at = spot(d); if (!at || at[0] < size.minX || at[0] > size.maxX || at[2] < size.minZ || at[2] > size.maxZ) continue;
    const x = Math.floor(at[0] / cell) * cell, z = Math.floor(at[2] / cell) * cell, key = `${x},${z}`;
    if (!found.has(key)) found.set(key, { x, z, n: 0, deaths: [] });
    const c = found.get(key); c.n++; c.deaths.push(d); total++;
  }
  const cells = [...found.values()].sort((a, b) => b.n - a.n);
  return { cells, max: cells[0]?.n ?? 0, total, cell };
}
export const inkFor = (n, max, steps) => (max <= 1 ? steps - 1 : Math.min(steps - 1, Math.floor((n - 1) / (max - 1) * steps)));
export function countBy(list, what) {
  const n = new Map(); for (const d of list) n.set(what(d), (n.get(what(d)) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
}
// How wide the plan is drawn, in pixels: beside the table (360 px) and no higher than the window. A page that opens may not have a size yet.
export const planWidth = (room, tall, { minX, maxX, minZ, maxZ }) => Math.max(200, Math.min(room - 360, Math.max(420, tall - 140) * (maxX - minX) / (maxZ - minZ)));
