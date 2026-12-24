// Rounded building blocks for figures, hands and animals. Each returns coloured parts for bakeParts().
import * as THREE from 'three';
import { part } from './merge.js';

const UP = new THREE.Vector3(0, 1, 0);

// For what is far away: everything made inside `build` is as large as ever, with far fewer sides.
let coarse = false;
export function coarsely(build) { coarse = true; try { return build(); } finally { coarse = false; } }
export const isCoarse = () => coarse;
export const sidesOf = n => (coarse ? Math.max(4, Math.min(6, Math.round(n * 0.45))) : n);

// A ball, or an egg when stretched.
export function ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1, around = 10, down = 7) {
  const m = part(new THREE.SphereGeometry(r, sidesOf(around), coarse ? 4 : down), color, x, y, z); m.scale.set(sx, sy, sz); return m;
}
// A tapered limb from one joint to the next with rounded ends, so two of them meet without a notch.
export function bone(from, to, r0, r1, color, sides = 9) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  sides = sidesOf(sides);
  const tube = part(new THREE.CylinderGeometry(r1, r0, d.length(), sides, 1, true), color);
  tube.position.copy(a).add(b).multiplyScalar(0.5); tube.quaternion.setFromUnitVectors(UP, d.normalize());
  if (coarse) return [tube, ball(r1, color, ...to)];                 // the other end is inside the limb before
  return [tube, ball(r0, color, ...from, 1, 1, 1, sides, 5), ball(r1, color, ...to, 1, 1, 1, sides, 5)];
}
// One smooth tapered form curved through a few joints: a finger, a thumb, a palm. Its cross-sections are ellipses,
// `size(u)` → [half-thickness, half-width] from u = 0 (the base) to 1 (the end), turned so that the thickness faces
// `toward(point)` (what the hand holds) and, if `across` is given, the width runs along it as far as it can. The side
// facing what it holds is flattened (`pad`), the end rounded off (and the base, unless it is buried: base false).
// Coloured per corner: darker down the sides (where fingers meet) and across the inside of each joint, with a lighter
// nail on the back of the tip (`nail`). square < 1 squares the sections off across their width (a palm). Returns
// one part for bakeParts().
export function loft(path, { size, toward, across = null, rings = 8, sides = 8, pad = 0.78, square = 1, base = true, skin, crease, nail = null, sideShade = 0.35 }) {
  const pts = path.map(p => new THREE.Vector3(...p)), curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const lengths = pts.slice(1).map((p, i) => p.distanceTo(pts[i])), total = lengths.reduce((a, b) => a + b, 0);
  const joints = []; lengths.slice(0, -1).reduce((sum, l) => { joints.push((sum + l) / total); return sum + l; }, 0);
  const SKIN = new THREE.Color(skin), CREASE = new THREE.Color(crease), NAIL = nail && new THREE.Color(nail);
  const position = [], color = [], index = [], hint = new THREE.Vector3(), aim = new THREE.Vector3(...toward(path[0]));
  let n = null;
  const frame = (p, t) => {
    hint.fromArray(toward([p.x, p.y, p.z])).sub(p);
    const b = new THREE.Vector3();
    if (across) { b.fromArray(across).addScaledVector(t, -t.dot(b)); }
    if (across && b.lengthSq() > 1e-8) { b.normalize(); const m = new THREE.Vector3().crossVectors(b, t); if (m.dot(hint) < 0) m.negate(); n = m; }
    else {
      const m = hint.clone().addScaledVector(t, -t.dot(hint));
      if (m.lengthSq() > 1e-10) n = m.normalize(); else if (!n) n = new THREE.Vector3().crossVectors(t, aim).normalize();
    }
    return [n.clone(), new THREE.Vector3().crossVectors(t, n).normalize()];
  };
  const ring = (p, /** @type {any[]} */ [nn, bb], /** @type {any[]} */ [rn, rb], u) => {
    for (let k = 0; k < sides; k++) {
      const a = k / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const q = p.clone().addScaledVector(nn, c * rn * (c > 0 ? pad : 1)).addScaledVector(bb, Math.sign(s) * Math.abs(s) ** square * rb);
      position.push(q.x, q.y, q.z);
      const col = SKIN.clone().lerp(CREASE, sideShade * s * s);
      if (c > 0.2 && joints.some(j => Math.abs(j - u) < 0.55 / (rings - 1))) col.lerp(CREASE, 0.5 * c);
      if (NAIL && u > 0.84 && c < -0.45) col.lerp(NAIL, 0.7);
      color.push(col.r, col.g, col.b);
    }
  };
  const point = (q, u) => { position.push(q.x, q.y, q.z); const col = u > 0.5 && NAIL ? SKIN.clone().lerp(NAIL, 0.3) : SKIN; color.push(col.r, col.g, col.b); };
  // base point and two rings rounding the base off, rings along the path, two rounding the end off, the end point
  const t0 = curve.getTangentAt(0), f0 = frame(pts[0], t0), s0 = size(0), r0 = Math.min(...s0), DOME = [[0.45, 0.88], [0.8, 0.55]];
  if (base) {
    point(pts[0].clone().addScaledVector(t0, -r0), 0);
    for (const [back, k] of [...DOME].reverse()) ring(pts[0].clone().addScaledVector(t0, -back * r0), f0, s0.map(v => v * k), 0);
  }
  for (let i = 0; i < rings; i++) { const u = i / (rings - 1), p = curve.getPointAt(u); ring(p, frame(p, curve.getTangentAt(u)), size(u), u); }
  const t1 = curve.getTangentAt(1), f1 = frame(pts[pts.length - 1], t1), s1 = size(1), r1 = Math.min(...s1), end = pts[pts.length - 1];
  for (const [ahead, k] of DOME) ring(end.clone().addScaledVector(t1, ahead * r1), f1, s1.map(v => v * k), 1);
  point(end.clone().addScaledVector(t1, r1), 1);
  // the faces, outwards: base fan, strips, end fan
  const first = base ? 1 : 0, count = rings + 2 + (base ? 2 : 0), last = first + count * sides;
  if (base) for (let k = 0; k < sides; k++) index.push((k + 1) % sides + first, k + first, 0);
  for (let j = 0; j < count - 1; j++) for (let k = 0; k < sides; k++) {
    const a = first + j * sides + k, b = first + j * sides + (k + 1) % sides, c = a + sides, d = b + sides;
    index.push(a, b, c, b, d, c);
  }
  for (let k = 0; k < sides; k++) index.push(last - sides + k, last - sides + (k + 1) % sides, last);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index); g.computeVertexNormals();
  return part(g, skin);
}
// A turned shape: `profile` lists [radius, height] from bottom to top. `from`/`length` leave a gap (radians, 0 faces +z).
export function turned(profile, color, { x = 0, y = 0, z = 0, sx = 1, sz = 1, around = 16, from = 0, length = Math.PI * 2 } = {}) {
  const m = part(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), coarse ? Math.max(8, sidesOf(around)) : around, from, length), color, x, y, z);
  m.scale.set(sx, 1, sz); return m;
}
