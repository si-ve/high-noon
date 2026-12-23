// The painted pictures in public/art/ (see art/CONTRIBUTING.md) as three.js textures.
// Every texture exists at once and fills with its picture when that arrives, so the town can be built before the files are in.
import * as THREE from 'three';
import { asset } from './asset.js';

const cache = new Map();
const placeholder = () => { const c = document.createElement('canvas'); c.width = c.height = 2; return c; };

function fetchImage(name, then) {
  if (typeof Image === 'undefined') return;      // the unit tests build the town without a browser
  const img = new Image();
  img.onload = () => then(img);
  img.src = asset(`art/${name}.webp`);           // a picture that is missing simply leaves its texture empty
}
// One picture, one family of textures: each use (a repeat size) is its own texture object but they all share the one
// picture, so the graphics card holds it once. A texture fixes its size when first drawn, so when the picture arrives
// every member is released first and uploads again with the real size.
const families = new Map();
function family(key, name, make, setup) {
  if (!families.has(key)) {
    const members = [];
    const f = { members, spawn() { const t = new THREE.Texture(f.image ?? placeholder()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; setup?.(t); t.needsUpdate = true; members.push(t); return t; } };
    families.set(key, f);
    fetchImage(name, img => { f.image = make(img); for (const t of members) { t.dispose(); t.image = f.image; t.needsUpdate = true; } });
  }
  return families.get(key);
}
function texture(key, familyKey, name, make, setup, metres) {
  if (cache.has(key)) return cache.get(key);
  const t = family(familyKey, name, make, setup).spawn();                       // the repeat size is not part of the picture
  if (metres) tiling(t, metres);
  cache.set(key, t); return t;
}
const tiling = (t, metres) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); };

// The picture divided by its own average, so that it multiplies onto a colour without changing it: the town's colours
// stay what the map says (warm north, cool south), the picture only adds its pattern. strength: 0 = flat, 1 = all of it.
function normalised(img, strength, level) {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height), px = data.data, mean = [0, 0, 0];
  const n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += px[i + k];
  for (let k = 0; k < 3; k++) mean[k] /= n;
  for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, Math.min(255, 255 * level * (1 + strength * (px[i + k] / mean[k] - 1))));
  g.putImageData(data, 0, 0);
  return c;
}

export const art = {
  // for tests: how many textures and how many pictures exist
  counts: () => ({ textures: cache.size, pictures: families.size }),
  // A tile in its own colours, one repeat every `metres`.
  tile: (name, metres) => texture(`tile:${name}:${metres}`, `tile:${name}`, name, img => img, undefined, metres),
  // A tile that only adds its pattern to the colours underneath (vertex colours); see normalised().
  detail: (name, metres, { strength = 0.9, level = 0.9 } = {}) =>
    texture(`detail:${name}:${strength}:${level}:${metres}`, `detail:${name}:${strength}:${level}`, name, img => normalised(img, strength, level), t => { t.colorSpace = THREE.NoColorSpace; }, metres),
  matcap: name => texture(`matcap:${name}`, `matcap:${name}`, name, img => img),
  // A picture of cells that the shader picks from itself (the gun finishes, see viewmodel.js), its pattern kept as
  // made (no colour space). No smaller copies: they would mix neighbouring cells at the edges.
  atlas: name => texture(`atlas:${name}`, `atlas:${name}`, name, img => img, t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; }),
  // Whether a texture has its picture yet (until then it holds a 2 px stand-in).
  ready: t => (t.image?.naturalWidth ?? t.image?.width ?? 0) > 2,
  // A strip of distant land with a cut-out sky, wrapped round the horizon.
  backdrop: name => texture(`backdrop:${name}`, `backdrop:${name}`, name, img => img, t => { t.wrapS = THREE.RepeatWrapping; }),
  pending: () => [...cache.values()].filter(t => t.image instanceof HTMLCanvasElement && t.image.width === 2).length,
};
