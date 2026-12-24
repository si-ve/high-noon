// Western set dressing. Purely visual: nothing here has collision, so it must never look like cover in a fighting area.
import * as THREE from 'three';
import { art } from './art.js';

const mats = new Map();
const mat = (color, extra) => {
  const key = color + JSON.stringify(extra ?? {});
  if (!mats.has(key)) mats.set(key, new THREE.MeshLambertMaterial({ color, ...extra }));
  return mats.get(key);
};
export function box(g, w, h, d, color, x, y, z, extra) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extra));
  m.position.set(x, y, z); g.add(m); return m;
}

export function textPlane(text, width, height) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e9d3a3'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#4a2b17'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 112);
  g.fillStyle = '#5a1a12'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 76; do { g.font = `bold ${size}px Georgia, serif`; size -= 2; } while (g.measureText(text).width > 460);
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: t }));
}

// A painted sign on a wall. `face` is the way the wall looks: +x, -x, +z or -z.
export function wallSign(g, name, width, x, y, z, face) {
  const sign = textPlane(name, width, width * 0.22);
  sign.position.set(x, y, z); sign.rotation.y = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[face]; g.add(sign);
}

// The railway between the two tunnel mouths, and the dark portals in the rock. Nothing here has collision.
function railway(g, { z, halfWidth, span: [x0, x1] }) {
  const bed = new THREE.PlaneGeometry(x1 - x0, halfWidth * 2 + 0.8), uv = bed.attributes.uv;            // texture coordinates in metres, like the baked boxes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0), uv.getY(i) * (halfWidth * 2 + 0.8));
  const gravel = new THREE.Mesh(bed, new THREE.MeshLambertMaterial({ map: art.tile('gravel', 1.6), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  gravel.rotation.x = -Math.PI / 2; gravel.position.set((x0 + x1) / 2, 0.01, z); gravel.receiveShadow = true; g.add(gravel);
  for (const s of [-1, 1]) box(g, x1 - x0, 0.07, 0.09, '#4a4c52', (x0 + x1) / 2, 0.06, z + s * 0.7);
  for (let x = x0 + 0.5; x < x1; x += 0.9) box(g, 0.24, 0.04, halfWidth * 2, '#4a2f1a', x, 0.02, z);
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    box(g, 0.06, 3.4, halfWidth * 2, '#0d0906', x - s * 0.03, 1.7, z);                                 // the dark mouth
    for (const side of [-1, 1]) box(g, 0.5, 3.7, 0.3, '#8f887a', x - s * 0.25, 1.85, z + side * (halfWidth + 0.15));
    box(g, 0.5, 0.4, halfWidth * 2 + 0.6, '#8f887a', x - s * 0.25, 3.6, z);
  }
}

export function cactus(g, x, z, s = 1) {
  const c = '#4f7a3a';
  const stem = (r, length, sx, sy, turn = 0) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r * s, length * s, 4, 10), mat(c));
    m.position.set(x + sx * s, sy * s, z); m.rotation.z = turn; g.add(m);
  };
  stem(0.22, 2.1, 0, 1.25);
  stem(0.12, 0.34, 0.4, 1.3, Math.PI / 2); stem(0.12, 0.62, 0.64, 1.66);
  stem(0.12, 0.3, -0.36, 1.0, Math.PI / 2); stem(0.12, 0.44, -0.56, 1.3);
}

// The sky is painted per pixel: three colours from the horizon up, a glow around the sun and a few drifting clouds.
const SKY_VERTEX = `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAGMENT = `
uniform vec3 top, mid, low, sunDir, sunColor; uniform float time, clouds, cloudLight;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = max(0.0, d.y), s = max(0.0, dot(d, sunDir));
  vec3 c = h < 0.12 ? mix(low, mid, h / 0.12) : mix(mid, top, min(1.0, (h - 0.12) / 0.45));
  c += sunColor * (0.2 * pow(s, 5.0) + 0.45 * pow(s, 48.0));
  if (d.y > 0.03) {
    vec2 p = d.xz / (d.y + 0.3) * 2.4 + vec2(time * 0.006, 0.0);
    float n = noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.3 + 3.0) * 0.15;
    float cover = smoothstep(0.62 - clouds * 0.2, 0.86 - clouds * 0.2, n) * smoothstep(0.03, 0.22, d.y);
    vec3 lit = mix(mid, vec3(1.0), 0.6) + sunColor * 0.2 * pow(s, 3.0);
    c = mix(c, lit * cloudLight, cover * 0.7);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// from: where the sun stands (any length).
export function paintSky(mesh, topColor, midColor, lowColor, from, sunColor) {
  const u = mesh.material.uniforms;
  u.top.value.set(topColor); u.mid.value.set(midColor); u.low.value.set(lowColor);
  if (from) u.sunDir.value.set(...from).normalize();
  if (sunColor) u.sunColor.value.set(sunColor);
}
// The painted land far away (public/art/backdrop-*), wrapped round the town; its sky is cut out, so ours shows through.
export function horizon(name, { radius = 285, height = 112, repeat = 4, drop = 14 } = {}) {
  const texture = art.backdrop(name); texture.repeat.set(repeat, 1);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 64, 1, true), new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }));
  mesh.position.y = height / 2 - drop; mesh.name = 'horizon'; mesh.renderOrder = -1; return mesh;
}
export function sunDisc() {
  const sun = new THREE.Mesh(new THREE.CircleGeometry(12, 24), new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false }));
  sun.name = 'sun'; sun.position.set(120, 110, 200); sun.lookAt(0, 0, 0); return sun;
}
export function sky() {
  const uniforms = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, time: { value: 0 }, clouds: { value: 0.5 }, cloudLight: { value: 1 } };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ uniforms, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false }));
  paintSky(mesh, '#5f93c9', '#f2c48c', '#e8b27a', [120, 110, 200], '#fff3c4');
  mesh.name = 'sky'; return mesh;
}

// A lantern on a short chain (it glows; no real light, for the cost).
export function lantern(g, x, y, z) {
  box(g, 0.05, 0.6, 0.05, '#222222', x, y + 0.45, z);
  box(g, 0.34, 0.34, 0.34, '#ffd27a', x, y, z, { emissive: '#ffb23c', emissiveIntensity: 1 });
}
// A lantern that hangs on what is there: on a longer chain from a ceiling or awning above it, else on a bracket from the nearest wall, else on a post beside it.
const CHAIN = 0.75, REACH = 1.2;
export function hangLantern(g, map, x, y, z) {
  const over = map.boxes.filter(b => x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.min[1] > y + 0.2).map(b => b.min[1]), ceiling = Math.min(...over);
  if (ceiling < y + 2.2) { lantern(g, x, y, z); if (ceiling > y + CHAIN) box(g, 0.05, ceiling - y - CHAIN + 0.02, 0.05, '#222222', x, (ceiling + y + CHAIN) / 2, z); return; }
  const top = y + CHAIN, walls = map.boxes.filter(b => b.min[1] < top - 0.05 && b.max[1] > y + 0.3).flatMap(b => [
    ...(z > b.min[2] && z < b.max[2] ? [{ dx: b.min[0] - x, dz: 0, b }, { dx: b.max[0] - x, dz: 0, b }] : []), ...(x > b.min[0] && x < b.max[0] ? [{ dx: 0, dz: b.min[2] - z, b }, { dx: 0, dz: b.max[2] - z, b }] : [])]);
  const near = walls.map(w => ({ ...w, far: Math.abs(w.dx + w.dz) })).filter(w => w.far <= REACH).sort((a, b) => a.far - b.far)[0];
  if (!near) { lantern(g, x, y, z); box(g, 0.12, top + 0.1, 0.12, '#4a2b17', x + 0.32, (top + 0.1) / 2, z); box(g, 0.4, 0.06, 0.06, '#4a2b17', x + 0.16, top, z); return; }
  const hook = Math.min(top, near.b.max[1] - 0.12), long = near.far + 0.1, turned = near.dx ? 1 : 0, into = Math.sign(near.dx + near.dz);
  box(g, 0.05, hook - y, 0.05, '#222222', x, (hook + y) / 2, z); box(g, 0.34, 0.34, 0.34, '#ffd27a', x, y, z, { emissive: '#ffb23c', emissiveIntensity: 1 });
  const arm = into * (long / 2 - 0.05); box(g, turned ? long : 0.06, 0.06, turned ? 0.06 : long, '#4a2b17', x + (turned ? arm : 0), hook, z + (turned ? 0 : arm));
}
// Plant sites: painted rings.
export function rings(g, map) {
  for (const site of map.sites ?? (map.site ? [map.site] : [])) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(site.radius - 0.25, site.radius, 64), new THREE.MeshBasicMaterial({ color: '#b3262a', transparent: true, opacity: 0.75 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(site.x, 0.02, site.z); g.add(ring);
  }
}
// Wagons (the 2.2 m plank boxes): four wheels, one at each end of each long side. Wheels are only for the eye, a hand's width outside the box.
export function wagonWheels(g, map) {
  for (const b of map.boxes) {
    if (b.kind !== 'prop' || b.color !== '#7a5a3a' || b.max[1] !== 2.2) continue;
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2], alongX = w >= d, len = alongX ? w : d, cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, R = 0.62;
    for (const along of [-0.3, 0.3]) for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.14, 14), mat('#2e2118')), hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 8), mat('#c9a227'));
      for (const m of [wheel, hub]) {
        m.userData.wheel = m === wheel;
        if (alongX) { m.rotation.x = Math.PI / 2; m.position.set(cx + along * len, R, cz + side * (d / 2 + 0.07)); } else { m.rotation.z = Math.PI / 2; m.position.set(cx + side * (w / 2 + 0.07), R, cz + along * len); }
        g.add(m);
      }
    }
  }
}

export function buildDecor(map) {
  const g = new THREE.Group();
  g.add(sky(), sunDisc());

  g.add(horizon('backdrop-mesas'));

  // Signs on the big houses (beside their doors, facing the lanes), the blocks, the Bank and the Depot gate; the south half is the mirror
  for (const m of [-1, 1]) {
    wallSign(g, m < 0 ? 'SALOON' : 'THEATRE', 4.4, -26.94, 2.7, m * 16, '+x'); wallSign(g, m < 0 ? 'HOTEL' : 'UNDERTAKER', 4.4, 26.94, 2.7, m * 16, '-x');
    wallSign(g, m < 0 ? 'GENERAL STORE' : 'STABLES', 4.4, -14.06, 3.2, m * 15, '-x'); wallSign(g, m < 0 ? 'SHERIFF' : 'BLACKSMITH', 4.4, 14.06, 3.2, m * 15, '+x');
    wallSign(g, 'BANK', 3.4, -19, 3.0, m * 8.03, m < 0 ? '-z' : '+z');
    box(g, 4.9, 0.3, 0.3, '#4a2b17', 19, 2.75, m * 7.7); for (const x of [16.75, 21.25]) box(g, 0.28, 0.46, 0.28, '#4a2b17', x, 2.4, m * 7.7);        // the lintel over the gate, on two posts
    box(g, 3.5, 0.85, 0.06, '#5a3a20', 19, 3.28, m * 7.8); wallSign(g, 'DEPOT', 3.4, 19, 3.3, m * 7.85, m < 0 ? '-z' : '+z');                          // its sign on a board
  }
  wagonWheels(g, map);
  for (const at of map.signals ?? []) box(g, 0.9, 0.9, 0.9, '#15171b', at.x, at.y + 0.45, at.z);     // the lamp housings (the lenses are the renderer's, they change colour)

  for (const r of map.interiors ?? []) lantern(g, (r.min[0] + r.max[0]) / 2, 2.75, (r.min[2] + r.max[2]) / 2);       // in every enterable room
  if (map.train) railway(g, map.train);

  // Pebbles (deterministic; the wheel ruts are painted on the ground)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) { const s = 0.06 + rnd() * 0.14; box(g, s, s * 0.5, s, '#9a7b55', -39 + rnd() * 78, s * 0.2, -29 + rnd() * 58); }

  // Cacti tucked into corners, a windmill beyond the wall
  for (const [x, z, s] of [[-38.6, -28.6, 1.3], [38.6, 28.6, 1.4], [-38.6, 28.4, 1], [38.4, -28.5, 1.1], [-46, -12, 2], [48, 16, 2.4], [8, 38, 2], [-18, -39, 2.2]]) cactus(g, x, z, s);
  box(g, 0.5, 14, 0.5, '#4a2b17', -12, 7, -37);
  for (let k = 0; k < 4; k++) { const blade = box(g, 0.5, 4.2, 0.1, '#d9cfba', -12, 14, -36.6); blade.rotation.z = k * Math.PI / 4; }

  rings(g, map);
  return g;
}
