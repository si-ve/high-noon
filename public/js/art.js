// The painted pictures in public/art/ (see art/CONTRIBUTING.md) as three.js textures.
// Every texture exists at once and fills with its picture when that arrives, so the town can be built before the files are in.
import * as THREE from 'three';

const BASE = 'art/';
const cache = new Map();
const placeholder = () => { const c = document.createElement('canvas'); c.width = c.height = 2; return c; };

function fetchImage(name, then) {
  if (typeof Image === 'undefined') return;      // the unit tests build the town without a browser
  const img = new Image();
  img.onload = () => then(img);
  img.src = `${BASE}${name}.webp`;           // a picture that is missing simply leaves its texture empty
}
function texture(key, name, make, setup) {
  if (cache.has(key)) return cache.get(key);
  const t = new THREE.Texture(placeholder()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; setup?.(t);
  cache.set(key, t);
  fetchImage(name, img => { t.image = make(img); t.needsUpdate = true; });
  return t;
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
  // A tile in its own colours, one repeat every `metres`.
  tile: (name, metres) => texture(`tile:${name}:${metres}`, name, img => img, t => tiling(t, metres)),
  // A tile that only adds its pattern to the colours underneath (vertex colours); see normalised().
  detail: (name, metres, { strength = 0.9, level = 0.9 } = {}) =>
    texture(`detail:${name}:${metres}:${strength}:${level}`, name, img => normalised(img, strength, level), t => { tiling(t, metres); t.colorSpace = THREE.NoColorSpace; }),
  matcap: name => texture(`matcap:${name}`, name, img => img),
  // A strip of distant land with a cut-out sky, wrapped round the horizon.
  backdrop: name => texture(`backdrop:${name}`, name, img => img, t => { t.wrapS = THREE.RepeatWrapping; }),
  pending: () => [...cache.values()].filter(t => t.image instanceof HTMLCanvasElement && t.image.width === 2).length,
};
