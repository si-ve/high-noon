// Does a model or a map hang together? Takes it apart into the pieces it was made of (also when they are baked into one mesh) and finds those that
// touch nothing. For what eyes miss: a gap of a centimetre, or something floating where nobody took a picture.
import * as THREE from 'three';
import { EYE_HEIGHT, PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../shared/constants.js';
import { rayWorld } from '../shared/raycast.js';

const KEY = v => Math.round(v * 1e4), TOUCH = 0.004;          // metres: closer than this counts as touching
const v3 = (a, i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
function union(size) {
  const up = Array.from({ length: size }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  return { root, join: (a, b) => { up[root(a)] = root(b); } };
}

// Every connected bit of surface below `object`: { box, tris: [THREE.Triangle], name }. Corners at the same place belong together.
export function piecesOf(object) {
  object.updateWorldMatrix(true, false); object.updateMatrixWorld(true); const out = [];
  object.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    const whole = o.geometry.clone(), at = new THREE.Vector3();
    if (o.isSkinnedMesh) for (let i = 0; i < whole.attributes.position.count; i++) { o.getVertexPosition(i, at); whole.attributes.position.setXYZ(i, at.x, at.y, at.z); }      // bent as it is now
    const g = (whole.index ? whole.toNonIndexed() : whole).applyMatrix4(o.matrixWorld), p = g.attributes.position.array, tris = p.length / 9, u = union(tris), seen = new Map();
    for (let i = 0; i < tris * 3; i++) { const key = `${KEY(p[i * 3])},${KEY(p[i * 3 + 1])},${KEY(p[i * 3 + 2])}`, t = Math.floor(i / 3); if (seen.has(key)) u.join(t, seen.get(key)); else seen.set(key, t); }
    const groups = new Map();
    for (let t = 0; t < tris; t++) { const r = u.root(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(new THREE.Triangle(v3(p, t * 9), v3(p, t * 9 + 3), v3(p, t * 9 + 6))); }
    for (const list of groups.values()) out.push({ tris: list, box: new THREE.Box3().setFromPoints(list.flatMap(t => [t.a, t.b, t.c])), name: o.name || o.parent?.name || '' });
    g.dispose();
  });
  return out;
}

const boxGap = (a, b) => Math.hypot(...['x', 'y', 'z'].map(k => Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k])));
const corners = piece => (piece.corners ??= [...new Map(piece.tris.flatMap(t => [t.a, t.b, t.c]).map(v => [`${KEY(v.x)},${KEY(v.y)},${KEY(v.z)}`, v])).values()]);
const spot = new THREE.Vector3(), hit = new THREE.Vector3(), way = new THREE.Vector3();
const nearest = (from, to) => { let d = Infinity; for (const c of corners(from)) for (const t of to.tris) { t.closestPointToPoint(c, spot); d = Math.min(d, spot.distanceTo(c)); if (d <= TOUCH) return d; } return d; };
const cuts = (a, b) => a.tris.some(t => [[t.a, t.b], [t.b, t.c], [t.c, t.a]].some(([from, to]) => { const ray = new THREE.Ray(from, way.subVectors(to, from).clone().normalize()), far = from.distanceTo(to); return b.tris.some(s => ray.intersectTriangle(s.a, s.b, s.c, false, hit) && hit.distanceTo(from) <= far); }));
const within = (a, b) => { const ray = new THREE.Ray(corners(a)[0], new THREE.Vector3(0.31, 0.87, 0.38).normalize()); return b.box.containsPoint(corners(a)[0]) && b.tris.filter(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit)).length % 2 === 1; };
export function distance(a, b) {
  if (boxGap(a.box, b.box) > TOUCH) return Math.min(nearest(a, b), nearest(b, a));
  const d = Math.min(nearest(a, b), nearest(b, a));
  return d <= TOUCH || cuts(a, b) || cuts(b, a) || within(a, b) || within(b, a) ? 0 : d;
}

// The smallest distance between the surfaces of two things, no matter whether one is inside the other (a hat round a head).
export const surfaceGap = (these, those) => Math.min(...these.flatMap(a => those.map(b => (boxGap(a.box, b.box) > 1 ? Infinity : Math.min(nearest(a, b), nearest(b, a), cuts(a, b) || cuts(b, a) ? 0 : Infinity)))));

// A single point as a piece, to ask how far something is from it (or whether it is inside).
export function pointPiece([x, y, z]) { const at = new THREE.Vector3(x, y, z); return { box: new THREE.Box3(at.clone(), at.clone()), tris: [new THREE.Triangle(at, at, at)], name: 'point' }; }

// The groups of pieces that hang together among themselves but on nothing else. Without a floor the biggest group is the model and the rest is loose;
// with `floor` (a height) and `solids` (pieces that stand by themselves, like walls) whatever reaches neither is loose.
export function looseParts(pieces, { floor = null, solids = [] } = {}) {
  const all = [...pieces, ...solids], u = union(all.length + 1), ground = all.length, reaches = floor === null ? () => false : p => p.box.min.y <= floor + TOUCH;
  all.forEach((p, i) => { if (i >= pieces.length || reaches(p)) u.join(i, ground); });
  for (let i = 0; i < pieces.length; i++) for (let j = 0; j < all.length; j++) if ((j > i) && u.root(i) !== u.root(j) && boxGap(all[i].box, all[j].box) <= TOUCH && distance(all[i], all[j]) === 0) u.join(i, j);
  const groups = new Map();
  pieces.forEach((p, i) => { const r = u.root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(p); });
  const boxOf = list => list.reduce((b, p) => b.union(p.box), new THREE.Box3()), volume = list => { const s = boxOf(list).getSize(new THREE.Vector3()); return s.x * s.y * s.z; };
  const kept = floor === null && !solids.length ? [...groups.entries()].sort((a, b) => volume(b[1]) - volume(a[1]))[0]?.[0] : u.root(ground);
  return [...groups.entries()].filter(([r]) => r !== kept).map(([r, list]) => {
    const box = boxOf(list), others = all.filter((p, i) => u.root(i) !== r).sort((a, b) => boxGap(a.box, box) - boxGap(b.box, box));
    let gap = floor === null ? Infinity : box.min.y - floor;
    for (const o of others) { if (boxGap(o.box, box) >= gap) break; for (const p of list) gap = Math.min(gap, distance(p, o)); }
    return { at: box.getCenter(new THREE.Vector3()).toArray(), size: box.getSize(new THREE.Vector3()).toArray(), pieces: list.length, gap, name: list[0].name };
  }).sort((a, b) => b.gap - a.gap);
}

// What hangs or stands loose on a map with its set dressing `decor`: { inside: within the outermost walls, beyond: scenery farther out }.
export function looseOnMap(map, decor) {
  const walls = new THREE.Group(); decor.updateMatrixWorld(true);
  for (const o of [...decor.children]) if (Math.max(...new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).toArray()) > 200 || o.name === 'sun') decor.remove(o);       // sky and horizon
  for (const b of map.boxes) { const size = b.max.map((v, i) => v - b.min[i]), m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2])); m.position.set(b.min[0] + size[0] / 2, b.min[1] + size[1] / 2, b.min[2] + size[2] / 2); walls.add(m); }
  const xs = map.boxes.flatMap(b => [b.min[0], b.max[0]]), zs = map.boxes.flatMap(b => [b.min[2], b.max[2]]), within = p => p.at[0] > Math.min(...xs) && p.at[0] < Math.max(...xs) && p.at[2] > Math.min(...zs) && p.at[2] < Math.max(...zs);
  const loose = looseParts(piecesOf(decor), { floor: 0, solids: piecesOf(walls) });
  return { inside: loose.filter(within), beyond: loose.filter(p => !within(p)) };
}

// Where to stand to look at a spot closely: up to `most` free places on the ground around it, as far apart as possible, with a clear view. { x, z, yaw, pitch }
export function viewpoints([x, y, z], boxes, { away = 2.6, most = 3 } = {}) {
  const free = [];
  for (let i = 0; i < 24; i++) {
    const yaw = i / 24 * Math.PI * 2, px = x + Math.sin(yaw) * away, pz = z + Math.cos(yaw) * away, far = Math.hypot(away, y - EYE_HEIGHT);
    if (boxes.some(b => px > b.min[0] - PLAYER_HALF_WIDTH && px < b.max[0] + PLAYER_HALF_WIDTH && pz > b.min[2] - PLAYER_HALF_WIDTH && pz < b.max[2] + PLAYER_HALF_WIDTH && b.min[1] < PLAYER_HEIGHT && b.max[1] > 0.01)) continue;
    if (rayWorld([px, EYE_HEIGHT, pz], [(x - px) / far, (y - EYE_HEIGHT) / far, (z - pz) / far], boxes, far) < far - 0.15) continue;
    free.push({ x: px, z: pz, yaw, pitch: Math.atan2(y - EYE_HEIGHT, away) });
  }
  const chosen = free.splice(0, 1), apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  while (chosen.length < most && free.length) {
    const next = free.map(f => [Math.min(...chosen.map(c => apart(c, f))), f]).sort((a, b) => b[0] - a[0])[0];
    if (next[0] < 1) break;
    chosen.push(next[1]);
  }
  return chosen;
}
