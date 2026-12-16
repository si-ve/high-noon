// Measures a map against the guidelines in docs/map-design-guidelines.md: how far it is to walk, how many ways lead into a
// site, how long the straight lines of sight are. Used by test/map-rules.test.js and tools/map-report.js.
import { navFor } from '../server/navmap.js';
import { EYE_HEIGHT } from '../shared/constants.js';
import { rayWorld } from '../shared/raycast.js';

// Metres to walk from [x, z] to [x, z] (the nav grid's way, corners cut where it is clear); Infinity if cut off.
export function walkLength(map, from, to) {
  const way = navFor(map).path(from, to);
  if (!way) return Infinity;
  let d = 0, at = from;
  for (const p of way) { d += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; }
  return d;
}

// How many ways lead into a site: rays from its middle at chest height, counted as separate gaps in the walls at `radius` metres.
export function openings(map, site, radius = 10, step = 5) {
  // What stands inside the ring is furniture, not a wall: only what lies (even partly) beyond it can close a way in.
  const inside = bx => [bx.min[0], bx.max[0]].every(x => [bx.min[2], bx.max[2]].every(z => Math.hypot(x - site.x, z - site.z) < site.radius + 1));
  const walls = map.boxes.filter(bx => !inside(bx));
  const n = Math.round(360 / step), open = [];
  for (let i = 0; i < n; i++) {
    const a = i * step * Math.PI / 180, d = [Math.cos(a), 0, Math.sin(a)];
    open.push(rayWorld([site.x, 1.0, site.z], d, walls, radius) >= radius);
  }
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (!open[i] || open[(i + n - 1) % n]) continue;               // not the start of a gap
    let width = 0; while (open[(i + width) % n] && width < n) width++;
    if (width >= 2) count++;                                       // a gap of at least two rays is a way in, a single ray is a crack
  }
  return count;
}

// The longest straight line of sight from any standing point, at eye height. Lines along the railway (within `rails.halfWidth + 3` of
// it, within 6 degrees of its direction) are counted apart: the train makes them deadly, the guidelines allow one.
export function longestLine(map, { cap = 120, gridStep = 2, dirs = 72 } = {}) {
  const nav = navFor(map), { minX, maxX, minZ, maxZ } = map.size, rails = map.train;
  let max = 0, at = null, railsMax = 0, total = 0, long = 0;
  for (let x = minX + 1; x < maxX; x += gridStep) for (let z = minZ + 1; z < maxZ; z += gridStep) {
    if (!nav.walkable(x, z)) continue;
    for (let k = 0; k < dirs; k++) {
      const a = k * 2 * Math.PI / dirs, d = [Math.cos(a), 0, Math.sin(a)];
      const t = rayWorld([x, EYE_HEIGHT, z], d, map.boxes, cap);
      const alongRails = rails && Math.abs(z - rails.z) < rails.halfWidth + 3 && Math.abs(Math.sin(a)) < Math.sin(6 * Math.PI / 180);
      if (alongRails) { if (t > railsMax) railsMax = t; continue; }
      total++; if (t > 32) long++;
      if (t > max) { max = t; at = [x, z, Math.round(a * 180 / Math.PI)]; }
    }
  }
  return { max, at, rails: railsMax, longShare: total ? long / total : 0 };
}

export function seesEachOther(map, a, b) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return rayWorld([a[0], EYE_HEIGHT, a[1]], [(b[0] - a[0]) / d, 0, (b[1] - a[1]) / d], map.boxes, d) >= d - 1e-6;
}

export const spawnCentre = (map, team) => {
  const list = map.spawns[team];
  return [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[2], 0) / list.length];
};

// The train's timing, in seconds after the head leaves the rock (dir +1: from the west end, dir -1: from the east). `lanes` are the places a player
// might want to cross or hide: where the head arrives (`from`), where the tail leaves (`to`), `shut` = how long a point is blocked, and `fromLamp`: how long after the
// lamp went red the lane is clear again. `crossGap`: how far ahead of the head you must be to cross the rails on foot.
export function trainWindows(map, walk = 5.5, dir = 1) {
  const line = map.train, { length, halfWidth, speed = 14, span = [map.size.minX, map.size.maxX], timetable: plan } = line;
  const mouth = span[0], at = x => (x - mouth) / speed;
  const lane = (name, x, site) => { const reached = at(dir > 0 ? x : -x); return { name, x, site: !!site, from: reached, to: reached + length / speed, fromLamp: (plan?.lamp ?? 0) + reached + length / speed }; };
  return {
    length, speed, shut: length / speed, pass: (span[1] - span[0] + length) / speed,
    lanes: [lane('Bank', map.sites[0].x, true), lane('Crossing', 0), lane('Depot', map.sites[1].x, true)].sort((p, q) => p.x - q.x),
    crossGap: (2 * halfWidth + 0.6) / walk * speed,
    passes: plan ? Math.floor((120 - plan.first) / plan.every) + 1 : 0,
  };
}
