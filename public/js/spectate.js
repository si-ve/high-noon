// Pure helpers: which player a dead player watches, and where the big screen's camera goes.
import { rayWorld } from '../../shared/raycast.js';

function candidates(players, myTeam, localId) {
  const alive = players.filter(p => p.alive && p.id !== localId).sort((a, b) => a.id - b.id);
  const mates = alive.filter(p => p.team === myTeam);
  return mates.length ? mates : alive;
}
export function chooseSpectateTarget(players, myTeam, localId, preferredId) {
  if (preferredId != null && preferredId !== localId && players.some(p => p.id === preferredId && p.alive)) return preferredId;
  return candidates(players, myTeam, localId)[0]?.id ?? null;
}
export function nextTarget(players, myTeam, localId, currentId) {
  const c = candidates(players, myTeam, localId);
  if (!c.length) return null;
  const i = c.findIndex(p => p.id === currentId);
  return c[(i + 1) % c.length].id;
}
// Where the big screen's camera is: on an oval over the edge of the map, looking at its middle. Out on a larger map, farther away and higher.
export function orbit({ minX, maxX, minZ, maxZ }, angle) {
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, dx = Math.cos(angle) * (maxX - minX) * 0.3375, dz = Math.sin(angle) * (maxZ - minZ) / 3;
  const y = 17 * Math.max(1, Math.min(2, (maxX - minX) / 80));
  return { x: cx + dx, y, z: cz + dz, yaw: Math.atan2(dx, dz), pitch: -Math.atan2(y - 1, Math.hypot(dx, dz)) };
}
// ---- the big screen follows the action ----
const CHEST = 1.3, AROUND = 16, MARGIN = 1;                 // metres; directions tried; how far inside the edge of the map
const TILTS = [0.42, 0.7, 1.05, 1.35];                      // how steeply it looks down: the flattest view that is clear
const seen = (from, to, boxes) => {
  const d = [0, 1, 2].map(i => to[i] - from[i]), len = Math.hypot(...d);
  return rayWorld(from, d.map(v => v / len), boxes, len) >= len - 1e-6;
};
// A camera close to one spot, or beside two people, from where nothing stands in the way. Null if there is no such place.
export function viewOf(points, boxes, size) {
  const n = points.length, mid = [0, 1, 2].map(i => points.reduce((sum, p) => sum + p[i], 0) / n);
  const [a, b] = [points[0], points[n - 1]], apart = Math.hypot(b[0] - a[0], b[2] - a[2]), far = Math.max(9, apart * 0.75 + 5);
  const aside = apart > 0.5 ? Math.atan2(b[2] - a[2], b[0] - a[0]) + Math.PI / 2 : 0;        // square to the line between the two
  for (const tilt of TILTS) for (let k = 0; k < AROUND; k++) {
    const angle = aside + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2 * Math.PI / AROUND, dx = Math.cos(angle) * Math.cos(tilt) * far, dz = Math.sin(angle) * Math.cos(tilt) * far;
    const x = mid[0] + dx, y = mid[1] + 1 + Math.sin(tilt) * far, z = mid[2] + dz;
    if (x < size.minX + MARGIN || x > size.maxX - MARGIN || z < size.minZ + MARGIN || z > size.maxZ - MARGIN) continue;
    if (points.every(p => seen([p[0], p[1] + CHEST, p[2]], [x, y, z], boxes))) return { x, y, z, yaw: Math.atan2(dx, dz), pitch: -tilt };
  }
  return null;
}
const RANK = { orbit: 0, bomb: 1, kill: 2, pair: 3 };
const HOLD = 4, AT_LEAST = 2.5, NEWS = 1.5, TOGETHER = 14;   // seconds a kill is shown; between two cuts; a kill stays news; metres to show the shooter too
// Decides what the room sees: a duel or showdown first, then a fresh kill, then the planted dynamite, else the round over the town.
export function createDirector() {
  let now = { kind: 'orbit', since: -Infinity }, news = null;
  const spot = p => [p.x, p.y, p.z];
  return {
    kill(victim, killer, time) { news = { points: killer && Math.hypot(killer[0] - victim[0], killer[2] - victim[2]) < TOGETHER ? [victim, killer] : [victim], time }; },
    view(time, { phase, players, pair, bomb, boxes, size, angle }) {
      const two = pair?.map(id => players.find(p => p.id === id && p.alive)), playing = phase === 'live' || phase === 'roundEnd';
      const wanted = [];
      if (two?.length === 2 && two.every(Boolean)) wanted.push({ kind: 'pair', points: two.map(spot) });
      if (playing && news && time - news.time <= NEWS) wanted.push({ kind: 'kill', points: news.points, until: time + HOLD, news });
      if (now.kind === 'kill' && playing && time < now.until) wanted.push(now);
      if (phase === 'live' && bomb?.state === 'planted') wanted.push({ kind: 'bomb', points: [spot(bomb)] });
      if (now.kind !== 'orbit' && !wanted.some(w => w.kind === now.kind)) now = { kind: 'orbit', since: time - AT_LEAST };        // what it showed is over
      for (const w of wanted) {
        if (w === now || w.kind === now.kind && w.kind !== 'kill') break;                       // it is showing the most important thing
        if (time - now.since < AT_LEAST && RANK[w.kind] <= RANK[now.kind]) continue;
        const from = viewOf(w.points, boxes, size); if (w.news) news = null;
        if (from) { now = { ...w, since: time, from }; break; }
      }
      return now.kind === 'orbit' ? { ...orbit(size, angle), shot: 'orbit' } : { ...now.from, shot: now.kind };
    },
  };
}
