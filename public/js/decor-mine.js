// Set dressing for Devil's Mine. Purely visual, like the town's: small rubble, timbering, rails, lamps and signs.
import * as THREE from 'three';
import { box, sky, sunDisc, textPlane } from './decor.js';

const TIMBER = '#4a2b17', IRON = '#4a4c52', ROCK = ['#5e5046', '#6d6055', '#7d6f60'];

export function buildMineDecor(map) {
  const g = new THREE.Group();
  g.add(sky(), sunDisc());
  let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const chunk = (x, y, z, s) => { const m = box(g, s, s * (0.5 + rnd() * 0.6), s * (0.7 + rnd() * 0.6), ROCK[Math.floor(rnd() * 3)], x, y, z); m.rotation.set(rnd() * 0.5, rnd() * 3, rnd() * 0.5); };

  // Ragged tops on every rock face, and hills beyond the walls
  for (const b of map.boxes) {
    if (b.kind !== 'rock' && b.kind !== 'wall') continue;
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
    for (let i = 0; i < Math.ceil((w + d) * 0.7); i++) chunk(b.min[0] + rnd() * w, b.max[1] + 0.05, b.min[2] + rnd() * d, 0.4 + rnd() * 0.9);
  }
  [[-120, -70, 70, 38], [-40, -130, 90, 30], [70, -125, 60, 46], [130, -20, 50, 34], [110, 100, 80, 28], [-10, 140, 70, 40], [-130, 60, 60, 44]].forEach(([x, z, w, h], i) => {
    box(g, w, h, w * 0.7, ROCK[i % 3], x, h / 2 - 1, z); box(g, w * 0.6, h * 0.3, w * 0.4, ROCK[(i + 1) % 3], x, h * 1.1, z);
  });

  // Timber frames and lamps along the tunnels
  for (const side of [-1, 1]) for (const z of [-18, 18]) {
    for (let x = 12; x <= 24; x += 3) {
      box(g, 0.25, 0.25, 8, TIMBER, side * x, 3.08, z);
      for (const s of [-1, 1]) box(g, 0.18, 0.9, 0.18, TIMBER, side * x, 2.75, z + s * 3.6);
    }
    for (const x of [15, 21]) {
      box(g, 0.04, 0.4, 0.04, '#222222', side * x, 2.8, z);
      box(g, 0.3, 0.34, 0.3, '#ffd27a', side * x, 2.45, z, { emissive: '#ffb23c', emissiveIntensity: 1 });
    }
  }
  // Cart rails: through both tunnels and across the pit
  for (const z of [-18.5, -5.5, 5.5, 17.5]) {
    for (const s of [-0.45, 0.45]) box(g, 56, 0.05, 0.07, IRON, 0, 0.04, z + s);
    for (let x = -28; x <= 28; x += 0.8) box(g, 0.2, 0.025, 1.3, TIMBER, x, 0.012, z);
  }
  // Wheels and a heap of ore on every cart
  for (const b of map.boxes) {
    if (b.color !== '#4a4d55') continue;
    const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
    for (const dx of [-0.45, 0.45]) for (const z of [b.min[2] - 0.03, b.max[2] + 0.03]) { box(g, 0.36, 0.36, 0.06, '#15171b', cx + dx, 0.2, z); box(g, 0.1, 0.1, 0.08, '#c9a227', cx + dx, 0.2, z); }
    for (let i = 0; i < 7; i++) box(g, 0.2, 0.16, 0.2, i % 3 ? '#8a6a2a' : '#d4af37', cx - 0.5 + rnd(), b.max[1] + 0.06, cz - 0.3 + rnd() * 0.6);
  }
  // The headframe wheel, the signs and loose stones
  for (let k = 0; k < 4; k++) { const spoke = box(g, 0.14, 2.4, 0.14, IRON, 0, 6.9, 0); spoke.rotation.z = k * Math.PI / 4; }
  box(g, 0.3, 1.4, 0.3, TIMBER, 0, 6.2, 0);
  const sign = (text, x, y, z, turn, w = 4) => { const s = textPlane(text, w, w * 0.22); s.position.set(x, y, z); s.rotation.y = turn; g.add(s); };
  for (const side of [-1, 1]) {
    sign("DEVIL'S MINE", side * 3.02, 4.4, 0, side * Math.PI / 2); for (const z of [-1.6, 1.6]) box(g, 0.06, 0.32, 0.06, '#222222', side * 2.99, 4.9, z);       // it hangs from the beam
    sign('NORTH SHAFT', side * 25.06, 3.75, -18, side * Math.PI / 2, 3.4);
    sign('SOUTH SHAFT', side * 25.06, 3.75, 18, side * Math.PI / 2, 3.4);
  }
  for (let i = 0; i < 260; i++) { const s = 0.07 + rnd() * 0.16; chunk(-39 + rnd() * 78, s * 0.15, -29 + rnd() * 58, s); }

  const ring = new THREE.Mesh(new THREE.RingGeometry(map.site.radius - 0.25, map.site.radius, 64), new THREE.MeshBasicMaterial({ color: '#b3262a', transparent: true, opacity: 0.75 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(map.site.x, 0.07, map.site.z); g.add(ring);
  return g;
}
