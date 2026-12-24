// Set dressing for San Perdido. Purely visual: the belfry, roof beams, awnings, strings of paper flags, flower pots and candles.
// Nothing here has collision, so what stands at eye level is small or right against a wall.
import * as THREE from 'three';
import { box, cactus, hangLantern, horizon, rings, sky, sunDisc, textPlane, wagonWheels } from './decor.js';

const BEAM = '#5a3a20', CLAY = '#a8553a', BRASS = '#c9a227', PAPER = ['#d6453d', '#f0b429', '#2f8f83', '#e8e0cc', '#c2527f', '#3f6fae'];

export function buildMissionDecor(map) {
  const g = new THREE.Group();
  g.add(sky(), sunDisc(), horizon('backdrop-mesas'));
  let seed = 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sign = (text, x, y, z, turn, w = 3.4) => { const s = textPlane(text, w, w * 0.22); s.position.set(x, y, z); s.rotation.y = turn; g.add(s); };
  const cross = (x, y, z, h = 1.4, turn = 0) => { box(g, 0.14, h, 0.14, BEAM, x, y + h / 2, z); box(g, turn ? 0.14 : h * 0.6, 0.14, turn ? h * 0.6 : 0.14, BEAM, x, y + h * 0.68, z); };

  // ---- the bell tower: an open belfry on top of the solid shaft, its bell, a clay roof and a cross ----
  for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) box(g, 0.6, 2.4, 0.6, '#ece2cc', x, 10.2, z);
  box(g, 4.4, 0.3, 4.4, '#cfc4ac', 0, 9.1, 0); box(g, 4.4, 0.4, 4.4, '#cfc4ac', 0, 11.6, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3, 1.8, 4), new THREE.MeshLambertMaterial({ color: CLAY })); roof.position.set(0, 12.7, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
  cross(0, 13.5, 0, 1.5);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.72, 1, 14), new THREE.MeshLambertMaterial({ color: BRASS })); bell.position.set(0, 10.5, 0); g.add(bell);
  box(g, 3.2, 0.16, 0.16, BEAM, 0, 11.1, 0);
  for (const s of [-1, 1]) { sign('SAN PERDIDO', 0, 3.6, s * 2.03, s < 0 ? Math.PI : 0); hangLantern(g, map, 0, 2.2, s * 2.3); }

  // ---- roof beams through the clay walls, a hand's width under the edge of every higher house ----
  for (const b of map.boxes) {
    if (b.kind !== 'building' || b.min[1] > 0 || b.max[1] < 2.4 || b.max[1] > 5) continue;
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2], y = b.max[1] - 0.35; if (Math.max(w, d) < 5) continue;
    if (w >= 5) for (let x = b.min[0] + 0.7; x < b.max[0] - 0.4; x += 1.3) box(g, 0.16, 0.16, d + 0.5, BEAM, x, y, (b.min[2] + b.max[2]) / 2);
    else for (let z = b.min[2] + 0.7; z < b.max[2] - 0.4; z += 1.3) box(g, w + 0.5, 0.16, 0.16, BEAM, (b.min[0] + b.max[0]) / 2, y, z);
  }

  // ---- paper flags on strings, well over everybody's head ----
  const flags = (x0, z0, x1, z1, y0, y1 = y0) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.55), turn = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) {
      const f = i / n, y = y0 + (y1 - y0) * f - Math.sin(Math.PI * f) * 0.7, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f;
      box(g, 0.6, 0.02, 0.02, '#3a2a1c', x, y, z).rotation.y = turn; box(g, 0.34, 0.36, 0.015, PAPER[i % PAPER.length], x, y - 0.2, z).rotation.y = turn;
    }
  };
  for (const s of [-1, 1]) {
    flags(-5.5, s * 9.5, 0, s * 2, 4.3, 6.2); flags(0, s * 2, 11, s * 8, 6.2, 3.9); flags(-11, s * 6, -2, 0, 4.6, 6.2); flags(26, s * 5, 11.3, s * 7.7, 4.8, 3.9);
    flags(-5.5, s * 18, 5.5, s * 18, 4.4, 4);
  }

  for (const s of [-1, 1]) {
    // The church: a stepped gable with a cross over each door, candles on the altar; the market: awnings, baskets and strings of chillies
    box(g, 6, 1, 0.5, '#ece2cc', -17.7, 5.5, s * 7.7); box(g, 3.4, 1, 0.5, '#ece2cc', -17.7, 6.5, s * 7.7); cross(-17.7, 7, s * 7.7);
    sign('IGLESIA', -17.75, 3.4, s * 8.04, s < 0 ? Math.PI : 0); hangLantern(g, map, -20.2, 2.7, s * 8.4); hangLantern(g, map, -15.2, 2.7, s * 8.4);
    for (let i = 0; i < 5; i++) {                                                  // they stand on the altar (1.1 m high); the middle one burns
      const tall = 0.24 + rnd() * 0.12, x = -25.5 + i * 0.28, z = s * (0.35 + rnd() * 0.7); box(g, 0.07, tall, 0.07, '#f3ead2', x, 1.1 + tall / 2, z);
      if (i === 2) box(g, 0.06, 0.12, 0.06, '#ffd27a', x, 1.1 + tall + 0.06, z, { emissive: '#ffb23c', emissiveIntensity: 1 });
    }
    sign('MERCADO', 18.75, 3.2, s * 7.74, s < 0 ? Math.PI : 0); for (const x of [17, 20.5]) box(g, 0.2, 3.5, 0.2, BEAM, x, 1.75, s * 7.7); box(g, 3.7, 0.2, 0.2, BEAM, 18.75, 3.5, s * 7.7);
    const awning = (x0, x1, z, color, y = 2.75) => { for (let k = 0, w = (x1 - x0) / 6; k < 6; k++) box(g, w, 0.05, 2.3, k % 2 ? '#ece2cc' : color, x0 + w * (k + 0.5), y, s * z).rotation.x = s * 0.14; for (const x of [x0 + 0.05, x1 - 0.05]) for (const dz of [-1, 1]) box(g, 0.07, y, 0.07, BEAM, x, y / 2, s * (z + dz)); };
    awning(22.4, 25.2, 6, s < 0 ? '#a8323a' : '#2f6f73'); awning(12.7, 15.3, 6, s < 0 ? '#c9812e' : '#3f6fae');
    for (const [x, z] of [[23, 6.2], [23.7, 5.8], [24.5, 6.1], [13.4, 5.8], [14.4, 6]]) for (let k = 0; k < 7; k++) box(g, 0.15, 0.13, 0.15, ['#c2371f', '#e0a526', '#6d8f2f'][(k + Math.round(x)) % 3], x - 0.2 + rnd() * 0.4, 1.07, s * (z - 0.2 + rnd() * 0.4));
    for (let k = 0; k < 9; k++) box(g, 0.1, 0.16, 0.1, '#b3261a', 20.44 + rnd() * 0.05, 1.3 + k * 0.13, s * (12 + (k % 2) * 0.08));
    hangLantern(g, map, 18.75, 2.5, s * 5.2);
    // Lanterns at the corners of the lanes, flower pots along the walls
    for (const [x, z] of [[-12.3, 12], [5.2, 13], [-5.2, 13], [12.3, 14], [-19.2, 16.2], [20.2, 17]]) hangLantern(g, map, x, 2.7, s * z);
    for (const [x, z] of [[-5.25, 11.5], [-5.25, 16.8], [-12.25, 17.5], [-19.25, 17.4], [-3.1, 22.9], [3.1, 22.9], [20.25, 10], [10.6, 8.25], [-10.7, 4.6]]) {
      box(g, 0.34, 0.34, 0.34, CLAY, x, 0.17, s * z); box(g, 0.16, 0.24, 0.16, '#5d8a3a', x, 0.43, s * z); for (let k = 0; k < 5; k++) box(g, 0.13, 0.13, 0.13, k % 2 ? '#c2527f' : '#5d8a3a', x - 0.12 + rnd() * 0.24, 0.4 + rnd() * 0.15, s * z - 0.12 + rnd() * 0.24);
    }
    cactus(g, 27.3, s * 23.2, 1.2); cactus(g, -27.4, s * 24.6, 1.1); cactus(g, 11, s * 36, 2.2); cactus(g, -20, s * 38, 2.6);
  }
  for (const r of map.interiors) hangLantern(g, map, (r.min[0] + r.max[0]) / 2, 2.75, (r.min[2] + r.max[2]) / 2);
  wagonWheels(g, map);
  for (const [x, z, w, h, d] of [[-38, -14, 9, 4, 8], [-40, 12, 10, 5, 9], [39, -8, 9, 5, 10], [40, 18, 8, 4, 8], [-8, -40, 12, 4, 8], [6, 41, 11, 5, 8]]) box(g, w, h, d, z < 0 ? '#c98f5f' : '#ece2cc', x, h / 2, z);   // more of the town beyond the wall
  for (let i = 0; i < 150; i++) { const s = 0.06 + rnd() * 0.12; box(g, s, s * 0.5, s, '#a98a63', -27 + rnd() * 54, s * 0.2, -29 + rnd() * 58); }
  rings(g, map);
  return g;
}
