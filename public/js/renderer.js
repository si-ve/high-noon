import * as THREE from 'three';

const TEAM_LOOK = {
  outlaws: { body: '#8b1e1e', hat: '#1c1c1c', accent: '#d94a3a' },
  lawmen: { body: '#34506e', hat: '#c9a66b', accent: '#e6c200' },
};
const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));

function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#d6b377'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) { const v = 160 + Math.random() * 60; g.fillStyle = `rgba(${v},${v - 40},${v - 90},0.25)`; g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 3, 2 + Math.random() * 3); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 30); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makePlayerModel(team) {
  const look = TEAM_LOOK[team] ?? TEAM_LOOK.outlaws, g = new THREE.Group();
  const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
  add(box(0.42, 0.78, 0.26, '#3a2f28'), 0, 0.39, 0);                 // legs
  add(box(0.58, 0.7, 0.32, look.body), 0, 1.12, 0);                  // torso
  add(box(0.3, 0.3, 0.3, '#e0b48a'), 0, 1.62, 0);                    // head
  add(box(0.64, 0.04, 0.64, look.hat), 0, 1.76, 0);                  // hat brim
  add(box(0.34, 0.2, 0.34, look.hat), 0, 1.87, 0);                   // hat crown
  add(box(0.32, 0.08, 0.04, look.accent), 0, 1.5, -0.16);            // bandana / scarf
  if (team === 'lawmen') add(box(0.12, 0.12, 0.03, look.accent), 0.14, 1.26, -0.17);   // star
  const gun = add(box(0.07, 0.1, 0.5, '#2b2b2b'), 0.34, 1.15, -0.28); gun.name = 'gun';
  return g;
}

function makeViewModels() {
  const root = new THREE.Group(), models = {};
  const mk = (id, parts) => { const g = new THREE.Group(); for (const [w, h, d, c, x, y, z] of parts) { const m = box(w, h, d, c); m.position.set(x, y, z); g.add(m); } g.visible = false; root.add(g); models[id] = g; };
  mk('revolver', [[0.07, 0.12, 0.42, '#3b3b3b', 0, 0, 0], [0.08, 0.16, 0.12, '#6b4423', 0, -0.12, 0.15]]);
  mk('rifle', [[0.07, 0.1, 0.9, '#2b2b2b', 0, 0, -0.1], [0.09, 0.14, 0.35, '#7a4a25', 0, -0.03, 0.4]]);
  mk('shotgun', [[0.1, 0.07, 0.85, '#222', 0, 0.02, -0.1], [0.1, 0.08, 0.3, '#7a4a25', 0, -0.04, 0.4]]);
  mk('knife', [[0.03, 0.05, 0.4, '#cfd3d6', 0, 0, -0.1], [0.05, 0.07, 0.18, '#4a3320', 0, 0, 0.18]]);
  mk('dynamite', [[0.08, 0.08, 0.3, '#b3262a', 0, 0, 0], [0.01, 0.01, 0.12, '#222', 0, 0.06, -0.2]]);
  root.position.set(0.3, -0.27, -0.75); root.scale.setScalar(0.8);
  return { root, models };
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8b27a');
  scene.fog = new THREE.Fog('#e8b27a', 60, 140);
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 220);
  camera.rotation.order = 'YXZ'; scene.add(camera);

  scene.add(new THREE.HemisphereLight('#ffe6c0', '#9a7a55', 1.2));
  const sun = new THREE.DirectionalLight('#fff1d6', 1.0); sun.position.set(40, 80, 25); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), new THREE.MeshLambertMaterial({ map: groundTexture() }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  const vm = makeViewModels(); camera.add(vm.root);
  const flash = new THREE.PointLight('#ffb040', 0, 6); flash.position.set(0.3, -0.1, -1); camera.add(flash);
  let flashUntil = 0, recoil = 0, viewId = null, clock = 0;

  const matCache = new Map(), mapGroup = new THREE.Group(); scene.add(mapGroup);
  const players = new Map(), dynamites = new Map(), effects = [];

  function buildMap(map) {
    mapGroup.clear();
    for (const b of map.boxes) {
      const size = b.max.map((v, i) => v - b.min[i]);
      if (!matCache.has(b.color)) matCache.set(b.color, new THREE.MeshLambertMaterial({ color: b.color }));
      const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), matCache.get(b.color));
      m.position.set(b.min[0] + size[0] / 2, b.min[1] + size[1] / 2, b.min[2] + size[2] / 2);
      mapGroup.add(m);
    }
  }
  function syncPlayers(list, localId, watchedId = null) {
    const seen = new Set();
    for (const [id, p] of list) {
      if (id === localId) continue;
      seen.add(id);
      let m = players.get(id);
      if (!m || m.userData.team !== p.team) { if (m) scene.remove(m); m = makePlayerModel(p.team); m.userData.team = p.team; scene.add(m); players.set(id, m); }
      m.visible = p.alive && id !== watchedId;   // never draw the player whose eyes we are looking through
      m.position.set(p.x, p.y, p.z); m.rotation.y = p.yaw;
    }
    for (const [id, m] of players) if (!seen.has(id)) { scene.remove(m); players.delete(id); }
  }
  function syncDynamites(list) {
    const seen = new Set();
    for (const d of list) {
      seen.add(d.id); let m = dynamites.get(d.id);
      if (!m) { m = box(0.1, 0.1, 0.3, '#b3262a'); scene.add(m); dynamites.set(d.id, m); }
      m.position.set(d.x, d.y + 0.05, d.z);
    }
    for (const [id, m] of dynamites) if (!seen.has(id)) { scene.remove(m); dynamites.delete(id); }
  }
  function setCamera(x, y, z, yaw, pitch) { camera.position.set(x, y, z); camera.rotation.set(pitch, yaw, 0); }
  function setViewModel(id) {
    if (id === viewId) return; viewId = id;
    for (const [k, g] of Object.entries(vm.models)) g.visible = k === id;
  }
  function addEffect(obj, life, update) { scene.add(obj); effects.push({ obj, until: clock + life, start: clock, life, update }); }
  function tracer(from, to) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b);
    if (len < 0.01) return;
    const m = box(0.02, 0.02, len, '#ffe9a8'); m.material = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.9 });
    m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); addEffect(m, 0.1);
  }
  function muzzleFlash() { flash.intensity = 6; flashUntil = clock + 0.06; recoil = 1; effects.push({ obj: null, until: clock + 0.06, start: clock, life: 0.06 }); }
  function explosion(pos) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff8a1c', transparent: true, opacity: 0.85 }));
    m.position.set(...pos);
    addEffect(m, 0.6, (o, f) => { o.scale.setScalar(0.5 + f * 5.5); o.material.opacity = 0.85 * (1 - f); });
  }
  function render(dt) {
    clock += dt;
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i], f = Math.min(1, (clock - e.start) / e.life);
      if (clock >= e.until) { if (e.obj) { scene.remove(e.obj); e.obj.geometry?.dispose(); e.obj.material?.dispose(); } effects.splice(i, 1); continue; }
      e.update?.(e.obj, f);
    }
    if (clock > flashUntil) flash.intensity = 0;
    recoil = Math.max(0, recoil - dt * 8);
    vm.root.position.set(0.3, -0.27 + recoil * 0.02, -0.75 + recoil * 0.12);
    vm.root.rotation.x = recoil * 0.12;
    renderer.render(scene, camera);
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  resize();
  const stats = () => ({ remotePlayers: [...players.values()].filter(m => m.visible).length, effects: effects.length });
  return { buildMap, syncPlayers, syncDynamites, setCamera, setViewModel, tracer, muzzleFlash, explosion, render, resize, stats };
}
