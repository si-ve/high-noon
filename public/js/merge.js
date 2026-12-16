// Bakes many small single-coloured meshes into one vertex-coloured mesh: one draw call instead of hundreds.
import * as THREE from 'three';

// Geometry with position, normal and colour for all `meshes`, in world space (call updateMatrixWorld first). A mesh
// with userData.finish (a number, 0 = none) passes it on as the attribute `finish` (the guns, see viewmodel.js).
export function mergeColored(meshes) {
  const position = [], normal = [], color = [], uv = [], finish = [], finishes = meshes.some(m => m.userData.finish !== undefined);
  for (const m of meshes) {
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const c = m.material.color, own = g.attributes.color;                    // a shape coloured corner by corner keeps its colours
    for (let i = 0; i < g.attributes.position.count; i++) if (own) color.push(own.getX(i), own.getY(i), own.getZ(i)); else color.push(c.r, c.g, c.b);
    if (finishes) for (let i = 0; i < g.attributes.position.count; i++) finish.push(m.userData.finish ?? 0);
    for (const v of g.attributes.position.array) position.push(v);
    for (const v of g.attributes.normal.array) normal.push(v);
    // Texture coordinates in metres, projected along the side each face looks at (for the wood grain).
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) uv.push(p.getX(i), p.getZ(i));
      else if (Math.abs(n.getX(i)) > 0.5) uv.push(p.getZ(i), p.getY(i));
      else uv.push(p.getX(i), p.getY(i));
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (finishes) out.setAttribute('finish', new THREE.Float32BufferAttribute(finish, 1));
  return out;
}

const plain = m => m.isMesh && m.material.isMeshLambertMaterial && !m.material.map && !m.material.transparent && m.material.emissive.getHex() === 0;

// Replaces every plain mesh below `root` with a single baked one; textured, glowing and transparent meshes stay.
export function bakeStatic(root) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse(o => { if (plain(o)) meshes.push(o); });
  if (!meshes.length) return root;
  const baked = new THREE.Mesh(mergeColored(meshes), new THREE.MeshLambertMaterial({ vertexColors: true }));
  baked.geometry.applyMatrix4(root.matrixWorld.clone().invert());
  for (const m of meshes) { m.removeFromParent(); m.geometry.dispose(); }
  root.add(baked);
  return root;
}

// Cheap indoor light: brightens every triangle that lies within one of the `rooms` ({min, max}). No lamps, no per-frame cost.
export function brightenInside(geometry, rooms = [], factor = 1.6) {
  const pos = geometry.attributes.position, color = geometry.attributes.color;
  for (let i = 0; i < pos.count; i += 3) {
    const centre = [0, 1, 2].map(axis => (pos.getComponent(i, axis) + pos.getComponent(i + 1, axis) + pos.getComponent(i + 2, axis)) / 3);
    if (!rooms.some(r => centre.every((v, axis) => v >= r.min[axis] - 0.01 && v <= r.max[axis] + 0.01))) continue;
    for (let v = i; v < i + 3; v++) color.setXYZ(v, color.getX(v) * factor, color.getY(v) * factor, color.getZ(v) * factor);
  }
}

// Darkens whatever touches the ground, which fades up the walls: a cheap stand-in for the light that gets lost in corners.
export function shadeBases(geometry, factor = 0.7) {
  const pos = geometry.attributes.position, color = geometry.attributes.color;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0.05) color.setXYZ(i, color.getX(i) * factor, color.getY(i) * factor, color.getZ(i) * factor);
}

// What every baked wall gets once: the foot of it darkened, then the rooms people walk into lit up (each only once).
export const INTERIOR_LIGHT = 1.9;
export function lightWalls(geometry, rooms) { shadeBases(geometry); brightenInside(geometry, rooms, INTERIOR_LIGHT); }

// Where the lamps are: whatever solid thing on the map gives off light (still water only shimmers).
export function lampsOf(root) {
  const lamps = [];
  root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && !o.material.transparent && o.material.emissive?.getHex()) lamps.push({ at: o.getWorldPosition(new THREE.Vector3()), color: o.material.emissive.clone() }); });
  return lamps;
}

// Small helpers to build a baked shape out of coloured parts.
export const part = (geometry, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); return m; };
export function bakeParts(parts) {
  for (const m of parts) m.updateMatrixWorld(true);
  const out = mergeColored(parts);
  for (const m of parts) { m.geometry.dispose(); m.material.dispose(); }
  return out;
}
