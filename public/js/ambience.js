// Life in the town (all purely visual): horses, tumbleweeds, drifting dust, circling vultures and the time of day.
import * as THREE from 'three';
import { bakeParts, part } from './merge.js';
import { paintSky } from './decor.js';
import { animateHorse, makeHorse, setHorseDetail } from './horse.js';

// Warm, fairly low sun against cool shade, so that shapes and shadows read.
const HOURS = {
  morning: { tint: '#fff0e4', top: '#6fa8d8', mid: '#ffd4bc', low: '#f2c09c', sky: '#ece6ff', ground: '#b89070', fill: 1.7, sun: '#ffd8b4', power: 1.65, from: [80, 36, -10], disc: '#fff0d8' },
  noon: { tint: '#ffffff', top: '#4f86c6', mid: '#f0cfa4', low: '#e6b684', sky: '#d4e0ff', ground: '#b8926a', fill: 1.75, sun: '#ffe2b4', power: 1.9, from: [62, 54, 22], disc: '#fff3c4' },
  sunset: { tint: '#ffa078', top: '#3f4488', mid: '#ff8a4a', low: '#d45c36', sky: '#d8c4ff', ground: '#9c6450', fill: 1.55, sun: '#ff9a50', power: 2.0, from: [-80, 26, 20], disc: '#ff7a3a' },
  dusk: { tint: '#5c5480', top: '#141b40', mid: '#5e4274', low: '#8e5258', sky: '#bcc0f4', ground: '#66566a', fill: 1.55, sun: '#a8b4ff', power: 1.0, from: [-30, 60, -40], disc: '#e8ecff' },
  // A round in the dark (shared/hours.js): shapes up to some thirty metres, beyond that only what shines.
  night: { tint: '#1a1c34', top: '#04060f', mid: '#141a38', low: '#10142a', sky: '#8090d8', ground: '#2a2a40', fill: 1.05, sun: '#8ea2ff', power: 0.65, from: [-30, 60, -40], disc: '#e8ecff', fog: [10, 62], clouds: 0.12 },
};

// A round mote: a plain point is a square, which shows when one drifts past your nose.
function speck() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function tumbleweed() {
  const geo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.45, 1), 1);
  const mat = new THREE.LineBasicMaterial({ color: '#7a5a2a' });
  const outer = new THREE.LineSegments(geo, mat), inner = new THREE.LineSegments(geo, mat);
  inner.scale.setScalar(0.7); inner.rotation.set(1, 2, 0.5); outer.add(inner);
  return outer;
}

// Everything that moves goes into `scene` (the map's own group); `stage` is the real scene with the sky colour and fog.
export function createAmbience(scene, { stage = scene, hemisphere, sunLight, skyMesh, sunDisc, horizon, map }) {
  const { minX, maxX, minZ, maxZ } = map.size;
  const weeds = (map.ambient?.weeds ?? []).map(({ z, x0, x1 }, i) => {
    const mesh = tumbleweed(); scene.add(mesh);
    const scale = 0.7 + (i % 3) * 0.25; mesh.scale.setScalar(scale);
    return { mesh, z, x0, x1, x: x0 + (i * 17) % (x1 - x0), speed: 1.6 + (i % 4) * 0.6, radius: 0.45 * scale };
  });
  const dust = new Float32Array(160 * 3);
  for (let i = 0; i < 160; i++) dust.set([minX + Math.random() * (maxX - minX), 0.1 + Math.random() * 1.8, minZ + Math.random() * (maxZ - minZ)], i * 3);
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const motes = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: speck(), color: '#f0dcb0', size: 0.06, transparent: true, opacity: 0.7, depthWrite: false }));
  motes.frustumCulled = false; scene.add(motes);
  const wing = (x, tilt) => { const m = part(new THREE.BoxGeometry(1.1, 0.06, 0.4), '#241a14', x, 0, 0); m.rotation.z = tilt; return m; };
  const birdGeo = bakeParts([wing(-0.5, -0.25), wing(0.5, 0.25), part(new THREE.BoxGeometry(0.22, 0.18, 0.7), '#241a14')]);
  const birdMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const birds = [0, 1, 2].map(i => { const mesh = new THREE.Mesh(birdGeo, birdMat); scene.add(mesh); return { mesh, angle: i * 2.1, radius: 16 + i * 6, height: 24 + i * 3 }; });

  const horses = (map.ambient?.idleHorses ?? []).map(([x, z, coat, facing]) => {
    const h = makeHorse(coat); h.position.set(x, 0, z); h.rotation.y = facing; scene.add(h); return h;
  });
  let time = 0, hour = null;
  return {
    update(dt, eye) {
      time += dt;
      for (const h of horses) {
        animateHorse(h, { graze: true }, dt, time);
        if (eye) setHorseDetail(h, h.position.distanceTo(eye) > 22);        // as for the ridden ones
      }
      skyMesh.material.uniforms.time.value = time;
      for (const w of weeds) {
        w.x += w.speed * dt; if (w.x > w.x1) w.x = w.x0;
        w.mesh.position.set(w.x, w.radius + Math.abs(Math.sin(time * 2.4 + w.z)) * 0.35, w.z + Math.sin(time * 0.5 + w.x * 0.1) * 0.8);
        w.mesh.rotation.z = -w.x / w.radius; w.mesh.rotation.x = time * 0.4;
      }
      for (let i = 0; i < 160; i++) { dust[i * 3] += dt * (0.8 + (i % 5) * 0.2); if (dust[i * 3] > maxX) dust[i * 3] = minX; }
      dustGeo.attributes.position.needsUpdate = true;
      for (const b of birds) {
        b.angle += dt * 0.22;
        b.mesh.position.set(Math.cos(b.angle) * b.radius, b.height, Math.sin(b.angle) * b.radius);
        b.mesh.rotation.set(0, -b.angle, -0.25);
      }
    },
    setTimeOfDay(name) {
      if (name === hour || !HOURS[name]) return;
      hour = name; const h = HOURS[name];
      paintSky(skyMesh, h.top, h.mid, h.low, [h.from[0], Math.max(18, h.from[1]), h.from[2]], h.disc); skyMesh.material.uniforms.cloudLight.value = h.clouds ?? 1;
      stage.background = new THREE.Color(h.low); stage.fog.color.set(h.low); [stage.fog.near, stage.fog.far] = h.fog ?? [90, 320];
      hemisphere.color.set(h.sky); hemisphere.groundColor.set(h.ground); hemisphere.intensity = h.fill;
      sunLight.color.set(h.sun); sunLight.intensity = h.power; sunLight.position.set(...h.from);
      horizon?.material.color.set(h.tint);
      sunDisc.material.color.set(h.disc); sunDisc.position.set(h.from[0], Math.max(18, h.from[1]), h.from[2]).setLength(270); sunDisc.lookAt(0, 0, 0);   // same distance as before, so it keeps its size
    },
    get hour() { return hour; },
    horses,
  };
}
