import { HEAD_BOTTOM, HEAD_HALF_WIDTH, HORSE_SEAT, LOW_DROP, PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from './constants.js';

export function rayAabb(o, d, min, max) {
  let tmin = 0, tmax = Infinity;
  for (let i = 0; i < 3; i++) {
    if (d[i] === 0) {
      if (o[i] < min[i] || o[i] > max[i]) return Infinity;
    } else {
      let t1 = (min[i] - o[i]) / d[i], t2 = (max[i] - o[i]) / d[i];
      if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}
export function rayWorld(o, d, boxes, maxDist) {
  let best = maxDist;
  for (const b of boxes) { const t = rayAabb(o, d, b.min, b.max); if (t < best) best = t; }
  return best;
}
export function rayPlayer(o, d, p) {
  const y = p.y + (p.riding ? HORSE_SEAT : 0);          // a rider sits higher; the horse itself cannot be hit
  const drop = p.low && !p.riding ? LOW_DROP : 0, chin = y + HEAD_BOTTOM - drop;      // who crouches is a smaller target
  const head = rayAabb(o, d,
    [p.x - HEAD_HALF_WIDTH, chin, p.z - HEAD_HALF_WIDTH],
    [p.x + HEAD_HALF_WIDTH, y + PLAYER_HEIGHT - drop, p.z + HEAD_HALF_WIDTH]);
  const body = rayAabb(o, d,
    [p.x - PLAYER_HALF_WIDTH, y, p.z - PLAYER_HALF_WIDTH],
    [p.x + PLAYER_HALF_WIDTH, chin, p.z + PLAYER_HALF_WIDTH]);
  if (head === Infinity && body === Infinity) return null;
  return head <= body ? { t: head, headshot: true } : { t: body, headshot: false };
}
