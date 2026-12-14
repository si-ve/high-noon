// Western set dressing. Purely visual: nothing here has collision, so it must never look like cover in a fighting area.
import * as THREE from 'three';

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

// A soft halo around every lamp: one draw call for all of them, and no real light.
export function glows(g, points) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d'), fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,220,150,0.9)'); fade.addColorStop(0.25, 'rgba(255,170,70,0.35)'); fade.addColorStop(1, 'rgba(255,140,40,0)');
  ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.add(new THREE.Points(geo, new THREE.PointsMaterial({ map, size: 1.7, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));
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

// One building facade on the street side. `face` is the z of the wall, `dir` +1 if the street is toward +z, -1 otherwise.
function facade(g, { name, x0, x1, face, dir, door, windows, front, low }) {
  const cx = (x0 + x1) / 2, w = x1 - x0, out = d => face + dir * d;
  if (!low) {                                                                   // false front above the roof
    box(g, w * 0.86, 1.6, 0.14, front, cx, 4.7, out(-0.08));
    box(g, w * 0.9, 0.14, 0.24, '#3a2414', cx, 5.55, out(-0.08));
  }
  const sign = textPlane(name, Math.min(w * 0.74, 7), low ? 0.95 : 1.1);        // low: nothing blocks the view from the roof
  sign.position.set(cx, low ? 3.75 : 4.7, out(0.02)); sign.rotation.y = dir > 0 ? 0 : Math.PI; g.add(sign);
  for (const wx of windows) {
    box(g, 1.3, 1.2, 0.06, '#d9c79a', wx, 1.75, out(0.03));
    box(g, 1.1, 1.0, 0.06, '#27333d', wx, 1.75, out(0.055));
    box(g, 0.07, 1.0, 0.04, '#d9c79a', wx, 1.75, out(0.09));
    box(g, 1.1, 0.07, 0.04, '#d9c79a', wx, 1.75, out(0.09));
  }
  if (door !== undefined) {
    for (const s of [-1.08, 1.08]) box(g, 0.16, 2.9, 0.12, '#e9d3a3', door + s, 1.45, out(0.06));
    box(g, 2.3, 0.18, 0.12, '#e9d3a3', door, 2.95, out(0.06));
  }
  box(g, w, 0.1, 1.5, '#5a3a20', cx, 3.2, out(0.75));                          // porch roof
  for (const px of [x0 + 0.15, x1 - 0.15]) box(g, 0.12, 3.2, 0.12, '#4a2b17', px, 1.6, out(1.42));
}

function solidDoor(g, x, face, dir) {
  box(g, 1.35, 2.35, 0.06, '#e9d3a3', x, 1.17, face + dir * 0.03);
  box(g, 1.15, 2.2, 0.06, '#3a2414', x, 1.1, face + dir * 0.055);
  box(g, 0.08, 0.08, 0.06, '#d4af37', x + 0.38, 1.05, face + dir * 0.1);
}

function cactus(g, x, z, s = 1) {
  const c = '#4f7a3a';
  const stem = (r, length, sx, sy, turn = 0) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r * s, length * s, 4, 10), mat(c));
    m.position.set(x + sx * s, sy * s, z); m.rotation.z = turn; g.add(m);
  };
  stem(0.22, 2.1, 0, 1.25);
  stem(0.12, 0.34, 0.4, 1.3, Math.PI / 2); stem(0.12, 0.62, 0.64, 1.66);
  stem(0.12, 0.3, -0.36, 1.0, Math.PI / 2); stem(0.12, 0.44, -0.56, 1.3);
}

export function paintSky(geo, topColor, midColor, lowColor) {
  const top = new THREE.Color(topColor), mid = new THREE.Color(midColor), low = new THREE.Color(lowColor), colors = [];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, pos.getY(i) / 300);
    const c = h < 0.12 ? low.clone().lerp(mid, h / 0.12) : mid.clone().lerp(top, Math.min(1, (h - 0.12) / 0.45));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}
export function sunDisc() {
  const sun = new THREE.Mesh(new THREE.CircleGeometry(12, 24), new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false }));
  sun.name = 'sun'; sun.position.set(120, 110, 200); sun.lookAt(0, 0, 0); return sun;
}
export function sky() {
  const geo = new THREE.SphereGeometry(300, 24, 16);
  paintSky(geo, '#5f93c9', '#f2c48c', '#e8b27a');
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }));
  mesh.name = 'sky'; return mesh;
}

export function buildDecor(map) {
  const g = new THREE.Group();
  g.add(sky(), sunDisc());

  // Mesas on the horizon
  [[-150, -60, 40, 34], [-110, -140, 30, 24], [20, -170, 60, 30], [130, -110, 34, 42], [165, 30, 46, 26], [90, 150, 36, 20], [-60, 165, 50, 28], [-160, 80, 30, 38]].forEach(([x, z, w, h], i) => {
    box(g, w, h, w * 0.6, i % 2 ? '#a5573a' : '#b86b45', x, h / 2 - 1, z);
    box(g, w * 0.7, 5, w * 0.42, '#c9805a', x, h + 1.4, z);
  });

  // Facades. North row faces the street toward +z, south row toward -z.
  const front = { w: '#8a5a33', e: '#8f887a' };
  facade(g, { name: 'SALOON', x0: -26, x1: -14, face: -10, dir: 1, door: -20, windows: [-23.5, -16.5], front: front.w });
  facade(g, { name: 'BANK', x0: 14, x1: 26, face: -10, dir: 1, door: 20, windows: [16.5, 23.5], front: front.e });
  const low = !!map.gatlings;
  facade(g, { name: 'GENERAL STORE', low, x0: -10, x1: -3, face: -10, dir: 1, windows: [-8.6, -4.4], front: front.w });
  facade(g, { name: 'SHERIFF', low, x0: 3, x1: 10, face: -10, dir: 1, windows: [4.4, 8.6], front: front.e });
  facade(g, { name: 'HOTEL', x0: -26, x1: -14, face: 10, dir: -1, door: -20, windows: [-23.5, -16.5], front: front.w });
  facade(g, { name: 'UNDERTAKER', x0: 14, x1: 26, face: 10, dir: -1, door: 20, windows: [16.5, 23.5], front: front.e });
  facade(g, { name: 'STABLES', x0: -10, x1: -3, face: 10, dir: -1, windows: [-8.6, -4.4], front: front.w });
  facade(g, { name: 'BLACKSMITH', x0: 3, x1: 10, face: 10, dir: -1, windows: [4.4, 8.6], front: front.e });
  for (const x of [-6.5, 6.5]) { solidDoor(g, x, -10, 1); solidDoor(g, x, 10, -1); }

  // Lanterns and shelves inside the enterable buildings
  for (const [x, z] of [[-20, -17], [20, -17], [-20, 17], [20, 17]]) {
    box(g, 0.05, 0.6, 0.05, '#222222', x, 3.2, z);
    box(g, 0.34, 0.34, 0.34, '#ffd27a', x, 2.75, z, { emissive: '#ffb23c', emissiveIntensity: 1 });   // glows; no real light (cost)
  }
  glows(g, [[-20, 2.75, -17], [20, 2.75, -17], [-20, 2.75, 17], [20, 2.75, 17]]);
  for (const x of [-20.5, 20.5]) {
    box(g, 6, 0.1, 0.3, '#3a2414', x, 1.9, -22.8); box(g, 6, 0.1, 0.3, '#3a2414', x, 2.5, -22.8);
    for (let i = 0; i < 12; i++) if (i < 5 || i > 6) box(g, 0.14, 0.34, 0.14, ['#3f7a4a', '#8a5a1e', '#6a2a2a'][i % 3], x - 2.75 + i * 0.5, 2.12, -22.8);
  }

  if (map.train) {                                                              // the railway and where it enters town
    const { z, halfWidth } = map.train, length = map.size.maxX - map.size.minX;
    for (const s of [-1, 1]) box(g, length, 0.07, 0.09, '#4a4c52', 0, 0.06, z + s * 0.7);
    for (let x = map.size.minX + 0.5; x < map.size.maxX; x += 0.9) box(g, 0.24, 0.04, halfWidth * 2, '#4a2f1a', x, 0.02, z);
    for (const x of [map.size.minX + 0.03, map.size.maxX - 0.03]) {
      box(g, 0.06, 3.4, halfWidth * 2 + 0.3, '#0d0906', x, 1.7, z);
      for (const s of [-1, 1]) box(g, 0.3, 3.7, 0.3, '#8f887a', x, 1.85, z + s * (halfWidth + 0.3));
      box(g, 0.3, 0.4, halfWidth * 2 + 0.9, '#8f887a', x, 3.6, z);
    }
  }

  // Pebbles (deterministic; the wheel ruts are painted on the ground)
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) { const s = 0.06 + rnd() * 0.14; box(g, s, s * 0.5, s, '#9a7b55', -39 + rnd() * 78, s * 0.2, -29 + rnd() * 58); }

  // Cacti tucked into corners, a windmill beyond the wall
  for (const [x, z, s] of [[-38.6, -28.6, 1.3], [38.6, 28.6, 1.4], [-38.6, 28.4, 1], [38.4, -28.5, 1.1], [-46, -12, 2], [48, 16, 2.4], [8, 38, 2], [-18, -39, 2.2]]) cactus(g, x, z, s);
  box(g, 0.5, 14, 0.5, '#4a2b17', -12, 7, -37);
  for (let k = 0; k < 4; k++) { const blade = box(g, 0.5, 4.2, 0.1, '#d9cfba', -12, 14, -36.6); blade.rotation.z = k * Math.PI / 4; }

  // Plant site: painted ring under the water tower
  if (map.site) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(map.site.radius - 0.25, map.site.radius, 64), new THREE.MeshBasicMaterial({ color: '#b3262a', transparent: true, opacity: 0.75 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(map.site.x, 0.02, map.site.z); g.add(ring);
  }
  return g;
}
