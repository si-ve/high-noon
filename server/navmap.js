// Where a bot can walk: a half-metre grid derived from the map's boxes, searched with A*.
import { PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../shared/constants.js';

const CELL = 0.5, MARGIN = PLAYER_HALF_WIDTH + 0.05;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

export function createNav(map) {
  const { minX, maxX, minZ, maxZ } = map.size;
  const nx = Math.round((maxX - minX) / CELL), nz = Math.round((maxZ - minZ) / CELL), free = new Uint8Array(nx * nz).fill(1);
  const centre = (i, j) => [minX + (i + 0.5) * CELL, minZ + (j + 0.5) * CELL];
  for (const b of map.boxes) {
    if (b.min[1] >= PLAYER_HEIGHT || b.max[1] <= 0.01) continue;          // roofs and canopies are no obstacle
    for (let i = 0; i < nx; i++) {
      const x = centre(i, 0)[0];
      if (x <= b.min[0] - MARGIN || x >= b.max[0] + MARGIN) continue;
      for (let j = 0; j < nz; j++) { const z = centre(i, j)[1]; if (z > b.min[2] - MARGIN && z < b.max[2] + MARGIN) free[i * nz + j] = 0; }
    }
  }
  // Water (map.water) can be waded but is slow and open: a path only goes through it when there is no dry way.
  const wet = new Uint8Array(nx * nz);
  for (const [x0, x1, z0, z1] of map.water ?? []) {
    for (let i = Math.max(0, Math.floor((x0 - minX) / CELL)); i < nx && centre(i, 0)[0] < x1; i++) { if (centre(i, 0)[0] <= x0) continue;
      for (let j = Math.max(0, Math.floor((z0 - minZ) / CELL)); j < nz && centre(0, j)[1] < z1; j++) if (centre(0, j)[1] > z0) wet[i * nz + j] = 1; }
  }
  const WADE = 12;
  const cellOf = (x, z) => [Math.floor((x - minX) / CELL), Math.floor((z - minZ) / CELL)];
  const open = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && free[i * nz + j] === 1;
  const walkable = (x, z) => open(...cellOf(x, z));
  const wading = (x, z) => { const [i, j] = cellOf(x, z); return i >= 0 && j >= 0 && i < nx && j < nz && wet[i * nz + j] === 1; };
  function clear(a, b) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(d / 0.2)), dry = !(wading(...a) && wading(...b));
    for (let s = 1; s <= steps; s++) {
      const x = a[0] + (b[0] - a[0]) * s / steps, z = a[1] + (b[1] - a[1]) * s / steps;
      if (!walkable(x, z) || (dry && wading(x, z))) return false;          // no short cut through the creek
    }
    return true;
  }
  // The closest open cell, for positions that lean against something.
  function nearest(x, z) {
    const [ci, cj] = cellOf(x, z);
    for (let r = 0; r < 12; r++) {
      let best = null, bestD = Infinity;
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
        if (!open(i, j)) continue;
        const c = centre(i, j), d = Math.hypot(c[0] - x, c[1] - z);
        if (d < bestD) { best = [i, j]; bestD = d; }
      }
      if (best) return best;
    }
    return null;
  }
  // The search tables are kept between searches (bots ask many times a second); a cell counts only if it was marked in
  // this search, so nothing is cleared or allocated per call.
  const cost = new Float32Array(nx * nz), parent = new Int32Array(nx * nz), seen = new Uint32Array(nx * nz), done = new Uint32Array(nx * nz);
  let round = 0;
  function search(start, goal) {
    const from = start[0] * nz + start[1], to = goal[0] * nz + goal[1];
    round++;
    const costOf = c => (seen[c] === round ? cost[c] : Infinity);
    const heap = [];                                                       // [estimate, cell]
    const push = item => { let i = heap.push(item) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last; let i = 0;
        for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; }
      }
      return top;
    };
    cost[from] = 0; parent[from] = -1; seen[from] = round; push([0, from]);
    while (heap.length) {
      const [, at] = pop();
      if (at === to) { const cells = []; for (let c = at; c !== -1; c = parent[c]) cells.push(centre(Math.floor(c / nz), c % nz)); return cells.reverse(); }
      if (done[at] === round) continue;
      done[at] = round;
      const i = Math.floor(at / nz), j = at % nz;
      for (const [di, dj, len] of DIRS) {
        const a = i + di, b = j + dj;
        if (!open(a, b) || (di && dj && (!open(i + di, j) || !open(i, j + dj)))) continue;    // no cutting corners
        const next = a * nz + b, c = cost[at] + len * (wet[next] ? WADE : 1);
        if (c >= costOf(next)) continue;
        cost[next] = c; parent[next] = at; seen[next] = round;
        push([c + Math.hypot(a - goal[0], b - goal[1]), next]);
      }
    }
    return null;
  }
  // Waypoints from `from` to `to` (both [x, z]), with the zigzag of the grid removed; null if cut off.
  function path(from, to) {
    const a = nearest(...from), b = nearest(...to);
    if (!a || !b) return null;
    const cells = search(a, b);
    if (!cells) return null;
    if (walkable(...to)) cells.push([...to]);
    const out = []; let at = walkable(...from) ? from : cells[0];
    if (at !== from) out.push(at);
    for (let i = 0; i < cells.length;) {
      let j = cells.length - 1;
      while (j > i && !clear(at, cells[j])) j--;
      at = cells[j]; out.push(at); i = j + 1;
    }
    return out;
  }
  return { walkable, clear, path };
}

const navs = new WeakMap();                               // one grid per map, built when first needed
export const navFor = map => { if (!navs.has(map)) navs.set(map, createNav(map)); return navs.get(map); };
