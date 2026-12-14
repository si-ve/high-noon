// Bakes many small single-coloured meshes into one vertex-coloured mesh: one draw call instead of hundreds.
import * as THREE from 'three';

// Geometry with position, normal and colour for all `meshes`, in world space (call updateMatrixWorld first).
export function mergeColored(meshes) {
  const position = [], normal = [], color = [], uv = [];
  for (const m of meshes) {
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const c = m.material.color;
    for (let i = 0; i < g.attributes.position.count; i++) color.push(c.r, c.g, c.b);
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

// Cheap grounding: whatever stands on the ground gets darker towards its foot. Boxes only have corners, so the shade
// runs up the whole side.
export function shadeFeet(geometry, factor = 0.72, floor = 0.02) {
  const pos = geometry.attributes.position, color = geometry.attributes.color;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) <= floor) color.setXYZ(i, color.getX(i) * factor, color.getY(i) * factor, color.getZ(i) * factor);
}

// Small helpers to build a baked shape out of coloured parts.
export const part = (geometry, color, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); return m; };
export function bakeParts(parts) {
  for (const m of parts) m.updateMatrixWorld(true);
  const out = mergeColored(parts);
  for (const m of parts) { m.geometry.dispose(); m.material.dispose(); }
  return out;
}
