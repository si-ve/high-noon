// Where the hands go on a gun: plain geometry on the side outlines the guns are built from ([z, y] corners in metres,
// see gunshapes.js and plate() in viewmodel.js), so that the hands are placed from the same numbers as the gun and a
// test can check that no finger is inside it.

// The corners of an outline, a curve ([cz, cy, z, y], from the corner before) cut into short straight pieces.
const cut = new WeakMap();
function corners(outline) {
  if (cut.has(outline)) return cut.get(outline);
  const out = [];
  cut.set(outline, out);
  for (const c of outline) {
    if (c.length === 2 || !out.length) { out.push(c.length === 2 ? c : [c[2], c[3]]); continue; }
    const [z0, y0] = out[out.length - 1];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, u = 1 - t;
      out.push([u * u * z0 + 2 * u * t * c[0] + t * t * c[2], u * u * y0 + 2 * u * t * c[1] + t * t * c[3]]);
    }
  }
  return out;
}

// Where a line across an outline meets its edge. `along` 'y': the level y = at, gives [front z, back z];
// 'z': the station z = at, gives [bottom y, top y]. null where the line misses the outline.
export function span(outline, along, at) {
  const pts = corners(outline), hits = [], [a, b] = along === 'y' ? [1, 0] : [0, 1];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    if (p[a] === q[a] || (p[a] - at) * (q[a] - at) > 0) continue;
    hits.push(p[b] + (q[b] - p[b]) * (at - p[a]) / (q[a] - p[a]));
  }
  return hits.length ? [Math.min(...hits), Math.max(...hits)] : null;
}
// The same over several plates ({ outline, width }): the widest reach, and the thickest plate met there.
export function spanAll(plates, along, at) {
  let out = null;
  for (const p of plates) {
    const s = span(p.outline, along, at);
    if (s) out = out ? { range: [Math.min(out.range[0], s[0]), Math.max(out.range[1], s[1])], width: Math.max(out.width, p.width) } : { range: s, width: p.width };
  }
  return out;
}

// Is the side point (z, y) inside the outline?
export function inside(outline, z, y) {
  const pts = corners(outline);
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [zi, yi] = pts[i], [zj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && z < zi + (zj - zi) * (y - yi) / (yj - yi)) hit = !hit;
  }
  return hit;
}
// How far the side point (z, y) is from the outline's edge.
export function edgeDistance(outline, z, y) {
  const pts = corners(outline);
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [az, ay] = pts[j], [bz, by] = pts[i], dz = bz - az, dy = by - ay, len = dz * dz + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((z - az) * dz + (y - ay) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(z - az - t * dz, y - ay - t * dy));
  }
  return best;
}

// The solids a hand must stay out of, in the coordinates of the hand's group: plates ({ outline, width, x }), round
// bars along the gun ({ bar: { x, y, r, z: [front, back] } }), upright ones ({ post: { x, z, r, y: [bottom, top] } })
// and balls ({ ball: { at: [x, y, z], r } }). depth(): how far a point is inside (> 0) or outside (< 0).
const roundDepth = (out, along) => (along > 0 ? -Math.hypot(Math.max(out, 0), along) : Math.min(-out, -along));
export function depth(solid, [x, y, z]) {
  if (solid.bar) { const b = solid.bar; return roundDepth(Math.hypot(x - (b.x ?? 0), y - b.y) - b.r, Math.max(b.z[0] - z, z - b.z[1])); }
  if (solid.post) { const b = solid.post; return roundDepth(Math.hypot(x - b.x, z - b.z) - b.r, Math.max(b.y[0] - y, y - b.y[1])); }
  if (solid.ball) { const [bx, by, bz] = solid.ball.at; return solid.ball.r - Math.hypot(x - bx, y - by, z - bz); }
  const half = solid.width / 2, off = Math.abs(x - (solid.x ?? 0)) - half, isIn = inside(solid.outline, z, y), edge = edgeDistance(solid.outline, z, y);
  if (isIn) return off <= 0 ? Math.min(-off, edge) : -off;
  return off <= 0 ? -edge : -Math.hypot(off, edge);
}
