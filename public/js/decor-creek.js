// Set dressing for Nugget Creek. Purely visual: the water, the pickets on the stockades, tents, sluices and gold.
import * as THREE from 'three';
import { box, sky, sunDisc, textPlane } from './decor.js';

const TIMBER = '#4a2b17', PLANK = '#9a7648', IRON = '#4a4c52', MUD = '#6b5a45', GOLD = '#d4af37', PINE = ['#2f4a2a', '#3a5a30', '#27402a'];
const ROCK = ['#5e5046', '#6d6055', '#7d6f60'], FLAG = { west: '#c0392b', east: '#2f6fc0' };

function waterSheet(map) {
  const pos = [], y = 0.2;
  for (const [x0, x1, z0, z1] of map.water) pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
  // Under the bridges the creek runs on (nobody wades there: the deck carries them)
  for (const [z0, z1] of map.bridges) {
    const mid = (z0 + z1) / 2, cx = map.creek.bend(mid), hw = map.creek.reach(mid);
    if (Math.abs(mid) < map.creek.island) continue;
    pos.push(cx - hw, y, z0, cx - hw, y, z1, cx + hw, y, z1, cx - hw, y, z0, cx + hw, y, z1, cx + hw, y, z0);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#3d8f93', transparent: true, opacity: 0.8, emissive: '#0c2a30', emissiveIntensity: 0.6 }));
  mesh.name = 'water'; return mesh;
}

export function buildCreekDecor(map) {
  const g = new THREE.Group();
  g.add(sky(), sunDisc(), waterSheet(map));
  let seed = 57; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const chunk = (x, y, z, s, colors = ROCK) => { const m = box(g, s, s * (0.5 + rnd() * 0.6), s * (0.7 + rnd() * 0.6), colors[Math.floor(rnd() * colors.length)], x, y, z); m.rotation.set(rnd() * 0.5, rnd() * 3, rnd() * 0.5); };
  const sign = (text, x, y, z, turn, w = 4) => { const s = textPlane(text, w, w * 0.22); s.position.set(x, y, z); s.rotation.y = turn; g.add(s); };
  const lamp = (x, y, z) => { box(g, 0.05, 0.3, 0.05, '#222222', x, y + 0.3, z); box(g, 0.26, 0.3, 0.26, '#ffd27a', x, y, z, { emissive: '#ffb23c', emissiveIntensity: 1 }); };
  const pine = (x, y, z, h) => {
    box(g, 0.5, h * 0.45, 0.5, TIMBER, x, y + h * 0.22, z);
    for (let k = 0; k < 4; k++) { const w = (1 - k / 4.6) * h * 0.42, m = box(g, w, h * 0.2, w, PINE[k % 3], x, y + h * (0.4 + k * 0.17), z); m.rotation.y = k * 0.6; }
  };
  const inWater = (x, z) => map.water.some(w => x > w[0] - 0.6 && x < w[1] + 0.6 && z > w[2] && z < w[3]);

  // ---- the creek: muddy banks, pebbles, reeds, lighter streaks where it runs fast ----
  for (const [x0, x1, z0, z1] of map.water) {
    const mid = (z0 + z1) / 2;
    for (const [x, out] of [[x0, -1], [x1, 1]]) {
      if (Math.abs(x) <= map.creek.island + 0.01 && Math.abs(mid) < map.creek.island) { box(g, 0.7, 0.24, z1 - z0 + 0.1, '#8a7658', x - out * 0.3, 0.1, mid); continue; }     // the island's shore
      box(g, 1.1, 0.24, z1 - z0 + 0.7, MUD, x + out * 0.4, 0.1, mid).rotation.y = (rnd() - 0.5) * 0.2;
      if (rnd() < 0.4) chunk(x + out * (0.3 + rnd() * 0.9), 0.12, z0 + rnd(), 0.25 + rnd() * 0.4);
      if (rnd() < 0.22) for (let k = 0; k < 4; k++) box(g, 0.05, 0.7 + rnd() * 0.5, 0.05, k % 2 ? '#6f8a3a' : '#8a9a4a', x + out * (0.2 + rnd() * 0.5), 0.5, z0 + rnd() * 2).rotation.z = (rnd() - 0.5) * 0.3;
    }
    if (rnd() < 0.3) box(g, 0.12, 0.02, 1 + rnd() * 1.4, '#bfe3df', x0 + 0.8 + rnd() * Math.max(0.2, x1 - x0 - 1.6), 0.215, mid);
    if (rnd() < 0.15) chunk(x0 + 1 + rnd() * Math.max(0.2, x1 - x0 - 2), 0.15, mid, 0.5 + rnd() * 0.5);          // a stone in the stream
  }
  // ---- bridges: plank decks on log sleepers, posts with lamps ----
  for (const [z0, z1] of map.bridges) {
    const mid = (z0 + z1) / 2, island = Math.abs(mid) < map.creek.island;
    const spans = island ? [[map.creek.bend(mid) - map.creek.reach(mid) - 1, -map.creek.island], [map.creek.island, map.creek.bend(mid) + map.creek.reach(mid) + 1]]
      : [[map.creek.bend(mid) - map.creek.reach(mid) - 1.2, map.creek.bend(mid) + map.creek.reach(mid) + 1.2]];
    for (const [a, b] of spans) {
      for (let x = a; x < b; x += 0.42) box(g, 0.38, 0.06, z1 - z0 - 0.3, rnd() < 0.5 ? PLANK : '#8a6a40', x + 0.19, 0.03, mid);
      for (const z of [z0 + 0.1, z1 - 0.1]) {
        for (const x of [a, (a + b) / 2, b]) box(g, 0.2, 1.3, 0.2, TIMBER, x, 0.65, z);
        if (!island || a < 0) lamp(a, 1.5, z); else lamp(b, 1.5, z);
      }
    }
  }

  // ---- stockades: pointed pickets on top, a roof and a flag on each blockhouse ----
  for (const b of map.boxes) {
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2], side = (b.min[0] + b.max[0]) < 0 ? 'west' : 'east';
    if (b.kind === 'wall' && b.max[1] === 5 && Math.min(w, d) <= 1.01) {
      const along = w > d, n = Math.round(Math.max(w, d) / 0.5);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, m = box(g, 0.3, 0.3, 0.3, i % 2 ? '#5a3a20' : '#6a4526', along ? b.min[0] + t * w : (b.min[0] + b.max[0]) / 2, 5.05, along ? (b.min[2] + b.max[2]) / 2 : b.min[2] + t * d);
        m.rotation.set(Math.PI / 4, 0, Math.PI / 4);
      }
      for (let i = 0; i <= Math.max(w, d); i += 1) box(g, along ? 0.06 : w + 0.04, 5, along ? d + 0.04 : 0.06, '#3a2414', along ? b.min[0] + i : (b.min[0] + b.max[0]) / 2, 2.5, along ? (b.min[2] + b.max[2]) / 2 : b.min[2] + i);    // gaps between the logs
    }
    if (b.kind === 'wall' && b.max[1] === 7) {                                     // blockhouse
      const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2, face = cx < 0 ? b.max[0] : b.min[0], out = cx < 0 ? 1 : -1;
      box(g, w + 1.2, 0.3, d + 1.2, TIMBER, cx, 7.15, cz); box(g, w * 0.7, 0.5, d * 0.7, '#5a3a20', cx, 7.5, cz); box(g, w * 0.35, 0.5, d * 0.35, '#6a4526', cx, 8, cz);
      box(g, 0.12, 4, 0.12, '#2a1a10', cx, 10.2, cz); box(g, 0.04, 0.9, 1.5, FLAG[side], cx, 11.7, cz + 0.8);
      box(g, 0.06, 2.3, 1.3, '#2a1a10', face + out * 0.04, 1.15, cz);                                   // its door
      for (const z of [cz - 2.4, cz + 2.4]) box(g, 0.06, 0.5, 1, '#1a120c', face + out * 0.04, 5.2, z); // loopholes
      sign(side === 'west' ? 'FORT RECKLESS' : 'FORT PROSPECT', face + out * 0.08, 3.6, cz, out * Math.PI / 2, 4.4);
    }
    if (b.color === '#d9cdb0') {                                                   // tents: a ridge roof, a pole, a dark flap
      const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
      for (const s of [-1, 1]) { const m = box(g, w * 0.78, 0.06, d + 0.3, s < 0 ? '#e6dcc2' : '#cfc2a2', cx + s * w * 0.26, b.max[1] + 0.48, cz); m.rotation.z = -s * 0.75; }
      box(g, 0.1, 0.1, d + 0.6, TIMBER, cx, b.max[1] + 0.98, cz); box(g, 0.9, 1.6, 0.05, '#3a3024', cx, 0.8, b.max[2] + 0.03); box(g, 0.9, 1.6, 0.05, '#3a3024', cx, 0.8, b.min[2] - 0.03);
    }
    if (b.color === '#6b4a2a') {                                                   // wagon: wheels, a tilt of canvas
      const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
      for (const x of [b.min[0] + 0.6, b.max[0] - 0.6]) for (const z of [b.min[2] - 0.06, b.max[2] + 0.06]) { for (let k = 0; k < 4; k++) box(g, 1.1, 0.1, 0.08, '#2a1a10', x, 0.55, z).rotation.z = k * Math.PI / 4; }
      for (let k = 0; k < 3; k++) box(g, 0.08, 1, d + 0.1, '#e6dcc2', cx - 1.2 + k * 1.2, b.max[1] + 0.5, cz);
      box(g, w - 0.4, 0.06, d + 0.1, '#d9cdb0', cx, b.max[1] + 1.02, cz);
    }
    if (b.color === '#4a4d55') {                                                   // ore carts
      const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
      for (const dx of [-0.45, 0.45]) for (const z of [b.min[2] - 0.03, b.max[2] + 0.03]) box(g, 0.36, 0.36, 0.06, '#15171b', cx + dx, 0.2, z);
      for (let i = 0; i < 7; i++) box(g, 0.2, 0.16, 0.2, i % 3 ? '#8a6a2a' : GOLD, cx - 0.5 + rnd(), b.max[1] + 0.06, cz - 0.3 + rnd() * 0.6);
    }
    if (b.kind === 'cover' && b.max[1] === 0.7) {                                  // sluice boxes: trestles, water running down, gold in the riffles
      const cx = (b.min[0] + b.max[0]) / 2;
      box(g, w * 0.6, 0.03, d - 0.1, '#bfe3df', cx, 0.715, (b.min[2] + b.max[2]) / 2);
      for (let z = b.min[2] + 0.5; z < b.max[2]; z += 1.5) { box(g, w + 0.5, 0.08, 0.1, TIMBER, cx, 0.45, z); if (rnd() < 0.6) box(g, 0.08, 0.05, 0.08, GOLD, cx - 0.1 + rnd() * 0.2, 0.74, z + 0.3); }
    }
    if (b.kind === 'rock') {                                                       // ragged tops
      for (let i = 0; i < Math.ceil((w + d) * 0.6); i++) chunk(b.min[0] + rnd() * w, b.max[1] + 0.05, b.min[2] + rnd() * d, 0.4 + rnd() * 0.9);
    }
  }
  // The walk behind each stockade: posts under it, a rail on the yard side
  for (const s of [-1, 1]) {
    for (let z = -17; z <= 17; z += 3.4) box(g, 0.2, 3.6, 0.2, TIMBER, s * 57.9, 1.8, z);
    box(g, 0.08, 0.08, 31, TIMBER, s * 57.95, 4.9, s * -1.5); for (let z = -17; z <= 13; z += 2) box(g, 0.1, 0.9, 0.1, TIMBER, s * 57.95, 4.45, s * -z - s * 3);
    for (const z of [-2.4, 2.4]) lamp(s * 53.8, 3.2, z);
  }

  // ---- the works on each side (the east is the west turned half a circle) ----
  for (const s of [-1, 1]) {
    const P = (x, z) => [s * x, s * z], turn = s < 0 ? 0 : Math.PI;
    // The mine in the hill: a timbered mouth, rails to the stamp mill, pines on top
    { const [x, z] = P(-33.9, -45); for (const dz of [-1.3, 1.3]) box(g, 0.3, 2.6, 0.3, TIMBER, x, 1.3, z + dz); box(g, 0.3, 0.3, 3.2, TIMBER, x, 2.75, z); box(g, 0.1, 2.5, 2.3, '#120c08', x - s * -0.02, 1.25, z);
      sign('LUCKY STRIKE', x - s * 0.12, 3.6, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, 3.6); lamp(x + (s < 0 ? 0.3 : -0.3), 2.3, z + 1.3); }
    for (const dz of [-0.45, 0.45]) { const [x, z] = P(-30, -45 + dz); box(g, 8, 0.05, 0.07, IRON, x, 0.04, z); }
    for (let k = 0; k < 10; k++) { const [x, z] = P(-33.6 + k * 0.8, -45); box(g, 0.2, 0.025, 1.3, TIMBER, x, 0.012, z); }
    for (const [px, pz, h] of [[-46, -48, 7], [-40, -42, 5.5], [-37, -50, 6.5], [-47, -41, 5]]) { const [x, z] = P(px, pz); pine(x, 6, z, h); }
    // The stamp mill: roof, chimney, and a water wheel on the creek side
    { const [x, z] = P(-20.5, -30.5);
      for (const k of [-1, 1]) { const m = box(g, 12, 0.2, 5.4, k < 0 ? '#5a3a20' : '#4f3319', x, 6.9, z + k * 2.3); m.rotation.x = k * 0.42; }
      box(g, 1, 3.5, 1, '#5d5146', x - s * 3, 8.2, z); sign('STAMP MILL', x, 4.6, z + s * 4.56, turn, 4.4);
      const [wx, wz] = P(-14.6, -30.5); for (let k = 0; k < 6; k++) box(g, 0.25, 4.6, 0.16, TIMBER, wx, 2.4, wz).rotation.x = k * Math.PI / 6;
      box(g, 0.9, 0.3, 0.3, IRON, wx - s * 0.3, 2.4, wz); for (const dz of [-1, 1]) box(g, 0.1, 2.6, 2.2, '#1a120c', x - s * 5.54, 1.4, z + dz * 2.2); }
    // The assay office: a porch roof, a door, a sign, scales of gold in the window
    { const [x, z] = P(-35, 23), front = z - s * 3.02;
      box(g, 6.6, 0.15, 7, '#5a3a20', x, 4.1, z); box(g, 6, 0.12, 1.8, '#6a4526', x, 2.9, front - s * 0.9).rotation.x = s * 0.18;
      for (const dx of [-2.8, 2.8]) box(g, 0.14, 2.9, 0.14, TIMBER, x + dx, 1.45, front - s * 1.7);
      box(g, 1, 2.1, 0.05, '#2a1a10', x - 1.2, 1.05, front - s * 0.02); box(g, 1.4, 1, 0.05, '#28384a', x + 1.3, 1.7, front - s * 0.02); box(g, 0.3, 0.1, 0.06, GOLD, x + 1.3, 1.4, front - s * 0.05);
      sign('ASSAY OFFICE', x, 3.55, front - s * 0.04, s < 0 ? Math.PI : 0, 4.2); lamp(x - 2.8, 2.5, front - s * 1.7); }
    // Claims: stakes, picks and shovels left standing, pans by the water, heaps of spoil
    for (const [cx, cz, label] of [[-48, -26, 'CLAIM 7'], [-24, 24, 'CLAIM 12'], [-20, -12, 'CLAIM 3'], [-42, 6, 'KEEP OFF']]) {
      const [x, z] = P(cx, cz); box(g, 0.1, 1.5, 0.1, TIMBER, x, 0.75, z); sign(label, x, 1.35, z + s * 0.07, turn, 1.5);
      const pick = box(g, 0.06, 1.1, 0.06, '#6a4526', x + 1, 0.5, z + 0.4); pick.rotation.z = 0.5; box(g, 0.6, 0.06, 0.06, IRON, x + 0.75, 0.98, z + 0.4).rotation.z = 0.5;
      const spade = box(g, 0.05, 1.2, 0.05, '#6a4526', x - 0.9, 0.6, z - 0.5); spade.rotation.x = 0.25; box(g, 0.22, 0.3, 0.03, IRON, x - 0.9, 0.12, z - 0.64);
      for (let k = 0; k < 9; k++) chunk(x - 1.6 + rnd() * 1.2, 0.1 + rnd() * 0.3, z + 0.8 + rnd() * 1.2, 0.3 + rnd() * 0.4, ['#8a7658', '#7a684c', '#9a8462']);
    }
    for (const [cx, cz] of [[-15, 8], [-16, 26], [-19, -20], [-12.5, -50]]) { const [x, z] = P(cx, cz); if (inWater(x, z)) continue; box(g, 0.5, 0.05, 0.5, '#6a6c72', x, 0.03, z).rotation.y = 0.6; box(g, 0.1, 0.04, 0.1, GOLD, x + 0.05, 0.07, z); }
  }

  // ---- the island: the strike itself ----
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.3, r = 1 + rnd() * 5.5; box(g, 0.14, 0.1, 0.14, GOLD, Math.cos(a) * r, 0.05, Math.sin(a) * r).rotation.y = rnd() * 3; }
  box(g, 0.14, 1.9, 0.14, TIMBER, 0, 0.95, -6.6); sign('NUGGET CREEK', 0, 1.9, -6.52, 0, 3.2); sign('NUGGET CREEK', 0, 1.9, -6.68, Math.PI, 3.2);
  for (let k = 0; k < 14; k++) chunk(-3 + rnd() * 2, 0.15 + rnd() * 0.4, -4.5 + rnd() * 2, 0.4 + rnd() * 0.5, ['#8a7658', '#7a684c', '#9a8462']);

  // ---- beyond the cliffs: hills with pines, and loose stones everywhere ----
  [[-190, -90, 110, 44], [-60, -190, 130, 36], [100, -185, 90, 52], [200, -30, 80, 40], [170, 150, 120, 34], [-20, 200, 110, 46], [-200, 100, 90, 50]].forEach(([x, z, w, h], i) => {
    box(g, w, h, w * 0.7, ROCK[i % 3], x, h / 2 - 1, z); box(g, w * 0.6, h * 0.3, w * 0.4, ROCK[(i + 1) % 3], x, h * 1.1, z);
  });
  for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, r = 1 + rnd() * 0.25; pine(Math.cos(a) * 96 * r, 5.5, Math.sin(a) * 74 * r, 7 + rnd() * 6); }
  for (const b of map.boxes) if (b.kind === 'rock' && b.max[1] === 6 && Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) > 100) {
    const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
    for (let i = 0; i < 60; i++) chunk(b.min[0] + rnd() * w, 6, b.min[2] + rnd() * d, 0.8 + rnd() * 1.6);
  }
  for (let i = 0; i < 420; i++) { const x = -79 + rnd() * 158, z = -59 + rnd() * 118, s = 0.07 + rnd() * 0.16; if (!inWater(x, z)) chunk(x, s * 0.15, z, s); }
  for (let i = 0; i < 160; i++) { const x = -79 + rnd() * 158, z = -59 + rnd() * 118; if (!inWater(x, z) && Math.abs(x - map.creek.bend(z)) < 26) box(g, 0.05, 0.3 + rnd() * 0.25, 0.05, '#7a8a3a', x, 0.15, z).rotation.z = (rnd() - 0.5) * 0.5; }

  const ring = new THREE.Mesh(new THREE.RingGeometry(map.site.radius - 0.25, map.site.radius, 64), new THREE.MeshBasicMaterial({ color: '#b3262a', transparent: true, opacity: 0.75 }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(map.site.x, 0.07, map.site.z); g.add(ring);
  return g;
}
