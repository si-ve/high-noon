// The hands in your own view, and the arms they hang on: a fist, a hand closed round what it holds, one that lies under it.
// Coordinates are those of the camera (see viewmodel.js).
import * as THREE from 'three';
import { part, bakeParts } from './merge.js';
import { ball, bone, loft } from './shapes.js';
import { spanAll } from './hold.js';

export const SKIN = '#d9a27a', SKIN_DARK = '#c48c66', STEEL = '#6a6e77', BLUED = '#2e3036', DARK = '#191a1e', BRASS = '#c9a227', WOOD_LIGHT = '#946033';
const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
const UP = new THREE.Vector3(0, 1, 0);

export const box = (w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = part(new THREE.BoxGeometry(w, h, d), color, x, y, z); m.rotation.set(rx, ry, rz); return m; };
// A round bar along the view direction.
export const rod = (r, length, color, x, y, z, sides = 16) => { const m = part(new THREE.CylinderGeometry(r, r, length, sides), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
// A tapered limb from one point to another.
function limb(from, to, r0, r1, color, sides = 8) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const m = part(new THREE.CylinderGeometry(r1, r0, d.length(), sides), color);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
// A joint of a finger or thumb, rounded at both ends.
export const finger = (from, to, r0, r1, color) => bone(from, to, r0, r1, color, 8);
export const palm = (w, h, d, x, y, z) => ball(0.5, SKIN, x, y, z, w * 1.25, h * 1.15, d * 1.15, 14, 10);
export function solid(name, parts) {
  const g = new THREE.Group(); g.name = name;
  if (parts.length) g.add(new THREE.Mesh(bakeParts(parts), paint));
  return g;
}

// Forearm from the wrist to the elbow: skin at the wrist, then a rolled shirt sleeve in the team colour. hand: where
// the skin comes from, so that hand, wrist and forearm are one form ({ path: points before the wrist, sizes: their
// [half-thickness, half-width], toward: what the hand holds, cuff: how far up the arm the sleeve starts, 0 at the wrist, 1 at the elbow }).
export function arm(wrist, elbow, sleeve, hand = { path: [], sizes: [], toward: p => [p[0] + 1, p[1], p[2]] }) {
  const at = f => wrist.map((v, i) => v + (elbow[i] - v) * f);
  const side = p => [p[0] + 1, p[1], p[2]];                                               // any way round: these are round
  const path = [...hand.path, wrist, at(0.15), at(0.3)], sizes = [...hand.sizes, [0.031, 0.034], [0.036, 0.038], [0.042, 0.043]];
  const along = [0]; path.slice(1).forEach((p, i) => along.push(along[i] + Math.hypot(...p.map((v, k) => v - path[i][k]))));
  const size = u => { const t = u * along[along.length - 1], i = Math.min(along.findIndex(a => a >= t) || 1, along.length - 1), f = (t - along[i - 1]) / (along[i] - along[i - 1] || 1);
    return [0, 1].map(k => lerp(sizes[i - 1][k], sizes[i][k], f)); };
  const skin = [loft(path, { size, toward: hand.toward, rings: 4 + 2 * hand.path.length, sides: 12, pad: hand.path.length ? 0.85 : 1, skin: SKIN, crease: CREASE, sideShade: 0.05 })];
  // the sleeve rolled up into a cuff, then the arm in it
  const from = hand.cuff ?? 0.24, cuff = loft([at(from), at(from + 0.1)], { size: u => { const r = 0.056 + 0.007 * Math.sin(Math.PI * u); return [r, r]; }, toward: side, rings: 4, sides: 16, pad: 1, skin: '#ffffff', crease: '#ffffff' });
  const cloth = bakeParts([cuff, limb(at(from + 0.08), elbow, 0.052, 0.072, '#ffffff', 14), ball(0.056, '#ffffff', ...at(0.6), 1, 1, 1, 12, 8), limb(elbow, at(1.5), 0.072, 0.082, '#ffffff', 14)]);
  cloth.deleteAttribute('color');
  const mesh = new THREE.Mesh(cloth, sleeve); mesh.userData.sleeve = true; mesh.userData.wrist = wrist;
  return { skin, mesh };
}
// A fist around an upright grip (the bear trap's jaw).
export function fist(name, grip, elbow, sleeve, side = 1) {
  const [x, y, z] = grip, skin = [];
  skin.push(palm(0.035, 0.105, 0.085, x + side * 0.042, y, z + 0.008));
  for (let i = 0; i < 4; i++) {                                                                                      // fingers round the front
    const h = y + 0.038 - i * 0.026;
    skin.push(...finger([x + side * 0.048, h, z - 0.028], [x - side * 0.026, h, z - 0.05], 0.0135, 0.0125, SKIN));
    skin.push(...finger([x - side * 0.026, h, z - 0.05], [x - side * 0.046, h, z - 0.012], 0.0125, 0.0108, SKIN_DARK));
  }
  skin.push(...finger([x + side * 0.042, y + 0.05, z + 0.03], [x - side * 0.008, y + 0.072, z + 0.012], 0.021, 0.017, SKIN));   // thumb over the top
  skin.push(...finger([x - side * 0.008, y + 0.072, z + 0.012], [x - side * 0.038, y + 0.066, z - 0.028], 0.017, 0.012, SKIN));
  const wrist = [x + side * 0.038, y - 0.04, z + 0.055], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x + side * 0.042, y - 0.01, z + 0.02], wrist, 0.04, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}

// ---- hands that hold: placed from the shapes the gun is built from (see hold.js) ----
const FINGER = 0.0135;                        // the thickest a finger gets, to keep it off what it wraps
// Cross-sections of what a hand holds, one per finger (first finger first), cut out of side outlines ({ outline,
// width }). along 'y': an upright grip, cut at heights, the fingers round its front; 'z': a stock cut at distances
// along the gun, the fingers round its underside.
export function sections(plates, along, at) {
  return at.map(t => {
    const cuts = [t - FINGER, t, t + FINGER].map(u => spanAll(plates, along, u)).filter(Boolean);       // all a finger's thickness meets
    if (!cuts.length) throw new Error(`nothing to hold at ${along} = ${t}`);
    const s = { range: [Math.min(...cuts.map(c => c.range[0])), Math.max(...cuts.map(c => c.range[1]))], width: Math.max(...cuts.map(c => c.width)) };
    const [lo, hi] = s.range, mid = (lo + hi) / 2;
    return { c: along === 'y' ? [mid, t] : [t, mid], d: (hi - lo) / 2, hw: s.width / 2 };
  });
}
// Round things held upright (a bottle, a bundle of sticks, a pot): circles round the line through z, radius(y) (the
// widest a finger's thickness meets).
export const rings = (z, ys, radius) => ys.map(y => { const d = Math.max(radius(y - FINGER), radius(y), radius(y + FINGER)); return { c: [z, y], d, hw: d, round: true }; });
// ---- the skin of a hand that holds: each finger, thumb and palm one smooth form (loft() in shapes.js) ----
const CREASE = '#a46c4a', NAIL = '#efc6aa';
// A finger or thumb through its joints, base first (buried in the palm), tapering from r0 to r1, the pad towards
// `toward` (a point on what it holds, for each point along it).
export const digit = (path, r0, r1, toward, rings = 9) => loft(path, { size: u => { const r = r0 + (r1 - r0) * u; return [0.9 * r, 1.1 * r]; }, toward, rings, skin: SKIN, crease: CREASE, nail: NAIL });   // a little wider than deep: they close up side by side
// The palm, or the back of the hand down to the wrist: a flat form, its width running `across` (along the knuckles).
export const slab = (path, size, toward, across, rings = 5) => loft(path, { size, toward, across, rings, sides: 12, pad: 0.85, square: 0.8, skin: SKIN, crease: CREASE, sideShade: 0.12 });
const lerp = (a, b, u) => a + (b - a) * u;

// A hand closed round sections: palm on the hand's own side (side 1: the right hand, palm on +x), fingers round the
// front or underside to the far side, the thumb from the web over the back to the far side, pointing forward. trigger
// ([z, y]): the first finger curls round it instead (`index`: the section it starts from). thumb: the thumb's section.
export function grasp(name, hold, elbow, sleeve) {
  const { levels, along = 'y', side = 1, index = null, trigger = null, avoid = [], cuff = undefined } = hold, thumb = hold.thumb ?? levels[0], r = FINGER, skin = [];
  const N = along === 'y' ? [-1, 0] : [0, -1];                                            // (z, y): the front of a grip, the underside of a stock
  const first = levels[0].c, last = levels[levels.length - 1].c, run = Math.hypot(first[0] - last[0], first[1] - last[1]);
  const A = run > 1e-6 ? [(first[0] - last[0]) / run, (first[1] - last[1]) / run] : (along === 'y' ? [0, 1] : [-1, 0]);   // little finger to first
  const across = [0, A[1], A[0]];
  // A point by its sideways x, how far towards the front (n) and along the hand (a) from a section's middle: [x, y, z].
  const at = (x, s, n, a = 0) => [x, s.c[1] + n * N[1] + a * A[1], s.c[0] + n * N[0] + a * A[0]];
  // Round: by its angle from the front, towards the palm's side.
  const around = (s, degrees, out = r) => { const t = degrees * Math.PI / 180; return at(side * (s.d + out) * Math.sin(t), s, (s.d + out) * Math.cos(t)); };
  // The line through a section's middle, along the hand: what the pads press towards.
  const axis = s => (along === 'y' ? p => [0, p[1], s.c[0]] : p => [0, s.c[1], p[2]]);
  const PALM = 0.016;                                                                     // half the palm's thickness
  // the fingers: each a little less far round than the one before, the little finger smaller
  levels.forEach((s, i) => {
    const small = i === 3 ? 0.86 : 1, knuckle = Math.max(0.35 * s.d, s.d - 0.035), tip = Math.max(0.3 * s.d, s.d - [0.024, 0.03, 0.032, 0.034][i]);
    const loop = s.round ? [around(s, 122, PALM), around(s, 95), around(s, 45), around(s, -15), around(s, -62 + 4 * i)]
      : [at(side * (s.hw + PALM), s, knuckle - 0.022), at(side * (s.hw + r), s, knuckle), at(side * (s.hw + 0.6 * r), s, s.d + r), at(-side * (s.hw + 0.6 * r), s, s.d + r), at(-side * (s.hw + r), s, tip)];
    skin.push(digit(loop, 0.0135 * small, 0.0112 * small, axis(s)));
  });
  if (index && trigger) {                                                                // into the guard and round the front of the trigger
    const [tz, ty] = trigger, front = index.c[0] - index.d;
    skin.push(digit([at(side * (index.hw + PALM), index, 0.35 * index.d - 0.022), at(side * (index.hw + r), index, 0.35 * index.d), [side * (index.hw + 0.9 * r), index.c[1], front - 0.9 * r], [side * 0.005, ty - 0.017, tz - 0.012], [-side * 0.012, ty - 0.015, tz - 0.005]], 0.0135, 0.0112, axis(index)));
  }
  // the thumb: from its ball over the back to the far side. Behind an upright grip it grows out of the heel of the hand,
  // which covers the grip's back (one form from the bottom of the grip); on a stock or a round thing out of the palm.
  const tr = 0.016, tipOf = p => [p[0], p[1] + 0.003, p[2] - 0.03], upright = along === 'y' && !thumb.round, low = levels[levels.length - 1];
  const root = thumb.round ? [around(thumb, 135, PALM)] : upright ? [at(side * 0.5 * low.hw, low, -(low.d + 0.022), -0.022), at(side * 0.4 * low.hw, low, -(low.d + 0.02)), at(side * 0.4 * thumb.hw, thumb, -(thumb.d + 0.019), -0.02)]
    : [at(side * (thumb.hw + PALM), thumb, -(thumb.d - 0.016)), at(side * (thumb.hw + 0.01), thumb, -(thumb.d + 0.012))];
  const thumbPath = thumb.round ? [...root, around(thumb, 165, tr), around(thumb, -150, tr), around(thumb, -110, tr)]
    : [...root, at(side * thumb.hw * 0.4, thumb, -(thumb.d + tr)), at(-side * (thumb.hw + 0.7 * tr), thumb, -(thumb.d + 0.7 * tr)), at(-side * (thumb.hw + tr), thumb, Math.min(-0.4 * thumb.d, 0.035 - thumb.d), along === 'z' ? 0.025 : 0)];   // over a stock it lies forward
  thumbPath.push(tipOf(thumbPath[thumbPath.length - 1]));
  const heelU = upright ? 0.3 : 0, thumbSize = u => u < heelU ? [0.019, 0.021] : (r => [0.9 * r, 1.05 * r])(lerp(0.0195, 0.0115, (u - heelU) / (1 - heelU)));
  skin.push(loft(thumbPath, { size: thumbSize, toward: axis(thumb), rings: upright ? 14 : 11, skin: SKIN, crease: CREASE, nail: NAIL }));
  // the palm against the hand's side of what it holds, from the heel to the knuckles
  const mid = { c: [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2], d: levels.reduce((t, s) => t + s.d, 0) / levels.length, hw: Math.max(...levels.map(s => s.hw)) };
  const wide = run / 2 + 0.017, palmSize = u => [PALM, wide * lerp(0.86, 1, u)];
  const knuckles = Math.max(0.35 * mid.d, mid.d - 0.035) - 0.016;
  const palmPath = levels[0].round ? (() => { const w = { ...mid, d: Math.max(...levels.map(s => s.d)) }; return [around(w, 168, PALM), around(w, 134, PALM), around(w, 104, PALM)]; })()
    : [at(side * (mid.hw + PALM), mid, -(mid.d - (along === 'z' ? 0.016 : 0.006))), at(side * (mid.hw + PALM), mid, (knuckles - mid.d) / 2), at(side * (mid.hw + PALM), mid, knuckles)];
  skin.push(slab(palmPath, palmSize, axis(mid), across));
  // the back of the hand down to the wrist, and the arm: behind the grip, or below and behind a stock
  const wrist = along === 'y' ? at(side * (mid.hw + 0.02), mid, -(mid.d + 0.012), -(run / 2 + 0.035)) : at(side * (mid.hw + 0.035), mid, 0.3 * mid.d, -(run / 2 + 0.03));
  const from = palmPath[1], forearm = arm(wrist, elbow, sleeve, { path: [from, wrist.map((v, i) => lerp(from[i], v, 0.5) + (i ? 0 : side * 0.006))], sizes: [[PALM, 0.03], [0.024, 0.032]], toward: axis(mid), cuff });
  skin.push(...forearm.skin);                                                              // from inside the palm, one form down the arm
  const g = solid(name, skin); g.add(forearm.mesh); g.userData.avoid = avoid; return g;
}
// The supporting hand under a barrel or fore-end: palm below, fingers up the far side, thumb up the near side.
// under: { z, bottom, half (half its width), top (how high the fingers may reach) }.
export function cradle(name, under, elbow, sleeve, avoid = []) {
  const { z, bottom, half, top } = under, y = bottom - 0.0185, skin = [], base = Math.min(0.03, half);
  const toward = p => [0, Math.min(Math.max(p[1], bottom + 0.012), top), p[2]];            // the pads press in towards the bar
  skin.push(slab([[-0.034, y - 0.004, z + 0.008], [-0.004, y, z], [base - 0.004, y + 0.001, z]], u => [0.016, lerp(0.046, 0.056, u)], () => [0, 1, z], [0, 0, 1]));
  for (let i = 0; i < 4; i++) {
    const d = z - 0.04 + i * 0.027, small = i === 3 ? 0.86 : 1;
    const corner = [half + 0.006, bottom - 0.011, d], up = [half + 0.0135, bottom + 0.02, d];
    skin.push(digit([[base - 0.014, y + 0.002, d], [base, y, d], corner, up, [half + 0.011, Math.min(y + 0.072 - 0.004 * i, top), d]], 0.0135 * small, 0.0112 * small, toward));
  }
  skin.push(digit([[-0.022, y - 0.002, z + 0.03], [-(half + 0.0155), y + 0.005, z + 0.02], [-(half + 0.022), Math.min(y + 0.062, top), z - 0.03]], 0.021, 0.0125, toward));
  const wrist = [-0.05, y - 0.02, z + 0.05], forearm = arm(wrist, elbow, sleeve, { path: [[-0.022, y - 0.006, z + 0.014], [-0.036, y - 0.013, z + 0.032]], sizes: [[0.016, 0.036], [0.022, 0.034]], toward: () => [0, 1, z] });
  skin.push(...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); g.userData.avoid = avoid; return g;
}
// The free hand that fetches ammunition: a fist with a cartridge in it.
export function loader(at, elbow, sleeve, color) {
  const [x, y, z] = at, forearm = arm([x - 0.03, y - 0.045, z + 0.04], elbow, sleeve);
  const g = solid('hand-left', [palm(0.07, 0.045, 0.08, x - 0.012, y - 0.018, z + 0.012), ...finger([x + 0.012, y - 0.02, z], [x + 0.022, y + 0.012, z - 0.042], 0.015, 0.011, SKIN),
    ...finger([x - 0.03, y - 0.008, z - 0.012], [x + 0.008, y + 0.014, z - 0.04], 0.015, 0.011, SKIN), rod(0.013, 0.05, color, x + 0.018, y + 0.012, z - 0.052), ...forearm.skin]);
  g.add(forearm.mesh); g.visible = false; return g;
}
