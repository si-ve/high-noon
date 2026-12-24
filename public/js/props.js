// The pictures the renderer paints itself (sand, planks, rock, flashes) and its small models: the dynamite, the powder keg, the name tag.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { canvasTexture } from './sprites.js';

const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));

// A round spot of light that fades towards its edge.
export const poolTexture = () => canvasTexture(128, 128, g => { const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64); fade.addColorStop(0, '#ffffff'); fade.addColorStop(0.4, '#8a8a8a'); fade.addColorStop(1, '#000000'); g.fillStyle = fade; g.fillRect(0, 0, 128, 128); });
// Dry dirt: soft patches of lighter and darker sand, grit and a few pebbles. One tile is 14 m and repeats without a seam.
function groundTexture() {
  const S = 512;
  const t = canvasTexture(S, S, g => {
    g.fillStyle = '#d9b67a'; g.fillRect(0, 0, S, S);
    let seed = 23; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const wrapped = (x, y, r, draw) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) draw(x + dx, y + dy); };
    for (let i = 0; i < 70; i++) {                                    // patches
      const r = 30 + rnd() * 90, dark = rnd() < 0.55, alpha = 0.05 + rnd() * 0.09;
      wrapped(rnd() * S, rnd() * S, r, (x, y) => {
        const fade = g.createRadialGradient(x, y, 0, x, y, r);
        fade.addColorStop(0, dark ? `rgba(120,78,40,${alpha})` : `rgba(255,236,190,${alpha})`); fade.addColorStop(1, dark ? 'rgba(120,78,40,0)' : 'rgba(255,236,190,0)');
        g.fillStyle = fade; g.fillRect(x - r, y - r, r * 2, r * 2);
      });
    }
    for (let i = 0; i < 1400; i++) {                                  // grit
      const r = 0.6 + rnd() * 1.4; g.fillStyle = rnd() < 0.6 ? `rgba(110,74,40,${0.1 + rnd() * 0.16})` : `rgba(255,240,205,${0.1 + rnd() * 0.14})`;
      wrapped(rnd() * S, rnd() * S, r, (x, y) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
    }
    for (let i = 0; i < 26; i++) {                                    // pebbles with a lit side
      const r = 2 + rnd() * 3.5, turn = rnd() * 3;
      wrapped(rnd() * S, rnd() * S, r * 2, (x, y) => {
        g.fillStyle = 'rgba(70,46,26,0.35)'; g.beginPath(); g.ellipse(x + 1, y + 1.5, r * 1.15, r * 0.8, turn, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#b89a72'; g.beginPath(); g.ellipse(x, y, r, r * 0.7, turn, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,244,214,0.45)'; g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.3, turn, 0, Math.PI * 2); g.fill();
      });
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(50, 50); t.anisotropy = 8; return t;
}
// The ground itself, with wide patches of lighter and darker land painted into its corners.
export function groundMesh() {
  const geo = new THREE.PlaneGeometry(700, 700, 70, 70), colors = [];
  let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < geo.attributes.position.count; i++) { const v = 0.86 + rnd() * 0.2; colors.push(v * 1.02, v, v * 0.96); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: groundTexture(), vertexColors: true }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = 1; return m;      // drawn after the field that covers it
}
// Pale planks with seams, multiplied onto the walls' own colours. 256 px are 2 m.
export function grainTexture() {
  const t = canvasTexture(256, 256, g => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      g.fillStyle = `rgba(0,0,0,${0.02 + rnd() * 0.12})`; g.fillRect(0, y, 256, 32);
      g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, y, 256, 2); g.fillRect(rnd() * 256, y, 2, 32);
      g.fillStyle = 'rgba(0,0,0,0.13)'; for (let k = 0; k < 16; k++) g.fillRect(rnd() * 256, y + 4 + rnd() * 26, 12 + rnd() * 40, 1);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}
// Blotches and cracks for the mine's rock, multiplied onto its colours like the planks in town.
export function rockTexture() {
  const t = canvasTexture(256, 256, g => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.13})`; g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, 4 + rnd() * 24, 3 + rnd() * 12, rnd() * 3, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) { let x = rnd() * 256, y = rnd() * 256; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo(x += rnd() * 40 - 20, y += rnd() * 30); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.35, 0.35); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}
export const flashTexture = () => canvasTexture(64, 64, g => {
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(0.35, 'rgba(255,190,60,0.95)'); r.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = r; g.beginPath();
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = i % 2 ? 13 : 31; g.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d); }
  g.fill();
});
export function nameTag(name, color) {
  const map = canvasTexture(256, 64, g => {
    g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = '#000'; g.strokeText(name, 128, 32, 246); g.fillStyle = color; g.fillText(name, 128, 32, 246);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false })); s.scale.set(1.7, 0.425, 1); s.position.y = 2.3; return s;
}

export function bundle() {
  const g = new THREE.Group();
  for (const [x, y] of [[-0.09, 0.07], [0.09, 0.07], [0, 0.2]]) { const s = box(0.15, 0.15, 0.5, '#c0262a'); s.position.set(x, y, 0); g.add(s); }
  const band = box(0.38, 0.3, 0.08, '#2a1a0e'); band.position.set(0, 0.13, 0); g.add(band);
  const fuse = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.2, 0.24], [0, 0.23, 0.31], [0, 0.32, 0.27], [0, 0.37, 0.12], [0, 0.4, 0]].map(p => new THREE.Vector3(...p))), 12, 0.011, 5), new THREE.MeshLambertMaterial({ color: '#d8cfbc' })); g.add(fuse);      // out of the top stick, to the spark
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe36b' })); spark.position.set(0, 0.4, 0); g.add(spark);
  g.userData.spark = spark;
  g.rotation.y = 0.75;            // show the sticks side-on from the street and from both spawns
  return g;
}

// A powder keg, whole and blown apart. Same footprint as its collision box.
export function kegGeometry(blown) {
  const tube = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 12), color, 0, y, 0);
  if (blown) return bakeParts([tube(0.5, 0.46, 0.22, '#241610', 0.11), ...[0, 1, 2, 3, 4].map(i => { const m = part(new THREE.BoxGeometry(0.12, 0.7, 0.05), '#35231a', Math.cos(i * 1.3) * 0.4, 0.45, Math.sin(i * 1.3) * 0.4); m.rotation.set(Math.sin(i) * 0.3, i, Math.cos(i * 2) * 0.3); return m; })]);
  return bakeParts([tube(0.46, 0.46, 0.9, '#8a5a2e', 0.45), tube(0.52, 0.52, 0.42, '#a82a1a', 0.45), tube(0.49, 0.49, 0.07, '#2a2a2a', 0.1), tube(0.49, 0.49, 0.07, '#2a2a2a', 0.8), tube(0.05, 0.05, 0.16, '#111111', 0.98)]);
}
export const starTexture = () => canvasTexture(64, 64, g => {
  g.fillStyle = '#ffd21f'; g.strokeStyle = '#3a1a00'; g.lineWidth = 4; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, d = i % 2 ? 13 : 29; g.lineTo(32 + Math.cos(a) * d, 34 + Math.sin(a) * d); }
  g.closePath(); g.fill(); g.stroke();
});
