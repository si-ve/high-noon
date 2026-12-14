// The ground of a map, painted once: sand, wheel ruts and the soft shade where things meet the earth.
// Everything is drawn here in the browser; nothing is downloaded.
import * as THREE from 'three';

// Footprint of everything that stands on the ground.
export const groundShadows = map => map.boxes.filter(b => b.min[1] <= 0.05).map(b => ({ x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2], height: b.max[1] }));

const PX = 24;                 // per metre

export function paintGround(map) {
  const { minX, maxX, minZ, maxZ } = map.size, c = document.createElement('canvas');
  c.width = Math.min(2048, Math.round((maxX - minX) * PX)); c.height = Math.min(2048, Math.round((maxZ - minZ) * PX));
  const g = c.getContext('2d'), sx = c.width / (maxX - minX), sz = c.height / (maxZ - minZ);
  let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#dbb87a'; g.fillRect(0, 0, c.width, c.height);
  const blot = (x, y, r, color) => {
    const fade = g.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, color); fade.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = fade; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 420; i++) blot(rnd() * c.width, rnd() * c.height, 20 + rnd() * 90, rnd() < 0.5 ? 'rgba(150,105,55,0.16)' : 'rgba(240,215,160,0.18)');   // patches
  for (let i = 0; i < 26000; i++) { const v = 110 + rnd() * 120; g.fillStyle = `rgba(${v},${v - 35},${v - 80},0.3)`; g.fillRect(rnd() * c.width, rnd() * c.height, 1 + rnd() * 3, 1 + rnd() * 3); }   // grit
  if (map.id !== 'mine') for (const z of [-2.4, -1.0, 4.6, 6.0]) {                  // wheel ruts down the street
    for (const [width, color] of [[0.34, 'rgba(120,82,42,0.22)'], [0.18, 'rgba(105,70,36,0.28)']]) {
      g.strokeStyle = color; g.lineWidth = width * sz; g.beginPath();
      for (let x = -30; x <= 30; x += 2) g[x === -30 ? 'moveTo' : 'lineTo']((x - minX) * sx, (z - minZ + Math.sin(x * 0.31 + z) * 0.08) * sz);
      g.stroke();
    }
  }
  // Soft shade: the same footprint drawn several times, each a little larger and very faint.
  for (const s of groundShadows(map)) {
    const reach = Math.min(0.75, 0.25 + s.height * 0.15);
    for (let k = 1; k <= 8; k++) {
      const grow = reach * k / 8;
      g.fillStyle = 'rgba(55,30,10,0.07)'; g.beginPath();
      g.roundRect((s.x0 - grow - minX) * sx, (s.z0 - grow - minZ) * sz, (s.x1 - s.x0 + 2 * grow) * sx, (s.z1 - s.z0 + 2 * grow) * sz, grow * sx);
      g.fill();
    }
  }
  return c;
}

// A plane over the playing field, just above the endless ground around it.
export function buildGround(map) {
  const { minX, maxX, minZ, maxZ } = map.size;
  const texture = new THREE.CanvasTexture(paintGround(map)); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(maxX - minX, maxZ - minZ), new THREE.MeshLambertMaterial({ map: texture, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  mesh.rotation.x = -Math.PI / 2; mesh.position.set((minX + maxX) / 2, 0.001, (minZ + maxZ) / 2); mesh.receiveShadow = true;
  return mesh;
}
