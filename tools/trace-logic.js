// From a reference sheet of guns on flat green to side outlines in metres that plate() in public/js/viewmodel.js can
// extrude. Plain functions on { w, h, data } (RGBA bytes) and on masks (one byte per pixel, 1 = the thing); the
// browser only decodes (tools/trace-guns.js).
import { keyOut } from './art-logic.js';

// 1 where the picture is not the green background.
export function solidMask(img) {
  const { data } = keyOut(img), m = new Uint8Array(img.w * img.h);
  for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  return m;
}

// Connected pieces of a mask (8 neighbours: a corner is enough; 4: an edge must be shared). labels: piece id per pixel (-1: none).
export function components(mask, w, h, neighbours = 8) {
  const labels = new Int32Array(w * h).fill(-1), list = [], stack = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || labels[start] >= 0) continue;
    const c = { id: list.length, area: 0, x0: w, y0: h, x1: -1, y1: -1 };
    labels[start] = c.id; stack.push(start);
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w;
      c.area++; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (neighbours === 4 && dx && dy) continue;
        const nx = x + dx, ny = y + dy, j = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[j] && labels[j] < 0) { labels[j] = c.id; stack.push(j); }
      }
    }
    list.push(c);
  }
  return { labels, list };
}

const gap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));

// Every piece of at least `minArea` pixels is a gun; smaller ones (a loose sight, a ring) join the nearest gun.
// The guns come in reading order: rows from the top (pieces that share most of their height share a row), left to right.
export function groupPieces(list, minArea) {
  const guns = list.filter(c => c.area >= minArea).map(c => ({ ids: [c.id], area: c.area, x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }));
  for (const c of list) {
    if (c.area >= minArea || !guns.length) continue;
    const g = guns.reduce((best, g) => (gap(c, g) < gap(c, best) ? g : best));
    g.ids.push(c.id); g.area += c.area; g.x0 = Math.min(g.x0, c.x0); g.y0 = Math.min(g.y0, c.y0); g.x1 = Math.max(g.x1, c.x1); g.y1 = Math.max(g.y1, c.y1);
  }
  const rows = [];
  for (const g of [...guns].sort((a, b) => a.y0 - b.y0)) {
    const shared = o => Math.min(g.y1, o.y1) - Math.max(g.y0, o.y0), row = rows.find(r => r.some(o => shared(o) > Math.min(g.y1 - g.y0, o.y1 - o.y0) / 2));
    if (row) row.push(g); else rows.push([g]);
  }
  return rows.flatMap(r => r.sort((a, b) => a.x0 - b.x0));
}

// Closes every gap that the outside cannot reach (the window round a cylinder, a trigger guard).
export function fillHoles(mask, w, h) {
  const outside = new Uint8Array(w * h), stack = [];
  const visit = (x, y) => { const i = y * w + x; if (!mask[i] && !outside[i]) { outside[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { visit(x, 0); visit(x, h - 1); }
  for (let y = 0; y < h; y++) { visit(0, y); visit(w - 1, y); }
  while (stack.length) {
    const i = stack.pop(), x = i % w, y = (i - x) / w;
    if (x > 0) visit(x - 1, y); if (x < w - 1) visit(x + 1, y); if (y > 0) visit(x, y - 1); if (y < h - 1) visit(x, y + 1);
  }
  return outside.map(v => 1 - v);
}

// Only the part of a mask inside the box (pixels, inclusive).
export function keepRect(mask, w, h, { x0, y0, x1, y1 }) {
  const out = new Uint8Array(mask.length);
  for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) out[y * w + x] = mask[y * w + x];
  return out;
}

// The biggest piece of a mask only, its pixels joined by edges: the outline cannot follow a joint at a corner.
export function largest(mask, w, h) {
  const { labels, list } = components(mask, w, h, 4);
  if (!list.length) return mask;
  const best = list.reduce((a, b) => (b.area > a.area ? b : a)).id;
  return labels.map(l => (l === best ? 1 : 0));
}

// Marching squares round the outer edge of the piece that holds the first pixel of the mask (in reading order).
// Corners of the result lie between pixel centres (x - 0.5, y - 0.5): the staircase along the pixel edges.
const STEP_X = [1, 0, 1, 1, -1, 0, -1, 1, 0, 0, 0, 0, -1, 0, -1, NaN], STEP_Y = [0, -1, 0, 0, 0, -1, 0, 0, 1, -1, 1, 1, 0, -1, 0, NaN];
export function traceOutline(mask, w, h) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const first = mask.indexOf(1);
  if (first < 0) return [];
  const sx = first % w, sy = (first - sx) / w, out = [];
  let x = sx, y = sy, px = NaN, py = NaN;
  do {
    const i = (at(x - 1, y - 1) ? 1 : 0) + (at(x, y - 1) ? 2 : 0) + (at(x - 1, y) ? 4 : 0) + (at(x, y) ? 8 : 0);
    let dx, dy;
    if (i === 6) { dx = py === -1 ? -1 : 1; dy = 0; }                       // two pieces touching at a corner: keep the turn
    else if (i === 9) { dx = 0; dy = px === 1 ? -1 : 1; }
    else { dx = STEP_X[i]; dy = STEP_Y[i]; }
    if (dx !== px && dy !== py) { out.push([x - 0.5, y - 0.5]); px = dx; py = dy; }
    x += dx; y += dy;
  } while (x !== sx || y !== sy);
  return out;
}

// Twice the signed area (shoelace), halved.
export function polygonArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; s += x0 * y1 - x1 * y0; }
  return s / 2;
}

// Every corner cut off half a pixel along both its edges (a one-pixel step: at its middle), so the staircase of the
// pixel edges rounds off before simplifying, while the corners of long straight edges (a cut) stay where they are.
export function smooth(pts) {
  const out = [], toward = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), f = Math.min(0.5, 0.5 / d); return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; };
  pts.forEach((p, i) => {
    const before = toward(p, pts[(i - 1 + pts.length) % pts.length]), after = toward(p, pts[(i + 1) % pts.length]), last = out[out.length - 1];
    if (!last || last[0] !== before[0] || last[1] !== before[1]) out.push(before);
    out.push(after);
  });
  const [a, b] = [out[0], out[out.length - 1]];
  return a[0] === b[0] && a[1] === b[1] ? out.slice(0, -1) : out;
}

const offLine = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  return len ? Math.abs(dx * (a[1] - p[1]) - dy * (a[0] - p[0])) / len : Math.hypot(p[0] - a[0], p[1] - a[1]);
};
function douglasPeucker(pts, tolerance) {
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1, worst = tolerance;
    for (let i = a + 1; i < b; i++) { const d = offLine(pts[i], pts[a], pts[b]); if (d > worst) { worst = d; far = i; } }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// Douglas-Peucker for a closed outline: split at the point farthest from the first, simplify both halves.
export function simplify(pts, tolerance) {
  if (pts.length < 4) return pts.slice();
  let far = 0;
  for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1])) far = i;
  const a = douglasPeucker(pts.slice(0, far + 1), tolerance), b = douglasPeucker([...pts.slice(far), pts[0]], tolerance);
  return [...a, ...b.slice(1, -1)];
}
// The tolerance that leaves between `min` and `max` points, but never below `floor` (in pixels): the wobble of a
// painted edge is not detail. A plain shape may then come out with fewer than `min`.
export function simplifyTo(pts, min = 40, max = 90, floor = 0.8) {
  const at = simplify(pts, floor);
  if (at.length <= max) return at;
  let lo = floor, hi = 64, best = simplify(pts, hi);
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2, s = simplify(pts, mid);
    if (s.length > max) lo = mid; else { hi = mid; best = s; if (s.length >= Math.max(min, max - 4)) break; }
  }
  return best;
}

// Each pixel becomes what most of its 3×3 neighbourhood is: lone pixels go, notches one pixel wide close.
export function tidy(mask, w, h) {
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) n += mask[Y * w + X]; }
    out[y * w + x] = n >= 5 ? 1 : 0;
  }
  return out;
}

// Grows the mask by `r` pixels (a round brush), or shrinks it with `grow` false.
function brush(mask, w, h, r, grow) {
  const out = new Uint8Array(mask.length), want = grow ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let hit = false;
    for (let dy = -r; dy <= r && !hit; dy++) for (let dx = -r; dx <= r && !hit; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const X = x + dx, Y = y + dy, v = X >= 0 && Y >= 0 && X < w && Y < h ? mask[Y * w + X] : 0;
      if (v === want) hit = true;
    }
    out[y * w + x] = hit === grow ? 1 : 0;
  }
  return out;
}
// Grow, then shrink back: bites into the edge (a screw head on the rim of a grip) close, the outline stays where it was.
export const close = (mask, w, h, r) => brush(brush(mask, w, h, r, true), w, h, r, false);

// What a pixel of a painted gun is made of, by hue, saturation and value.
export function materialOf(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), v = max / 255, s = max ? (max - min) / max : 0;
  let hue = 0;
  if (max !== min) {
    if (max === r) hue = (60 * (g - b) / (max - min) + 360) % 360;
    else if (max === g) hue = 60 * (b - r) / (max - min) + 120;
    else hue = 60 * (r - g) / (max - min) + 240;
  }
  if (s > 0.3 && hue >= 5 && hue < 36 && v > 0.12) return 'wood';
  if (s > 0.3 && hue >= 36 && hue < 70 && v > 0.4) return 'brass';
  if (s < 0.2 && v > 0.78) return 'light';
  return 'steel';
}
// The pixels of the thing that are one of `kinds`.
export function materialMask(img, mask, kinds) {
  const out = new Uint8Array(mask.length), d = img.data;
  for (let i = 0; i < mask.length; i++) if (mask[i] && kinds.includes(materialOf(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]))) out[i] = 1;
  return out;
}

// Pixels to the gun's own [z, y] in metres. `px`: the muzzle and butt columns and the row of the top of the barrel in the
// picture; `m`: where those are on the gun in the game. The muzzle points to -z. Rounded to the millimetre.
export function toGun(pts, px, m) {
  const s = (m.butt - m.muzzle) / (px.butt - px.muzzle), mm = v => Math.round(v * 1000) / 1000 + 0;
  return pts.map(([x, y]) => [mm(m.muzzle + (x - px.muzzle) * s), mm(m.top - (y - px.top) * s)]);
}

export const formatOutline = pts => `[${pts.map(([z, y]) => `[${z}, ${y}]`).join(', ')}]`;
