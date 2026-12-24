// What the guns in your hands are made of: barrels, pins and cut-out plates, and the painted finish over their colours.
import * as THREE from 'three';
import { part, bakeParts } from './merge.js';
import { art } from './art.js';
import { DARK } from './viewhands.js';

// The guns are modelled in some detail, as they fill a good part of the screen: round barrels, shaped frames and
// stocks cut from a side view, flutes, sights and screws. Steel and brass get a highlight, wood a faint sheen.
const metal = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: '#8d8f96' });
const timber = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: '#3a2a1c' });
export const WALNUT = '#6b3f1f', GUNMETAL = '#3a3d44', BRASS_DARK = '#8f7420';
// A round bar along the view direction that may taper: rFront at the muzzle end, rRear towards the eye.
export const tube = (rFront, rRear, length, color, x, y, z, sides = 24) => { const m = part(new THREE.CylinderGeometry(rRear, rFront, length, sides), color, x, y, z); m.rotation.x = Math.PI / 2; return m; };
// A pin or screw across the gun.
export const pin = (r, length, color, x, y, z) => { const m = part(new THREE.CylinderGeometry(r, r, length, 12), color, x, y, z); m.rotation.z = Math.PI / 2; return m; };
// Flat faces instead of a round look (an octagonal barrel).
export const faceted = m => { m.geometry = m.geometry.toNonIndexed(); m.geometry.computeVertexNormals(); return m; };
// A part cut out of a plate, drawn from the side as [z, y] corners ([cz, cy, z, y] is a curve to z, y), with rounded
// edges. `hole` is cut out of it the same way; `x` moves it off the middle.
export function plate(outline, thickness, color, bevel = 0.004, hole = null, x = 0) {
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
export const shifted = (outline, dz, dy) => outline.map(([z, y]) => [z + dz, y + dy]);
export const rounded = (z0, y0, z1, y1, r) => [[z0 + r, y1], [z1 - r, y1], [z1, y1, z1, y1 - r], [z1, y0 + r], [z1, y0, z1 - r, y0], [z0 + r, y0], [z0, y0, z0, y0 + r], [z0, y1 - r], [z0, y1, z0 + r, y1]];
// The bow under a trigger: half a ring hanging down, `stretch` makes it longer than deep.
export function guard(radius, wire, color, y, z, stretch = 1) {
  const geo = new THREE.TorusGeometry(radius, wire, 8, 22, Math.PI); geo.rotateZ(Math.PI); geo.scale(stretch, 1, 1);
  const m = part(geo, color, 0, y, z); m.rotation.y = Math.PI / 2; return m;
}
export const trigger = (z, y, x = 0) => plate([[z, y], [z + 0.012, y], [z + 0.012, y - 0.014, z + 0.004, y - 0.028], [z - 0.002, y - 0.026], [z + 0.005, y - 0.014, z, y]], 0.006, DARK, 0.001, null, x);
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
export function setFinish(on) { finishing.wanted = on; }
// Once a frame: fetches the picture the first time it is wanted, and switches the shader part on or off.
export function tickFinish() {
  if (finishing.wanted && !finishing.texture) finishMap.value = finishing.texture = art.atlas('gun-finishes');
  const on = finishing.wanted && art.ready(finishing.texture);
  if (on === finishing.on) return;
  finishing.on = on;
  for (const m of [metal, timber]) { if (on) m.defines = { ...m.defines, GUN_FINISH: '' }; else delete m.defines?.GUN_FINISH; m.needsUpdate = true; }
}
const finishOf = m => FINISH[FINISH_OF[m.material.color.getHexString()]] ?? 0;
// A group of that name: its steel and brass in one mesh, its wood in another.
export function built(name, steel, wood = []) {
  const g = new THREE.Group(); g.name = name;
  for (const m of [...steel, ...wood]) m.userData.finish = finishOf(m);
  if (steel.length) g.add(new THREE.Mesh(bakeParts(steel), metal));
  if (wood.length) g.add(new THREE.Mesh(bakeParts(wood), timber));
  return g;
}
