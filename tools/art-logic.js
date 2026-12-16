// What `npm run art` does to a picture, as plain functions on { w, h, data } (RGBA bytes). No browser in here; the
// browser only decodes, scales and encodes (tools/ingest-art.js).
import { KEY } from '../art/specs.js';

export function makeImage(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { w, h, data };
}
const copy = img => ({ w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) });
const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// How visible the seam would be where the picture's edges meet. At every position the step to the next pixel is
// compared with what the steps on both sides lead one to expect (averaged over all lines of the picture). The seam
// is then judged against the worst position inside the picture: up to about 1 it is no rougher than the picture
// itself (a gap between planks that continues across the edge counts as fine), well above 1 there is a visible line.
// The worst of the axes asked for.
export function seamScore(img, axes = 'xy') {
  const { w, h, data } = img;
  const score = (n, lines, at) => {
    const rough = new Float64Array(n);
    for (let l = 0; l < lines; l++) for (let c = 0; c < 3; c++) {
      const step = k => at(l, (k + n) % n, c) - at(l, (k - 1 + n) % n, c);        // into position k, wrapping
      for (let k = 0; k < n; k++) rough[k] += Math.abs(step(k) - (step(k - 1) + step(k + 1)) / 2);
    }
    let worst = 0; for (let k = 2; k < n - 1; k++) worst = Math.max(worst, rough[k]);
    return rough[0] / Math.max(0.5 * lines * 3, worst);
  };
  const x = () => score(w, h, (l, k, c) => data[(l * w + k) * 4 + c]), y = () => score(h, w, (l, k, c) => data[(k * w + l) * 4 + c]);
  return Math.max(axes.includes('x') ? x() : 0, axes.includes('y') ? y() : 0);
}

// Along one axis: blend with the picture moved by half its size. The edges then show what was the middle, which
// continues itself, and the middle (where the old seam now is) keeps the original.
function wrapAxis(img, axis) {
  const { w, h } = img, out = copy(img), n = axis === 'x' ? w : h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = ((axis === 'x' ? x : y) + 0.5) / n, keep = smoothstep(0, 0.8, 2 * Math.min(t, 1 - t));
    const sx = axis === 'x' ? (x + (w >> 1)) % w : x, sy = axis === 'y' ? (y + (h >> 1)) % h : y;
    const i = (y * w + x) * 4, j = (sy * w + sx) * 4;
    for (let c = 0; c < 3; c++) out.data[i + c] = img.data[i + c] * keep + img.data[j + c] * (1 - keep);
  }
  return out;
}

export const SEAM_LIMIT = 1.2;

// Makes the picture repeat. An axis that already repeats is left alone, and a fix that does not help is not kept.
export function makeTileable(img, axes = 'xy', limit = SEAM_LIMIT) {
  let out = img;
  for (const axis of ['x', 'y']) {
    if (!axes.includes(axis)) continue;
    const before = seamScore(out, axis);
    if (before <= limit) continue;
    const fixed = wrapAxis(out, axis);
    if (seamScore(fixed, axis) < before) out = fixed;
  }
  return out === img ? copy(img) : out;
}

// A box blur that mirrors at the edges, three times: nearly a Gaussian.
function blur(img, radius) {
  const { w, h } = img;
  let src = Float32Array.from(img.data), tmp = new Float32Array(src.length);
  const reflect = (i, n) => (i < 0 ? -i - 1 : i >= n ? 2 * n - i - 1 : i);
  const pass = (from, to, count, stride, lines, lineStride) => {
    const size = 2 * radius + 1;
    for (let l = 0; l < lines; l++) for (let c = 0; c < 3; c++) {
      const base = l * lineStride + c; let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += from[base + reflect(k, count) * stride];
      for (let i = 0; i < count; i++) {
        to[base + i * stride] = sum / size;
        sum += from[base + reflect(i + radius + 1, count) * stride] - from[base + reflect(i - radius, count) * stride];
      }
    }
  };
  for (let k = 0; k < 3; k++) {
    pass(src, tmp, w, 4, h, w * 4); pass(tmp, src, h, w * 4, w, 4);
  }
  const out = copy(img);
  for (let i = 0; i < out.data.length; i += 4) for (let c = 0; c < 3; c++) out.data[i + c] = src[i + c];
  return out;
}

// Takes out the light that generators paint into a "flat" texture: first a tilt across the picture, then whatever
// changes slowly over a quarter of it. The brightness overall stays.
export function flatten(img) {
  const { w, h } = img, out = copy(img), cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let c = 0; c < 3; c++) {
    let sx = 0, sy = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = img.data[(y * w + x) * 4 + c]; sx += v * (x - cx); sy += v * (y - cy); }
    let xx = 0, yy = 0; for (let x = 0; x < w; x++) xx += (x - cx) ** 2; for (let y = 0; y < h; y++) yy += (y - cy) ** 2;
    const b = sx / (xx * h), d = sy / (yy * w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.data[(y * w + x) * 4 + c] = img.data[(y * w + x) * 4 + c] - b * (x - cx) - d * (y - cy);
  }
  const low = blur(out, Math.max(2, Math.round(Math.min(w, h) / 4)));
  for (let c = 0; c < 3; c++) {
    let mean = 0; for (let i = c; i < img.data.length; i += 4) mean += img.data[i]; mean /= w * h;
    for (let i = c; i < out.data.length; i += 4) out.data[i] = out.data[i] - low.data[i] + mean;
  }
  return out;
}

const distance = (data, i, key) => Math.hypot(data[i] - key[0], data[i + 1] - key[1], data[i + 2] - key[2]);

// Cuts the flat green out: see-through where it is green, in between at the soft edge, where the green that bled
// into the colour is worked out again. Generators also leave bright green haze where distant things fade into the
// sky: anything light and clearly green goes too, while darker greens (leaves, cactus) stay.
export function keyOut(img, key = KEY, [near, far] = [70, 150]) {
  const out = copy(img), { data } = out;
  for (let i = 0; i < data.length; i += 4) {
    const a = smoothstep(near, far, distance(data, i, key));
    const haze = smoothstep(25, 70, data[i + 1] - Math.max(data[i], data[i + 2])) * smoothstep(150, 200, data[i + 1]);
    if (a < 1 && a > 0) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, (data[i + c] - (1 - a) * key[c]) / a));
    if (a < 1 || haze > 0) data[i + 1] = Math.min(data[i + 1], Math.max(data[i], data[i + 2]));        // green key: no green fringe
    data[i + 3] = Math.round(a * (1 - haze) * 255);
  }
  return out;
}

// The square around the sphere, a little inside its edge so that the edge pixels (and their green) are left out.
export function matcapRect(img, key = KEY, inset = 0.97) {
  const { w, h, data } = img; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (distance(data, (y * w + x) * 4, key) > 100) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error('nothing but the green background: where is the sphere?');
  const side = Math.round(Math.max(x1 - x0 + 1, y1 - y0 + 1) * inset);
  return { x: Math.round((x0 + x1 + 1) / 2 - side / 2), y: Math.round((y0 + y1 + 1) / 2 - side / 2), w: side, h: side };
}

// The biggest piece of the middle of a picture with the shape of the target.
export function coverRect(sw, sh, dw, dh) {
  const aspect = dw / dh;
  if (sw / sh > aspect) { const w = Math.round(sh * aspect); return { x: Math.floor((sw - w) / 2), y: 0, w, h: sh }; }
  const h = Math.round(sw / aspect); return { x: 0, y: Math.floor((sh - h) / 2), w: sw, h };
}

// Encodes with the best quality that fits; `encode(quality)` returns the bytes. Never goes below an ugly level.
export async function encodeWithin(encode, start, maxBytes, floor = 50, step = 6) {
  for (let q = start; ; q = Math.max(floor, q - step)) {
    const bytes = await encode(q);
    if (bytes.length <= maxBytes) return { bytes, quality: q, tooBig: false };
    if (q === floor) return { bytes, quality: q, tooBig: true };
  }
}

export function checkBudget(files, totalKB) {
  const problems = files.filter(f => f.bytes > f.maxKB * 1024).map(f => `${f.name} is ${Math.round(f.bytes / 1024)} KB, the limit is ${f.maxKB} KB`);
  const total = files.reduce((s, f) => s + f.bytes, 0) / 1024;
  if (total > totalKB) problems.push(`Together the files are ${Math.round(total)} KB, the budget is ${totalKB} KB`);
  return problems;
}

// The cells of a sheet of swatches in reading order, each shrunk by `inset` (a share of the cell) on every side:
// generators draw worn, rounded borders and leave lines of the green between the cells.
export function gridRects(w, h, cols, rows, inset) {
  const out = [], cw = w / cols, ch = h / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    out.push({ x: Math.round(c * cw + cw * inset), y: Math.round(r * ch + ch * inset), w: Math.round(cw * (1 - 2 * inset)), h: Math.round(ch * (1 - 2 * inset)) });
  }
  return out;
}

// The pattern of a picture around a middle grey, each channel on its own: 128 is "no change" when the game doubles it
// and multiplies it onto a colour, so the colour stays what the code says and only the grain, the scratches or the
// mottling are added, and with `tint` the colour where the channels differ (case-hardened steel); without it the
// pattern is grey, from the brightness alone. strength: 1 = all of it.
export function detail(img, strength, tint = true) {
  const out = copy(img), n = img.w * img.h, mean = [0, 0, 0], d = img.data;
  const value = (i, k) => (tint ? d[i * 4 + k] : 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += value(i, k) / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out.data[i * 4 + k] = Math.round(128 * (1 + strength * (value(i, k) / Math.max(1, mean[k]) - 1)));
  return out;
}

// A quarter turn clockwise.
export function turn(img) {
  const out = makeImage(img.h, img.w);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) out.data.set(img.data.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4), (x * out.w + (img.h - 1 - y)) * 4);
  return out;
}

// Equal cells laid out `cols` to a row; places left over are middle grey (no pattern).
export function atlas(cells, cols) {
  const { w, h } = cells[0], rows = Math.ceil(cells.length / cols), out = makeImage(w * cols, h * rows);
  out.data.fill(128); for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
  cells.forEach((c, k) => {
    const ox = (k % cols) * w, oy = Math.floor(k / cols) * h;
    for (let y = 0; y < h; y++) out.data.set(c.data.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * out.w + ox) * 4);
  });
  return out;
}
