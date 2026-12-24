// What you see of yourself: a hand (or two) holding the weapon, built from shapes. Each moving part is its own
// named group, baked into one mesh, so gunanim.js can move it and a weapon still costs only a few draw calls.
// Coordinates are those of the camera: -z is forward, +x right, +y up; the origin is where the gun is balanced.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { ball, bone, loft } from './shapes.js';
import { SHAPES } from './gunshapes.js';
import { art } from './art.js';
import { span, spanAll } from './hold.js';

const SKIN = '#d9a27a', SKIN_DARK = '#c48c66', STEEL = '#6a6e77', BLUED = '#2e3036', DARK = '#191a1e', BRASS = '#c9a227', WOOD_LIGHT = '#946033';
const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
const UP = new THREE.Vector3(0, 1, 0);

const box = (w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = part(new THREE.BoxGeometry(w, h, d), color, x, y, z); m.rotation.set(rx, ry, rz); return m; };
// A round bar along the view direction.
const rod = (r, length, color, x, y, z, sides = 16) => { const m = part(new THREE.CylinderGeometry(r, r, length, sides), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
// A tapered limb from one point to another.
function limb(from, to, r0, r1, color, sides = 8) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  const m = part(new THREE.CylinderGeometry(r1, r0, d.length(), sides), color);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
// A joint of a finger or thumb, rounded at both ends.
const finger = (from, to, r0, r1, color) => bone(from, to, r0, r1, color, 8);
const palm = (w, h, d, x, y, z) => ball(0.5, SKIN, x, y, z, w * 1.25, h * 1.15, d * 1.15, 14, 10);
function solid(name, parts) {
  const g = new THREE.Group(); g.name = name;
  if (parts.length) g.add(new THREE.Mesh(bakeParts(parts), paint));
  return g;
}

// Forearm from the wrist to the elbow: skin at the wrist, then a rolled shirt sleeve in the team colour. hand: where
// the skin comes from, so that hand, wrist and forearm are one form ({ path: points before the wrist, sizes: their
// [half-thickness, half-width], toward: what the hand holds }).
function arm(wrist, elbow, sleeve, hand = { path: [], sizes: [], toward: p => [p[0] + 1, p[1], p[2]] }) {
  const at = f => wrist.map((v, i) => v + (elbow[i] - v) * f);
  const side = p => [p[0] + 1, p[1], p[2]];                                               // any way round: these are round
  const path = [...hand.path, wrist, at(0.15), at(0.3)], sizes = [...hand.sizes, [0.031, 0.034], [0.036, 0.038], [0.042, 0.043]];
  const along = [0]; path.slice(1).forEach((p, i) => along.push(along[i] + Math.hypot(...p.map((v, k) => v - path[i][k]))));
  const size = u => { const t = u * along[along.length - 1], i = Math.min(along.findIndex(a => a >= t) || 1, along.length - 1), f = (t - along[i - 1]) / (along[i] - along[i - 1] || 1);
    return [0, 1].map(k => lerp(sizes[i - 1][k], sizes[i][k], f)); };
  const skin = [loft(path, { size, toward: hand.toward, rings: 4 + 2 * hand.path.length, sides: 12, pad: hand.path.length ? 0.85 : 1, skin: SKIN, crease: CREASE, sideShade: 0.05 })];
  // the sleeve rolled up into a cuff, then the arm in it
  const cuff = loft([at(0.24), at(0.34)], { size: u => { const r = 0.056 + 0.007 * Math.sin(Math.PI * u); return [r, r]; }, toward: side, rings: 4, sides: 16, pad: 1, skin: '#ffffff', crease: '#ffffff' });
  const cloth = bakeParts([cuff, limb(at(0.32), elbow, 0.052, 0.072, '#ffffff', 14), ball(0.056, '#ffffff', ...at(0.6), 1, 1, 1, 12, 8), limb(elbow, at(1.5), 0.072, 0.082, '#ffffff', 14)]);
  cloth.deleteAttribute('color');
  const mesh = new THREE.Mesh(cloth, sleeve); mesh.userData.sleeve = true;
  return { skin, mesh };
}
// A fist around an upright grip (the bear trap's jaw).
function fist(name, grip, elbow, sleeve, side = 1) {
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
function sections(plates, along, at) {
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
const rings = (z, ys, radius) => ys.map(y => { const d = Math.max(radius(y - FINGER), radius(y), radius(y + FINGER)); return { c: [z, y], d, hw: d, round: true }; });
// ---- the skin of a hand that holds: each finger, thumb and palm one smooth form (loft() in shapes.js) ----
const CREASE = '#a46c4a', NAIL = '#efc6aa';
// A finger or thumb through its joints, base first (buried in the palm), tapering from r0 to r1, the pad towards
// `toward` (a point on what it holds, for each point along it).
const digit = (path, r0, r1, toward, rings = 9) => loft(path, { size: u => { const r = r0 + (r1 - r0) * u; return [0.9 * r, 1.1 * r]; }, toward, rings, skin: SKIN, crease: CREASE, nail: NAIL });   // a little wider than deep: they close up side by side
// The palm, or the back of the hand down to the wrist: a flat form, its width running `across` (along the knuckles).
const slab = (path, size, toward, across, rings = 5) => loft(path, { size, toward, across, rings, sides: 12, pad: 0.85, square: 0.8, skin: SKIN, crease: CREASE, sideShade: 0.12 });
const lerp = (a, b, u) => a + (b - a) * u;

// A hand closed round sections: palm on the hand's own side (side 1: the right hand, palm on +x), fingers round the
// front or underside to the far side, the thumb from the web over the back to the far side, pointing forward. trigger
// ([z, y]): the first finger curls round it instead (`index`: the section it starts from). thumb: the thumb's section.
function grasp(name, hold, elbow, sleeve) {
  const { levels, along = 'y', side = 1, index = null, trigger = null, avoid = [] } = hold, thumb = hold.thumb ?? levels[0], r = FINGER, skin = [];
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
  const from = palmPath[1], forearm = arm(wrist, elbow, sleeve, { path: [from, wrist.map((v, i) => lerp(from[i], v, 0.5) + (i ? 0 : side * 0.006))], sizes: [[PALM, 0.03], [0.024, 0.032]], toward: axis(mid) });
  skin.push(...forearm.skin);                                                              // from inside the palm, one form down the arm
  const g = solid(name, skin); g.add(forearm.mesh); g.userData.avoid = avoid; return g;
}
// The supporting hand under a barrel or fore-end: palm below, fingers up the far side, thumb up the near side.
// under: { z, bottom, half (half its width), top (how high the fingers may reach) }.
function cradle(name, under, elbow, sleeve, avoid = []) {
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
function loader(at, elbow, sleeve, color) {
  const [x, y, z] = at, forearm = arm([x - 0.03, y - 0.045, z + 0.04], elbow, sleeve);
  const g = solid('hand-left', [palm(0.07, 0.045, 0.08, x - 0.012, y - 0.018, z + 0.012), ...finger([x + 0.012, y - 0.02, z], [x + 0.022, y + 0.012, z - 0.042], 0.015, 0.011, SKIN),
    ...finger([x - 0.03, y - 0.008, z - 0.012], [x + 0.008, y + 0.014, z - 0.04], 0.015, 0.011, SKIN), rod(0.013, 0.05, color, x + 0.018, y + 0.012, z - 0.052), ...forearm.skin]);
  g.add(forearm.mesh); g.visible = false; return g;
}

// The guns are modelled in some detail, as they fill a good part of the screen: round barrels, shaped frames and
// stocks cut from a side view, flutes, sights and screws. Steel and brass get a highlight, wood a faint sheen.
const metal = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: '#8d8f96' });
const timber = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: '#3a2a1c' });
const WALNUT = '#6b3f1f', GUNMETAL = '#3a3d44', BRASS_DARK = '#8f7420';
// A round bar along the view direction that may taper: rFront at the muzzle end, rRear towards the eye.
const tube = (rFront, rRear, length, color, x, y, z, sides = 24) => { const m = part(new THREE.CylinderGeometry(rRear, rFront, length, sides), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
// A pin or screw across the gun.
const pin = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 12), color, x, y, z); m.rotation.z = Math.PI / 2; return m; };
// Flat faces instead of a round look (an octagonal barrel).
const faceted = m => { m.geometry = m.geometry.toNonIndexed(); m.geometry.computeVertexNormals(); return m; };
// A part cut out of a plate, drawn from the side as [z, y] corners ([cz, cy, z, y] is a curve to z, y), with rounded
// edges. `hole` is cut out of it the same way; `x` moves it off the middle.
function plate(outline, thickness, color, bevel = 0.004, hole = null, x = 0) {
  const trace = (path, list) => {
    list.forEach((c, i) => { if (!i) path.moveTo(-c[0], c[1]); else if (c.length === 2) path.lineTo(-c[0], c[1]); else path.quadraticCurveTo(-c[0], c[1], -c[2], c[3]); });
    path.closePath(); return path;
  };
  const shape = trace(new THREE.Shape(), outline);
  if (hole) shape.holes.push(trace(new THREE.Path(), hole));
  const depth = Math.max(0.0005, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  const m = part(geo, color, x, 0, 0); m.rotation.y = Math.PI / 2; return m;
}
// An outline moved (into the frame of a part that moves: the barrels turn about their hinge, the lever about its pin).
const shifted = (outline, dz, dy) => outline.map(([z, y]) => [z + dz, y + dy]);
const rounded = (z0, y0, z1, y1, r) => [[z0 + r, y1], [z1 - r, y1], [z1, y1, z1, y1 - r], [z1, y0 + r], [z1, y0, z1 - r, y0], [z0 + r, y0], [z0, y0, z0, y0 + r], [z0, y1 - r], [z0, y1, z0 + r, y1]];
// The bow under a trigger: half a ring hanging down, `stretch` makes it longer than deep.
function guard(radius, wire, color, y, z, stretch = 1) {
  const geo = new THREE.TorusGeometry(radius, wire, 8, 22, Math.PI); geo.rotateZ(Math.PI); geo.scale(stretch, 1, 1);
  const m = part(geo, color, 0, y, z); m.rotation.y = Math.PI / 2; return m;
}
const trigger = (z, y, x = 0) => plate([[z, y], [z + 0.012, y], [z + 0.012, y - 0.014, z + 0.004, y - 0.028], [z - 0.002, y - 0.026], [z + 0.005, y - 0.014, z, y]], 0.006, DARK, 0.001, null, x);
// The painted finishes (public/art/gun-finishes.webp, 3 x 3 cells, see art/specs.js) multiplied over those colours:
// each part takes the cell its colour calls for, repeated every so many metres. Middle grey in a cell changes nothing.
// Only on the pretty settings, and only once the picture is there; without it the guns keep their plain colours.
const FINISH = { walnut: 1, hickory: 2, blued: 3, 'case-hardened': 4, nickel: 5, brass: 6, bone: 7, leather: 8, iron: 9 };
const FINISH_OF = {
  '6b3f1f': 'walnut', '4a3320': 'walnut', '946033': 'hickory', '474b54': 'case-hardened', '4a4d55': 'case-hardened',
  '6a6e77': 'blued', '2e3036': 'blued', '3a3d44': 'blued', '4c5057': 'blued', '878c96': 'nickel', 'a9adb3': 'nickel',
  'b3b6bb': 'nickel', 'b9bcc1': 'nickel', 'c9a227': 'brass', '8f7420': 'brass', 'b08f2c': 'brass', 'e9e2d2': 'bone',
};
// metres per repeat, in cell order: the wood grain long, the bluing and engraving fine
const FINISH_SCALE = [0.25, 0.25, 0.12, 0.1, 0.12, 0.1, 0.08, 0.12, 0.12];
const finishMap = { value: null };
function withFinish(shader) {
  shader.uniforms.finishMap = finishMap;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n#ifdef GUN_FINISH\nattribute float finish;\nvarying float vFinish;\nvarying vec2 vFinishUv;\n#endif')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef GUN_FINISH\nvFinish = finish;\nvFinishUv = uv;\n#endif');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n#ifdef GUN_FINISH\nuniform sampler2D finishMap;\nvarying float vFinish;\nvarying vec2 vFinishUv;\nconst float FINISH_SCALE[9] = float[9](${FINISH_SCALE.map(s => s.toFixed(3)).join(', ')});\n#endif`)
    .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef GUN_FINISH
if (vFinish > 0.5) {
  int k = int(vFinish + 0.5) - 1;
  vec2 cell = vec2(float(k % 3), float(k / 3));
  vec2 at = (cell + 0.02 + fract(vFinishUv / FINISH_SCALE[k]) * 0.96) / 3.0;
  diffuseColor.rgb *= texture2D(finishMap, vec2(at.x, 1.0 - at.y)).rgb * 2.0;
}
#endif`);
}
metal.onBeforeCompile = timber.onBeforeCompile = withFinish;
const finishing = { wanted: false, on: false, texture: null };
function setFinish(on) { finishing.wanted = on; }
// Once a frame: fetches the picture the first time it is wanted, and switches the shader part on or off.
function tickFinish() {
  if (finishing.wanted && !finishing.texture) finishMap.value = finishing.texture = art.atlas('gun-finishes');
  const on = finishing.wanted && art.ready(finishing.texture);
  if (on === finishing.on) return;
  finishing.on = on;
  for (const m of [metal, timber]) { if (on) m.defines = { ...m.defines, GUN_FINISH: '' }; else delete m.defines?.GUN_FINISH; m.needsUpdate = true; }
}
const finishOf = m => FINISH[FINISH_OF[m.material.color.getHexString()]] ?? 0;
// A group of that name: its steel and brass in one mesh, its wood in another.
function built(name, steel, wood = []) {
  const g = new THREE.Group(); g.name = name;
  for (const m of [...steel, ...wood]) m.userData.finish = finishOf(m);
  if (steel.length) g.add(new THREE.Mesh(bakeParts(steel), metal));
  if (wood.length) g.add(new THREE.Mesh(bakeParts(wood), timber));
  return g;
}

// The revolvers. Frame and grip are traced from painted guns (see gunshapes.js); the barrel stays round. Each look says
// where its painted cylinder sits, so that the cylinder (a part of its own, it turns) fills the frame's window, and
// where the hammer, the guard and the screws are on that frame. window: [z0, y0, z1, y1]; the rest [y, z] pairs, metres.
const SAA = {
  shape: 'revolver', frameWidth: 0.032, window: [-0.063, -0.014, 0.015, 0.056], cylinder: { at: [0.021, -0.024], radius: 0.0343, length: 0.076 },
  hammer: [0.022, 0.044], guard: [0.031, -0.035, 0.008], trigger: [0.014, -0.034], pins: [[-0.024, 0.03], [-0.024, -0.05], [0.018, 0.046]], gripScrew: [-0.075, 0.104],
  barrel: color => [tube(0.0145, 0.0158, 0.262, color, 0, 0.042, -0.194, 28), rod(0.0092, 0.004, DARK, 0, 0.042, -0.3245, 16),          // barrel and bore
    tube(0.0082, 0.0082, 0.16, GUNMETAL, 0, 0.015, -0.142, 16), rod(0.0105, 0.014, GUNMETAL, 0, 0.015, -0.228, 16),                      // ejector rod
    box(0.006, 0.02, 0.13, GUNMETAL, 0, 0.028, -0.13), plate([[-0.322, 0.055], [-0.294, 0.055], [-0.29, 0.077], [-0.316, 0.067]], 0.005, BRASS, 0.001),
    box(0.008, 0.004, 0.016, DARK, 0, 0.066, 0.012)],                                                                                  // front sight, rear sight notch
};
// The Walker: open on top, a lug under the barrel with the loading lever, a long fat cylinder, a heavy octagonal barrel.
const WALKER = {
  shape: 'walker', frameWidth: 0.036, window: null, cylinder: { at: [0.021, -0.044], radius: 0.04, length: 0.094 },
  hammer: [0.021, 0.026], guard: [0.031, -0.04, -0.006], trigger: [0.006, -0.038], pins: [[-0.015, 0.031], [-0.031, 0.004], [0.024, -0.183], [0.032, -0.133]], gripScrew: null,
  barrel: color => [faceted(tube(0.0195, 0.021, 0.3, color, 0, 0.042, -0.262, 8)), rod(0.011, 0.004, DARK, 0, 0.042, -0.4125, 12),
    tube(0.0055, 0.0055, 0.2, GUNMETAL, 0, 0.013, -0.3, 12), box(0.007, 0.012, 0.03, GUNMETAL, 0, 0.018, -0.392),                       // loading lever and its catch
    plate([[-0.408, 0.062], [-0.38, 0.062], [-0.376, 0.086], [-0.402, 0.076]], 0.006, BRASS, 0.001)],
};
// How a revolver is finished: blued with a walnut grip, or nickel with pearl (the twin Colts).
const BLUED_LOOK = { ...SAA, barrel: SAA.barrel(STEEL), frame: '#474b54', grip: WALNUT, cylinder: { ...SAA.cylinder, color: STEEL } };
const NICKEL_LOOK = { ...SAA, barrel: SAA.barrel('#a9adb3'), frame: '#b3b6bb', grip: '#e9e2d2', cylinder: { ...SAA.cylinder, color: '#b9bcc1' } };
const WALKER_LOOK = { ...WALKER, barrel: WALKER.barrel(GUNMETAL), frame: '#4a4d55', grip: WALNUT, cylinder: { ...WALKER.cylinder, color: STEEL } };
function revolver(sleeve, look = BLUED_LOOK) {
  const { frame: outline, grip } = SHAPES[look.shape];
  const frame = built('frame', [
    ...look.barrel,
    plate(outline, look.frameWidth, look.frame, 0.005, look.window && rounded(...look.window, 0.004)),                              // frame and grip frame
    guard(look.guard[0], 0.0042, BRASS, look.guard[1], look.guard[2], 1.12), trigger(...look.trigger),
    ...look.pins.map(([y, z]) => pin(0.0045, look.frameWidth + 0.003, STEEL, 0, y, z)),
  ], [
    plate(grip, 0.046, look.grip, 0.006), ...(look.gripScrew ? [pin(0.005, 0.05, BRASS_DARK, 0, ...look.gripScrew)] : []),        // grip panels
  ]);
  const chambers = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, b = a + Math.PI / 6;
    chambers.push(box(0.017, 0.002, 0.05, '#4c5057', Math.cos(b) * 0.0436, Math.sin(b) * 0.0436, -0.014, 0, 0, b - Math.PI / 2),          // flutes
      box(0.006, 0.002, 0.008, DARK, Math.cos(a) * 0.0436, Math.sin(a) * 0.0436, 0.026, 0, 0, a - Math.PI / 2),                           // bolt notches
      rod(0.0092, 0.002, DARK, Math.cos(a) * 0.027, Math.sin(a) * 0.027, -0.0385, 14), rod(0.0098, 0.006, BRASS, Math.cos(a) * 0.027, Math.sin(a) * 0.027, 0.039, 14));
  }
  // Built at one size and scaled to the painted one.
  const c = look.cylinder, cylinder = built('cylinder', [tube(0.044, 0.044, 0.076, c.color, 0, 0, 0, 36), rod(0.006, 0.092, GUNMETAL, 0, 0, -0.006, 12), ...chambers]);
  cylinder.position.set(0, c.at[0], c.at[1]); cylinder.scale.set(c.radius / 0.044, c.radius / 0.044, c.length / 0.076);
  const hammer = built('hammer', [plate([[-0.007, -0.006], [0.008, -0.006], [0.014, 0.028], [0.034, 0.046], [0.03, 0.056], [0.006, 0.05], [-0.007, 0.03]], 0.012, GUNMETAL, 0.002),
    box(0.014, 0.004, 0.012, DARK, 0, 0.052, 0.026, -0.3)]); hammer.position.set(0, look.hammer[0], look.hammer[1]);
  return [frame, cylinder, hammer, grasp('hand-right', revolverHold(look), [0.16, -0.3, 0.46], sleeve), loader([-0.06, -0.01, 0.06], [-0.3, -0.34, 0.4], sleeve, BRASS)];
}
// The hand round a revolver's grip and frame: three fingers under the guard, the first one through it round the
// trigger, the thumb along the far side of the frame. side -1: the left hand.
function revolverHold(look, side = 1) {
  const { frame, grip } = SHAPES[look.shape], c = look.cylinder, [tz, ty] = look.trigger;
  const plates = [{ outline: grip, width: 0.046 }, { outline: frame, width: look.frameWidth }];
  const below = look.guard[1] - look.guard[0] - 0.0042 - 0.014;
  return {
    levels: sections(plates, 'y', [below, below - 0.024, below - 0.048]), index: sections(plates.slice(0, 1), 'y', [ty - 0.016])[0], trigger: [tz, ty],
    thumb: sections(plates.slice(0, 1), 'y', [ty + 0.012])[0], side, avoid: [...plates, { bar: { y: c.at[0], r: c.radius, z: [c.at[1] - c.length / 2, c.at[1] + c.length / 2] } }],
  };
}
// The lever-action rifles. Receiver, stock and butt plate are traced from painted guns (see gunshapes.js); barrel,
// magazine and fore-end stay round, and the lever (a part of its own) and the hands sit where the painting has them.
// receiver and foreEnd: [front, back] in z; lever: [y, z]; hammer: how far its spur sits behind the Winchester's.
const WINCHESTER = {
  shape: 'rifle', octagon: true, magazine: true, receiver: [-0.072, 0.146], foreEnd: [-0.321, -0.072], cap: -0.335, band: -0.259,
  sidePlate: rounded(-0.006, 0.004, 0.087, 0.05, 0.01), pins: [[0.024, 0.084], [-0.01, 0.052], [-0.003, 0.117]], hammer: 0, trigger: [0.088, -0.012], lever: [-0.012, 0.032],
};
// The rifle hands. The right one round the wrist of the stock, just behind the lever (which swings down and forward,
// away from it); the left one under the fore-end. `short`: how much the gun is squeezed along its length (the carbine:
// everything but the lever, which only moves with the receiver). lever: its outline about its pin, and where the pin
// is ([y, z]); foreEnd: { y, r, z: [front, back] }; under: the other round bars there (barrel, magazine).
// Both hands keep out of all of it, the lever as it turns (on: 'lever'), as the left hand reloads at the receiver.
function rifleHands(sleeve, { stock, receiver, lever, foreEnd, under, short = 1, elbows }) {
  const squeeze = outline => outline.map(([z, y]) => [z * short, y]);
  const plates = [stock, receiver].map(p => ({ ...p, outline: squeeze(p.outline) }));
  const held = { outline: shifted(lever.outline, lever.at[1] * short, lever.at[0]), width: lever.width, on: 'lever' };
  const z = [foreEnd.z[0] * short, foreEnd.z[1] * short], bars = [{ bar: { ...foreEnd, z } }, ...under.map(b => ({ bar: { ...b, z: [b.z[0] * short, b.z[1] * short] } }))];
  const avoid = [...plates, held, ...bars], behind = Math.max(...held.outline.map(([z]) => z)) + 0.02;
  const right = grasp('hand-right', {
    along: 'z', levels: sections(plates, 'z', [0, 1, 2, 3].map(i => behind + i * 0.024)), thumb: sections(plates, 'z', [behind - 0.008])[0], avoid,
  }, elbows[0], sleeve);
  const left = cradle('hand-left', { z: (z[0] * 0.75 + z[1] * 0.25), bottom: foreEnd.y - foreEnd.r, half: foreEnd.r, top: foreEnd.y + 0.024 }, elbows[1], sleeve, avoid);
  return [right, left];
}
function rifle(sleeve, look = WINCHESTER, short = 1) {
  const { receiver, stock, butt } = SHAPES[look.shape], [front, back] = look.receiver, middle = (front + back) / 2, barrel = 0.69 + front + 0.01;
  const body = built('frame', [
    look.octagon ? faceted(tube(0.0165, 0.0182, barrel, BLUED, 0, 0.04, -0.69 + barrel / 2, 8)) : tube(0.0155, 0.0165, barrel, BLUED, 0, 0.04, -0.69 + barrel / 2, 24),
    rod(0.0085, 0.004, DARK, 0, 0.04, -0.6885, 12),                                                                              // barrel, into the receiver, and bore
    ...(look.magazine ? [tube(0.0125, 0.0125, 0.5, GUNMETAL, 0, 0.008, -0.385, 18), rod(0.0138, 0.012, BRASS, 0, 0.008, -0.632, 18),   // magazine under it
      box(0.008, 0.03, 0.016, BLUED, 0, 0.024, -0.6), box(0.008, 0.03, 0.016, BLUED, 0, 0.024, -0.44)] : []),
    plate([[-0.682, 0.056], [-0.656, 0.056], [-0.652, 0.078], [-0.676, 0.068]], 0.005, BRASS, 0.001),                            // front sight
    plate([[-0.14, 0.058], [-0.1, 0.058], [-0.098, 0.078], [-0.106, 0.078], [-0.112, 0.066]], 0.016, DARK, 0.001),               // rear sight
    ...(look.cap ? [tube(0.0305, 0.0305, 0.028, BRASS, 0, 0.008, look.cap, 22)] : []), tube(0.031, 0.031, 0.012, BLUED, 0, 0.008, look.band, 22),   // fore-end cap, band
    plate(receiver, 0.056, BRASS, 0.006),
    ...(look.sidePlate ? [plate(look.sidePlate, 0.06, '#b08f2c', 0.002)] : []),
    ...look.pins.map(([y, z], i) => pin(i ? 0.004 : 0.005, 0.063, BRASS_DARK, 0, y, z)),
    box(0.004, 0.016, 0.04, BRASS_DARK, 0.029, 0.018, middle), box(0.026, 0.004, 0.07, DARK, 0, 0.058, middle),                 // loading gate, ejection port
    plate([[0.075, 0.05], [0.091, 0.05], [0.1, 0.064], [0.113, 0.068], [0.11, 0.076], [0.09, 0.07]].map(([z, y]) => [z + look.hammer, y]), 0.012, GUNMETAL, 0.002),
    trigger(...look.trigger),
    plate(butt, 0.05, BLUED, 0.001),                                                                                             // butt plate
  ], [
    tube(0.027, 0.0295, look.foreEnd[1] - look.foreEnd[0], WOOD_LIGHT, 0, 0.007, (look.foreEnd[0] + look.foreEnd[1]) / 2, 22),
    plate(stock, 0.05, WALNUT, 0.014),
  ]);
  const loop = rounded(0, -0.062, 0.176, -0.002, 0.022), lever = built('lever', [plate(loop, 0.014, BLUED, 0.004, rounded(0.012, -0.05, 0.164, -0.014, 0.014)), box(0.012, 0.012, 0.05, BLUED, 0, -0.004, -0.02)]);
  lever.position.set(0, look.lever[0], look.lever[1]);
  const hands = rifleHands(sleeve, {
    stock: { outline: stock, width: 0.05 }, receiver: { outline: receiver, width: 0.056 }, lever: { outline: loop, at: look.lever, width: 0.014 },
    foreEnd: { y: 0.007, r: 0.0295, z: look.foreEnd }, under: [{ y: 0.04, r: 0.0182, z: [-0.69, front] }, ...(look.magazine ? [{ y: 0.008, r: 0.0138, z: [-0.635, -0.135] }] : [])], short, elbows: [[0.17, -0.3, 0.52], [-0.27, -0.3, 0.16]],
  });
  return [body, lever, ...hands];
}
// An outline made deeper: everything below `from` stretched down k times as far.
const deeper = (outline, from, k) => outline.map(([z, y]) => [z, y < from ? from + (y - from) * k : y]);
// Stock, butt pad and fore-end traced from a painted coach gun (see gunshapes.js); receiver and barrels as built.
function shotgun(sleeve) {
  const { stock, butt, foreEnd } = SHAPES.shotgun;
  const body = [[-0.055, 0.056], [0.07, 0.056], [0.1, 0.03], [0.1, -0.02], [0.07, -0.04], [-0.055, -0.04]];
  const receiver = built('frame', [
    plate(body, 0.104, STEEL, 0.01),                                                                                             // back to where the stock begins
    plate(rounded(-0.04, -0.016, 0.075, 0.04, 0.014), 0.109, '#878c96', 0.002),                                                  // lock plates
    pin(0.005, 0.112, GUNMETAL, 0, 0.026, -0.022), pin(0.005, 0.112, GUNMETAL, 0, -0.002, 0.044),
    box(0.012, 0.006, 0.055, BLUED, 0.004, 0.06, 0.04, 0, 0.3, 0), rod(0.008, 0.008, BLUED, 0, 0.06, 0.016, 12),                 // top lever
    guard(0.03, 0.0045, BLUED, -0.042, 0.052, 1.4), trigger(0.036, -0.04, -0.007), trigger(0.058, -0.04, 0.007),
    plate(butt, 0.058, DARK, 0.002),                                                                                             // butt pad
  ], [
    plate(stock, 0.058, WALNUT, 0.016),
  ]);
  const cock = x => [plate([[-0.006, -0.006], [0.006, -0.006], [0.01, 0.02], [0.026, 0.034], [0.022, 0.043], [0.002, 0.036], [-0.006, 0.02]], 0.012, GUNMETAL, 0.002, null, x)];
  const hammer = built('hammer', [...cock(-0.034), ...cock(0.034)]); hammer.position.set(0, 0.05, 0.06);
  // Everything in front of the hinge tips down together when the gun is broken open. The fore-end is painted under
  // slimmer barrels: it is moved so that it hangs below these, deeper and wider, its back just short of the receiver.
  const hinge = [-0.052, -0.004], back = Math.max(...foreEnd.map(([z]) => z));
  const forend = shifted(deeper(foreEnd, 0.045, 1.6), -0.06 - back - hinge[0], -0.029 - hinge[1]), grip = plate(forend, 0.112, WOOD_LIGHT, 0.02);
  const barrels = built('barrels', [
    tube(0.0265, 0.03, 0.5, BLUED, -0.03, 0.038, -0.25, 28), tube(0.0265, 0.03, 0.5, BLUED, 0.03, 0.038, -0.25, 28),
    rod(0.021, 0.004, DARK, -0.03, 0.038, -0.5005, 18), rod(0.021, 0.004, DARK, 0.03, 0.038, -0.5005, 18),
    box(0.012, 0.008, 0.49, DARK, 0, 0.066, -0.25), box(0.012, 0.012, 0.49, GUNMETAL, 0, 0.018, -0.25),                          // ribs
    part(new THREE.SphereGeometry(0.0055, 12, 8), BRASS, 0, 0.074, -0.49),                                                      // bead
    tube(0.031, 0.031, 0.012, DARK, -0.03, 0.038, -0.006, 28), tube(0.031, 0.031, 0.012, DARK, 0.03, 0.038, -0.006, 28),       // breech, a dark joint
  ], [grip]);
  const shells = solid('shells', [rod(0.022, 0.065, '#b3262a', -0.03, 0.038, 0.02), rod(0.022, 0.065, '#b3262a', 0.03, 0.038, 0.02), rod(0.023, 0.016, BRASS, -0.03, 0.038, 0.052), rod(0.023, 0.016, BRASS, 0.03, 0.038, 0.052)]);
  shells.visible = false; barrels.add(shells); barrels.position.set(0, hinge[1], hinge[0]);
  // Right hand round the wrist behind the guard, left hand under the fore-end (where it is in the gun, not the barrels).
  // Both keep out of all of it, the fore-end and barrels as they tip open (on: 'barrels').
  const plates = [{ outline: stock, width: 0.058 }, { outline: body, width: 0.104 }], behind = 0.052 + 0.03 * 1.4 + 0.0045 + 0.025;
  const wood = { outline: shifted(forend, hinge[0], hinge[1]), width: 0.112, on: 'barrels' }, z = -0.2, [bottom] = span(wood.outline, 'z', z);
  const tubes = [-0.03, 0.03].map(x => ({ bar: { x, y: 0.038 + hinge[1], r: 0.03, z: [-0.5 + hinge[0], hinge[0]] }, on: 'barrels' }));
  const avoid = [...plates, wood, ...tubes];
  const right = grasp('hand-right', {
    along: 'z', levels: sections(plates, 'z', [0, 1, 2, 3].map(i => behind + i * 0.024)), thumb: sections(plates, 'z', [behind + 0.04])[0], avoid,
  }, [0.17, -0.3, 0.5], sleeve);
  const left = cradle('hand-left', { z, bottom, half: wood.width / 2, top: 0.016 }, [-0.27, -0.3, 0.19], sleeve, avoid);
  return [receiver, hammer, barrels, right, left];
}
function knife(sleeve) {
  // Bowie blade: straight spine, clipped point, curved belly. Drawn in (forward, up) and turned to face down -z.
  const s = new THREE.Shape();
  s.moveTo(0, -0.028); s.lineTo(0.2, -0.032); s.quadraticCurveTo(0.33, -0.026, 0.37, 0.022); s.quadraticCurveTo(0.31, 0.012, 0.25, 0.03); s.lineTo(0, 0.03); s.closePath();
  const flat = part(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), '#d7dde2', 0.006, 0.022, 0.03); flat.rotation.y = Math.PI / 2;
  const blade = solid('blade', [flat, box(0.014, 0.007, 0.21, '#8d949c', 0, 0.041, -0.09), box(0.04, 0.1, 0.022, BRASS, 0, 0.022, 0.04),
    rod(0.022, 0.15, '#4a3320', 0, 0.012, 0.126), rod(0.025, 0.012, DARK, 0, 0.012, 0.09), rod(0.025, 0.012, DARK, 0, 0.012, 0.155), rod(0.028, 0.028, BRASS, 0, 0.012, 0.215)]);
  // Held round the handle behind the guard, the thumb along its top.
  const handle = z => ({ c: [z, 0.012], d: 0.022, hw: 0.022, round: true });
  const hold = { along: 'z', levels: [0.067, 0.094, 0.121, 0.148].map(handle), thumb: handle(0.1),
    avoid: [{ bar: { y: 0.012, r: 0.022, z: [0.051, 0.229] } }, { outline: rounded(0.029, -0.028, 0.051, 0.072, 0.001), width: 0.04 }] };   // handle and pommel, guard
  return [blade, grasp('hand-right', hold, [0.18, -0.26, 0.46], sleeve)];
}
function dynamite(sleeve) {
  const stick = (x, z) => [part(new THREE.CylinderGeometry(0.028, 0.028, 0.25, 12), '#c0262a', x, 0.04, z), part(new THREE.CylinderGeometry(0.029, 0.029, 0.012, 12), '#e8d9b5', x, 0.171, z)];
  const sticks = solid('frame', [...stick(-0.026, 0), ...stick(0.026, 0), ...stick(0, -0.042),
    box(0.116, 0.03, 0.098, '#2a1a0e', 0, 0.085, -0.014), box(0.116, 0.022, 0.098, '#2a1a0e', 0, -0.05, -0.014)]);
  const curve = new THREE.CatmullRomCurve3([[0, 0.175, -0.02], [-0.015, 0.215, -0.02], [-0.055, 0.225, -0.005], [-0.075, 0.2, 0.01]].map(p => new THREE.Vector3(...p)));
  const fuse = solid('fuse', [part(new THREE.TubeGeometry(curve, 10, 0.006, 5), '#2b2b2b')]);
  const spark = new THREE.Group(); spark.name = 'spark'; spark.position.set(-0.075, 0.2, 0.01);
  spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.018), new THREE.MeshBasicMaterial({ color: '#ffe36b' })), new THREE.Mesh(new THREE.OctahedronGeometry(0.012), new THREE.MeshBasicMaterial({ color: '#ff7a1a' })));
  spark.children[1].rotation.set(0.8, 0.8, 0);
  // Held round the middle, between the two ties: the three sticks as one round bundle.
  /** @type {any[]} */
  const avoid = [[-0.026, 0], [0.026, 0], [0, -0.042]].map(([x, z]) => ({ post: { x, z, r: 0.028, y: [-0.085, 0.165] } }));
  const bundle = () => 0.058;
  avoid.push({ outline: rounded(-0.063, 0.07, 0.035, 0.1, 0.001), width: 0.116 }, { outline: rounded(-0.063, -0.061, 0.035, -0.039, 0.001), width: 0.116 });
  const hold = { levels: rings(-0.014, [0.05, 0.026, 0.002, -0.022], bundle), thumb: rings(-0.014, [0.052], bundle)[0], avoid };
  return [sticks, fuse, spark, grasp('hand-right', hold, [0.18, -0.3, 0.38], sleeve)];
}
// A bottle held round its body, below the shoulder; r: its widest (the label).
const bottleHold = r => ({ levels: rings(0, [0.03, 0.006, -0.018, -0.042], () => r + 0.001), thumb: rings(0, [0.04], () => r + 0.001)[0], avoid: [{ post: { x: 0, z: 0, r, y: [-0.06, 0.12] } }] });
function bottle(sleeve) {
  const tube = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 14), color, 0, y, 0);
  const glass = solid('frame', [tube(0.045, 0.045, 0.18, '#b5651d', 0.03), tube(0.017, 0.045, 0.045, '#b5651d', 0.142), tube(0.017, 0.017, 0.05, '#d99a4e', 0.188),
    tube(0.02, 0.02, 0.022, '#c9a227', 0.222), tube(0.0465, 0.0465, 0.075, '#f3e3c3', 0.02), tube(0.047, 0.047, 0.012, '#8a2a1a', 0.035)]);
  return [glass, grasp('hand-right', bottleHold(0.0465), [0.16, -0.3, 0.4], sleeve)];
}

// ---- the newer guns: most are one of the above, made heavier, shorter or longer ----
// A heavier, longer revolver with a bigger cylinder.
const walker = sleeve => revolver(sleeve, WALKER_LOOK);
// A revolver in each hand: the second one is the first, moved across and held the other way round. Nickel and pearl.
function colts(sleeve) {
  const [frame, cylinder, hammer, right] = revolver(sleeve, NICKEL_LOOK);
  const first = new THREE.Group(); first.name = 'first'; first.add(frame, cylinder, hammer, right);          // each gun kicks on its own
  const second = new THREE.Group(); second.name = 'second'; second.position.x = -0.46;
  second.add(frame.clone(), cylinder.clone(), hammer.clone(), grasp('hand-second', revolverHold(NICKEL_LOOK, -1), [-0.16, -0.3, 0.46], sleeve));
  second.children[1].name = 'cylinder-second';
  return [first, second];
}
function sawedoff(sleeve) {
  const body = [[-0.055, 0.056], [0.05, 0.056], [0.08, 0.03], [0.08, -0.02], [0.05, -0.04], [-0.055, -0.04]];
  const grip = [[0.072, 0.03], [0.11, 0.012], [0.16, -0.05, 0.19, -0.13], [0.17, -0.165], [0.12, -0.16], [0.11, -0.09, 0.07, -0.042]];
  const receiver = built('frame', [
    plate(body, 0.104, STEEL, 0.01),
    pin(0.005, 0.112, GUNMETAL, 0, 0.026, -0.022), guard(0.03, 0.0045, BLUED, -0.042, 0.052, 1.4), trigger(0.036, -0.04, -0.007), trigger(0.058, -0.04, 0.007),
  ], [
    plate(grip, 0.056, WALNUT, 0.016),                                                                                           // a pistol grip, no stock
  ]);
  const hammer = built('hammer', [-0.034, 0.034].map(x => plate([[-0.006, -0.006], [0.006, -0.006], [0.01, 0.02], [0.026, 0.034], [0.022, 0.043], [0.002, 0.036], [-0.006, 0.02]], 0.012, GUNMETAL, 0.002, null, x))); hammer.position.set(0, 0.05, 0.06);
  const barrels = built('barrels', [
    tube(0.029, 0.031, 0.24, BLUED, -0.031, 0.038, -0.12, 28), tube(0.029, 0.031, 0.24, BLUED, 0.031, 0.038, -0.12, 28),
    rod(0.023, 0.004, DARK, -0.031, 0.038, -0.2405, 18), rod(0.023, 0.004, DARK, 0.031, 0.038, -0.2405, 18), box(0.012, 0.008, 0.23, DARK, 0, 0.067, -0.12),
  ], [tube(0.034, 0.036, 0.11, WOOD_LIGHT, 0, 0.004, -0.11, 18)]);
  const shells = solid('shells', [rod(0.022, 0.065, '#b3262a', -0.031, 0.038, 0.02), rod(0.022, 0.065, '#b3262a', 0.031, 0.038, 0.02)]);
  shells.visible = false; barrels.add(shells); barrels.position.set(0, -0.004, -0.052);
  // Held like a pistol (one hand: the other one fetches shells): three fingers under the guard, the first round the front trigger.
  const plates = [{ outline: grip, width: 0.056 }, { outline: body, width: 0.104 }], below = -0.042 - 0.03 - 0.0045 - 0.014;
  const hold = { levels: sections(plates, 'y', [below, below - 0.024, below - 0.048]), index: sections(plates, 'y', [-0.056])[0], trigger: [0.036, -0.04], thumb: sections(plates, 'y', [-0.03])[0], avoid: plates };
  return [receiver, hammer, barrels, grasp('hand-right', hold, [0.17, -0.3, 0.46], sleeve)];
}
// Short, for the saddle, with the ring it hangs by.
function carbine(sleeve) {
  const short = 0.82, [body, lever, right, left] = rifle(sleeve, WINCHESTER, short);
  body.scale.z = short; lever.position.z *= short;                                                         // the hands were placed on the short gun
  const ring = part(new THREE.TorusGeometry(0.022, 0.004, 8, 18), BRASS, -0.031, 0.012, 0.07); ring.rotation.y = Math.PI / 2;
  body.add(...built('ring', [ring]).children);
  return [body, lever, right, left];
}
// The heavy repeater: a long brass magazine tube along the round barrel, a deep brass receiver, a thick stock with a
// brass butt plate. Receiver, stock and butt plate are traced (see gunshapes.js) and drawn deeper than painted: the
// receiver stands well below the magazine, the stock is heavier. The lever, hammer and hands work as on the Winchester.
function evans(sleeve) {
  const { receiver, stock, butt } = SHAPES.evans, front = -0.095, barrel = 0.69 + front + 0.01, mag = [-0.684, -0.2];
  const body = built('frame', [
    tube(0.0165, 0.0178, barrel, BLUED, 0, 0.04, -0.69 + barrel / 2, 24), rod(0.0085, 0.004, DARK, 0, 0.04, -0.6885, 12),     // round barrel and bore
    tube(0.0138, 0.0138, mag[1] - mag[0], BRASS, 0, 0.006, (mag[0] + mag[1]) / 2, 20), rod(0.0105, 0.004, BRASS_DARK, 0, 0.006, -0.6855, 16),   // brass magazine
    plate(rounded(-0.61, -0.011, -0.594, 0.06, 0.005), 0.04, BLUED, 0.003),                                                      // band round barrel and magazine
    plate(rounded(-0.366, -0.015, -0.33, 0.052, 0.008), 0.05, BRASS, 0.004),                                                     // fore-end cap
    plate([[-0.682, 0.056], [-0.656, 0.056], [-0.652, 0.078], [-0.676, 0.068]], 0.005, BRASS, 0.001),                            // front sight
    plate([[-0.2, 0.057], [-0.16, 0.057], [-0.158, 0.077], [-0.166, 0.077], [-0.172, 0.065]], 0.016, DARK, 0.001),              // rear sight
    plate(deeper(receiver, 0.03, 1.4), 0.068, BRASS, 0.008),
    pin(0.0055, 0.071, BRASS_DARK, 0, 0.028, -0.068), pin(0.0045, 0.071, BRASS_DARK, 0, 0.0, 0.07), pin(0.0045, 0.071, BRASS_DARK, 0, 0.034, 0.05),
    box(0.004, 0.018, 0.045, BRASS_DARK, 0.034, 0.012, 0.0), box(0.026, 0.004, 0.07, DARK, 0, 0.06, -0.03),                    // loading gate, ejection port
    plate([[0.065, 0.048], [0.081, 0.048], [0.09, 0.062], [0.103, 0.066], [0.1, 0.074], [0.08, 0.068]], 0.012, GUNMETAL, 0.002), // hammer
    trigger(0.084, -0.022),
    plate(deeper(butt, -0.03, 1.15), 0.062, BRASS, 0.002),                                                                       // butt plate
  ], [
    tube(0.03, 0.031, 0.236, WALNUT, 0, 0.012, -0.212, 22),                                                                      // fore-end round barrel and magazine
    plate(deeper(stock, -0.03, 1.15), 0.062, WALNUT, 0.018),
  ]);
  const loop = rounded(0, -0.066, 0.18, -0.002, 0.024), lever = built('lever', [plate(loop, 0.016, BLUED, 0.004, rounded(0.013, -0.053, 0.167, -0.015, 0.015)), box(0.014, 0.012, 0.05, BLUED, 0, -0.004, -0.02)]);
  lever.position.set(0, -0.026, 0.03);
  const hands = rifleHands(sleeve, {
    stock: { outline: deeper(stock, -0.03, 1.15), width: 0.062 }, receiver: { outline: deeper(receiver, 0.03, 1.4), width: 0.068 }, lever: { outline: loop, at: [-0.026, 0.03], width: 0.016 },
    foreEnd: { y: 0.012, r: 0.031, z: [-0.33, -0.094] }, under: [{ y: 0.04, r: 0.0178, z: [-0.69, front] }, { y: 0.006, r: 0.0138, z: mag }], elbows: [[0.17, -0.3, 0.52], [-0.27, -0.3, 0.16]],
  });
  return [body, lever, ...hands];
}
// Long and heavy, with a brass scope along the top.
function buffalo(sleeve) {
  const parts = rifle(sleeve), [body] = parts;
  body.add(...built('heavy', [faceted(tube(0.023, 0.025, 0.81, GUNMETAL, 0, 0.04, -0.465, 8)), rod(0.011, 0.004, DARK, 0, 0.04, -0.872, 12),
    tube(0.019, 0.016, 0.42, BRASS, 0, 0.108, -0.13, 18), rod(0.023, 0.03, BRASS_DARK, 0, 0.108, -0.33, 18), rod(0.021, 0.03, BRASS_DARK, 0, 0.108, 0.07, 18),
    box(0.012, 0.036, 0.016, DARK, 0, 0.078, -0.24), box(0.012, 0.036, 0.016, DARK, 0, 0.078, -0.02)]).children);
  return parts;
}
// The hand that draws a bow: the back of the hand towards you and three fingers hooked round the string, the arrow
// between the first and the second. Nothing like a grip. `at` is where the fingers meet the string.
function stringHand(name, at, elbow, sleeve) {
  const [x, y, z] = at, skin = [palm(0.065, 0.045, 0.085, x + 0.034, y - 0.004, z + 0.085)];
  [0.04, -0.004, -0.04].forEach(h => {         // forward from the knuckles, then the tips curl back round the string
    skin.push(...finger([x + 0.026, y + h, z + 0.05], [x + 0.016, y + h, z + 0.004], 0.0135, 0.0125, SKIN), ...finger([x + 0.016, y + h, z + 0.004], [x - 0.004, y + h - 0.006, z + 0.026], 0.0125, 0.0108, SKIN_DARK));
  });
  skin.push(...finger([x + 0.05, y + 0.03, z + 0.1], [x + 0.036, y + 0.052, z + 0.08], 0.02, 0.014, SKIN));      // the thumb folded out of the way
  const wrist = [x + 0.06, y - 0.03, z + 0.15], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x + 0.05, y - 0.01, z + 0.11], wrist, 0.04, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}
// The hand that holds a bow: closed round the handle, the knuckles in front and the thumb alongside, not on top.
function bowHand(name, at, elbow, sleeve) {
  const [x, y, z] = at, skin = [palm(0.04, 0.1, 0.09, x - 0.038, y, z + 0.01)];
  for (let i = 0; i < 4; i++) {
    const h = y + 0.036 - i * 0.026;
    skin.push(...finger([x - 0.044, h, z - 0.03], [x + 0.022, h, z - 0.044], 0.0135, 0.0125, SKIN), ...finger([x + 0.022, h, z - 0.044], [x + 0.04, h, z - 0.006], 0.0125, 0.0108, SKIN_DARK));
  }
  skin.push(...finger([x - 0.04, y + 0.04, z + 0.03], [x + 0.012, y + 0.036, z + 0.036], 0.021, 0.014, SKIN));      // the thumb across the back of the handle
  const wrist = [x - 0.05, y - 0.04, z + 0.07], forearm = arm(wrist, elbow, sleeve);
  skin.push(...bone([x - 0.04, y - 0.01, z + 0.03], wrist, 0.04, 0.034, SKIN, 12), ...forearm.skin);
  const g = solid(name, skin); g.add(forearm.mesh); return g;
}
function bow(sleeve) {
  const limbs = new THREE.CatmullRomCurve3([[0, 0.36, 0.02], [0, 0.22, -0.09], [0, 0, -0.12], [0, -0.22, -0.09], [0, -0.36, 0.02]].map(p => new THREE.Vector3(...p)));
  const frame = solid('frame', [part(new THREE.TubeGeometry(limbs, 24, 0.014, 8), WALNUT), box(0.036, 0.1, 0.03, '#2a1a0e', 0, 0, -0.12),
    box(0.003, 0.72, 0.003, '#e8d9b5', 0, 0, 0.02)]);
  const arrow = solid('arrow', [rod(0.006, 0.52, WOOD_LIGHT, 0.016, 0.02, -0.14, 8), tube(0.001, 0.016, 0.05, STEEL, 0.016, 0.02, -0.425, 8),
    box(0.002, 0.04, 0.07, '#b3262a', 0.016, 0.02, 0.085)]);
  return [frame, arrow, bowHand('hand-right', [0, 0, -0.105], [-0.2, -0.3, 0.24], sleeve), stringHand('hand-left', [0.016, 0.02, 0.1], [0.3, -0.28, 0.5], sleeve)];
}
// ---- things to throw and to set ----
function smokepot(sleeve) {
  const pot = solid('frame', [ball(0.07, '#8a5030', 0, 0.035, 0, 1, 0.95, 1, 16, 12), part(new THREE.CylinderGeometry(0.032, 0.038, 0.045, 14), '#6b3a22', 0, 0.11, 0),
    part(new THREE.CylinderGeometry(0.072, 0.072, 0.014, 16), '#3a2418', 0, 0.035, 0), box(0.006, 0.05, 0.006, '#d8cfbc', 0.008, 0.155, 0)]);
  const spark = new THREE.Group(); spark.name = 'spark'; spark.position.set(0.008, 0.19, 0);
  spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.016), new THREE.MeshBasicMaterial({ color: '#cfc6b4' })));
  // Cupped from below: the fingers follow the ball in.
  const across = y => Math.max(0.018, Math.sqrt(Math.max(0, 0.07 ** 2 - ((y - 0.035) / 0.95) ** 2)));
  const hold = { levels: rings(0, [0.012, -0.008, -0.026, -0.042], across), thumb: rings(0, [0.012], across)[0], avoid: [{ ball: { at: [0, 0.035, 0], r: 0.07 } }, { post: { x: 0, z: 0, r: 0.072, y: [0.028, 0.042] } }] };
  return [pot, spark, grasp('hand-right', hold, [0.18, -0.3, 0.38], sleeve)];
}
function firebottle(sleeve) {
  const round = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 14), color, 0, y, 0);
  const glass = solid('frame', [round(0.042, 0.042, 0.17, '#3f6b3a', 0.03), round(0.016, 0.042, 0.045, '#3f6b3a', 0.137), round(0.016, 0.016, 0.05, '#5a8a4a', 0.182),
    round(0.043, 0.043, 0.06, '#d8cfbc', 0.02), box(0.03, 0.05, 0.02, '#c9a06a', 0.006, 0.222, 0), box(0.016, 0.06, 0.012, '#c9a06a', 0.028, 0.19, 0)]);
  const spark = new THREE.Group(); spark.name = 'spark'; spark.position.set(0.006, 0.27, 0);
  spark.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.03), new THREE.MeshBasicMaterial({ color: '#ffb02a' })), new THREE.Mesh(new THREE.OctahedronGeometry(0.018), new THREE.MeshBasicMaterial({ color: '#ffe36b' })));
  spark.children[1].position.y = 0.02;
  return [glass, spark, grasp('hand-right', bottleHold(0.043), [0.16, -0.3, 0.4], sleeve)];
}
function beartrap(sleeve) {
  const jaw = part(new THREE.TorusGeometry(0.1, 0.011, 8, 24), GUNMETAL, -0.06, 0.04, -0.03); jaw.rotation.x = -0.9;
  const teeth = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const t = part(new THREE.ConeGeometry(0.012, 0.04, 6), STEEL, -0.06 + Math.cos(a) * 0.1, 0.055 + Math.sin(a) * 0.062, -0.03 - Math.sin(a) * 0.078); teeth.push(t); }
  return [solid('frame', [jaw, box(0.21, 0.012, 0.03, STEEL, -0.06, 0.04, -0.03), ...teeth]), fist('hand-right', [0.045, 0.01, 0.02], [0.2, -0.3, 0.4], sleeve)];
}

const BUILD = { revolver, rifle, shotgun, knife, dynamite, bottle, walker, colts, sawedoff, carbine, evans, buffalo, bow, smokepot, firebottle, beartrap };
const MUZZLE = { revolver: [0, 0.038, -0.33], rifle: [0, 0.038, -0.69], shotgun: [0, 0.035, -0.555], knife: [0, 0, -0.3], dynamite: [0, 0.2, 0], bottle: [0, 0.2, 0],
  walker: [0, 0.038, -0.41], colts: [0, 0.038, -0.33], sawedoff: [0, 0.035, -0.295], carbine: [0, 0.038, -0.566], evans: [0, 0.038, -0.69], buffalo: [0, 0.038, -0.875], bow: [0.016, 0.02, -0.45],
  smokepot: [0, 0.2, 0], firebottle: [0, 0.27, 0], beartrap: [0, 0.1, 0] };

export function makeViewModels(sleeveColor) {
  const sleeve = new THREE.MeshLambertMaterial({ color: sleeveColor });
  const root = new THREE.Group(), models = {};
  for (const [id, build] of Object.entries(BUILD)) {
    const g = new THREE.Group(); g.name = id; g.visible = false; g.add(...build(sleeve));
    root.add(g); models[id] = g;
  }
  return { root, models, muzzle: MUZZLE, setSleeve: color => sleeve.color.set(color), setFinish, tick: tickFinish };
}
