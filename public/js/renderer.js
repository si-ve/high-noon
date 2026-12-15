import * as THREE from 'three';
import { buildDecor } from './decor.js';
import { bakeParts, bakeStatic, lampsOf, lightWalls, part, shadeBases } from './merge.js';
import { art } from './art.js';
import { surfaceOf } from './surfaces.js';
import { droppedGun, freeCowboy, makeCowboy, makeHat, prepareCowboys, setHeld, TEAM_LOOK, walk } from './cowboy.js';
import { buildGround } from './ground.js';
import { createAmbience } from './ambience.js';
import { buildMineDecor } from './decor-mine.js';
import { buildCreekDecor } from './decor-creek.js';
import { createDecals } from './decals.js';
import { makeViewModels } from './viewmodel.js';
import { createViewLayer } from './viewlayer.js';
import { CIGARETTE_TIP, HORSE_COATS, animateHorse, makeHorse, setHorseDetail } from './horse.js';
import { HORSE_SEAT, LASSO_TIME } from '../../shared/constants.js';
import { createBillboards, puff } from './billboards.js';
import { createHazardView } from './hazardview.js';
import { rayWorld } from '../../shared/raycast.js';
import { buildGatling, buildLamp, buildTrain } from './frontier.js';

const MAX_EFFECTS = 180;
const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
// Sprites share one geometry inside three.js and player models share theirs per team: neither may be disposed with one object.
const dispose = obj => obj.traverse(o => { o.skeleton?.dispose(); if (o.userData.shared) return; if (!o.isSprite) o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1), LOOP = new THREE.TorusGeometry(0.45, 0.025, 6, 16);
// Looks that never change from one effect to the next are shared, not made (and thrown away) for every shot.
const TRACER_LOOK = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.9 }), SPLINTER_LOOK = new THREE.MeshBasicMaterial({ color: '#c9a06a' });
const DEBRIS_COUNT = 70, DEBRIS_COLORS = ['#2a1a0e', '#7a4a25', '#7a4a25'].map(c => new THREE.Color(c));

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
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
function groundMesh() {
  const geo = new THREE.PlaneGeometry(700, 700, 70, 70), colors = [];
  let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < geo.attributes.position.count; i++) { const v = 0.86 + rnd() * 0.2; colors.push(v * 1.02, v, v * 0.96); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: groundTexture(), vertexColors: true }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = 1; return m;      // drawn after the field that covers it
}
// Pale planks with seams, multiplied onto the walls' own colours. 256 px are 2 m.
function grainTexture() {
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
function rockTexture() {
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
const flashTexture = () => canvasTexture(64, 64, g => {
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(0.35, 'rgba(255,190,60,0.95)'); r.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = r; g.beginPath();
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = i % 2 ? 13 : 31; g.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d); }
  g.fill();
});
function nameTag(name, color) {
  const map = canvasTexture(256, 64, g => {
    g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = '#000'; g.strokeText(name, 128, 32); g.fillStyle = color; g.fillText(name, 128, 32);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, toneMapped: false })); s.scale.set(1.7, 0.425, 1); s.position.y = 2.3; return s;
}

// Words over a teammate's head, and the marker for a spot somebody pointed at (both seen through walls).
function bubble(text, color, wide = 1) {            // wide: a longer line needs a longer bubble
  const w = 384 * wide, map = canvasTexture(w, 80, g => {
    g.fillStyle = 'rgba(245,230,196,0.95)'; g.strokeStyle = '#3a2212'; g.lineWidth = 5; g.beginPath(); g.roundRect(4, 4, w - 8, 72, 22); g.fill(); g.stroke();
    g.font = 'bold 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, w / 2, 42, w - 30);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false })); s.scale.set(1.5 * wide, 0.32, 1); s.position.y = 2.7; return s;
}
const markTexture = () => canvasTexture(64, 64, g => {
  g.fillStyle = '#ffe36b'; g.strokeStyle = '#3a1a00'; g.lineWidth = 5; g.beginPath();
  g.moveTo(32, 62); g.lineTo(12, 26); g.arc(32, 24, 20, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#3a1a00'; g.beginPath(); g.arc(32, 24, 7, 0, Math.PI * 2); g.fill();
});

function bundle() {
  const g = new THREE.Group();
  for (const [x, y] of [[-0.09, 0.07], [0.09, 0.07], [0, 0.2]]) { const s = box(0.15, 0.15, 0.5, '#c0262a'); s.position.set(x, y, 0); g.add(s); }
  const band = box(0.38, 0.3, 0.08, '#2a1a0e'); band.position.set(0, 0.13, 0); g.add(band);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe36b' })); spark.position.set(0, 0.4, 0); g.add(spark);
  g.userData.spark = spark;
  g.rotation.y = 0.75;            // show the sticks side-on from the street and from both spawns
  return g;
}

const modelMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
// A powder keg, whole and blown apart. Same footprint as its collision box.
function kegGeometry(blown) {
  const tube = (top, bottom, h, color, y) => part(new THREE.CylinderGeometry(top, bottom, h, 12), color, 0, y, 0);
  if (blown) return bakeParts([tube(0.5, 0.46, 0.22, '#241610', 0.11), ...[0, 1, 2, 3, 4].map(i => { const m = part(new THREE.BoxGeometry(0.12, 0.7, 0.05), '#35231a', Math.cos(i * 1.3) * 0.4, 0.45, Math.sin(i * 1.3) * 0.4); m.rotation.set(Math.sin(i) * 0.3, i, Math.cos(i * 2) * 0.3); return m; })]);
  return bakeParts([tube(0.46, 0.46, 0.9, '#8a5a2e', 0.45), tube(0.52, 0.52, 0.42, '#a82a1a', 0.45), tube(0.49, 0.49, 0.07, '#2a2a2a', 0.1), tube(0.49, 0.49, 0.07, '#2a2a2a', 0.8), tube(0.05, 0.05, 0.16, '#111111', 0.98)]);
}
// Over the head of whoever lit the third match: an eye that walls do not hide.
const eyeTexture = () => canvasTexture(64, 64, g => {
  g.fillStyle = '#ff3b2f'; g.strokeStyle = '#2a0a00'; g.lineWidth = 5; g.beginPath();
  g.moveTo(4, 32); g.quadraticCurveTo(32, 2, 60, 32); g.quadraticCurveTo(32, 62, 4, 32); g.fill(); g.stroke();
  g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(32, 32, 9, 0, Math.PI * 2); g.fill();
});
const starTexture = () => canvasTexture(64, 64, g => {
  g.fillStyle = '#ffd21f'; g.strokeStyle = '#3a1a00'; g.lineWidth = 4; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, d = i % 2 ? 13 : 29; g.lineTo(32 + Math.cos(a) * d, 34 + Math.sin(a) * d); }
  g.closePath(); g.fill(); g.stroke();
});

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.info.autoReset = false;                      // the world and the hands are counted together
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8b27a');
  scene.fog = new THREE.Fog('#e8b27a', 90, 320);
  let baseFov = 75, calm = false;                    // from the settings: the field of view, and no shake or sway
  const camera = new THREE.PerspectiveCamera(baseFov, 1, 0.05, 700);
  camera.rotation.order = 'YXZ'; scene.add(camera);

  const hemisphere = new THREE.HemisphereLight('#d4e0ff', '#b8926a', 1.75); scene.add(hemisphere);
  const sun = new THREE.DirectionalLight('#ffe2b4', 1.9); sun.position.set(62, 54, 22); scene.add(sun);
  const fill = new THREE.DirectionalLight('#c4d0ff', 0.6); fill.position.set(-50, 30, -40); scene.add(fill);
  // Only the town casts shadows and it never moves, so the shadow map is painted once and again only when something
  // about it changes. People and other moving things get a soft spot under their feet instead: one draw call for all.
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
  const repaintShadows = () => { renderer.shadowMap.needsUpdate = true; };
  const spots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.3, depthWrite: false }), 32);
  spots.count = 0; spots.frustumCulled = false; scene.add(spots);
  const spot = new THREE.Matrix4(); let solid = [];
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 260 });
  scene.add(groundMesh());
  // Smoke and dust are soft billboards, the lantern glows too: one draw call each for all of them.
  const smokeCloud = createBillboards(MAX_EFFECTS), glowCloud = createBillboards(96, { additive: true }), glows = [];
  scene.add(smokeCloud.mesh, glowCloud.mesh);
  const GLOW = { morning: 0.3, noon: 0.22, sunset: 0.6, dusk: 0.9 };
  const grain = grainTexture(), rock = rockTexture(), textured = [];       // [material, its texture]
  let fancy = true, world = null, mapId = null, hour = null;                // world: everything that belongs to the current map

  const flashMap = flashTexture(), starMap = starTexture(), kegWhole = kegGeometry(false), kegBlown = kegGeometry(true), kegs = [];
  let sway = 0;
  prepareCowboys();
  const view = createViewLayer(makeViewModels(TEAM_LOOK.outlaws.body), flashMap);
  const light = new THREE.PointLight('#ffb040', 0, 9); scene.add(light);   // the only point light: muzzle flash or big explosion
  let booming = false, flashUntil = 0, clock = 0, zoom = null, shakeAmount = 0;

  const matCache = new Map();
  const flashLook = new THREE.SpriteMaterial({ map: flashMap, blending: THREE.AdditiveBlending, transparent: true });
  const debrisLook = new THREE.MeshLambertMaterial({ color: '#ffffff' });          // tinted per piece
  const players = new Map(), drops = new Map(), effects = [], hazards = createHazardView(scene);
  const bomb = bundle(); bomb.visible = false; scene.add(bomb);
  const decals = createDecals(scene), corpses = [], headshots = new Set();
  let ambience = null;
  const markMap = markTexture(), marks = new Map(), bubbles = new Map();        // one of each per player
  const eyeMap = eyeTexture(), reveals = new Map();
  const removeMark = id => { const m = marks.get(id); if (m) { scene.remove(m.sprite); m.sprite.material.dispose(); marks.delete(id); } };
  const removeBubble = id => { const b = bubbles.get(id); if (b) { b.sprite.removeFromParent(); dispose(b.sprite); bubbles.delete(id); } };
  function ping(id, pos) {
    removeMark(id);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: markMap, depthTest: false, sizeAttenuation: false, toneMapped: false }));
    sprite.scale.set(0.05, 0.05, 1); sprite.center.set(0.5, 0); sprite.position.set(...pos); sprite.renderOrder = 10;
    scene.add(sprite); marks.set(id, { sprite, until: clock + 5 });
  }
  function say(id, text) {
    removeBubble(id);
    const model = players.get(id); if (!model) return;
    const sprite = bubble(text, '#3a2212'); sprite.renderOrder = 11; model.add(sprite); bubbles.set(id, { sprite, until: clock + 2.5 });
  }

  // ---- cigarette combos ----
  const removeReveal = id => { const r = reveals.get(id); if (r) { r.sprite.removeFromParent(); r.sprite.material.dispose(); reveals.delete(id); } };
  function reveal(id, seconds) {
    removeReveal(id);
    const model = players.get(id); if (!model) return;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeMap, depthTest: false, sizeAttenuation: false, toneMapped: false }));
    sprite.scale.set(0.06, 0.06, 1); sprite.position.y = 1.3; sprite.renderOrder = 12; sprite.userData.shared = true;
    model.add(sprite); reveals.set(id, { sprite, until: clock + seconds });
  }
  // Unlike say(): walls hide this one, or a cough would show the enemy where you are.
  function cough(id, text) {
    const model = players.get(id); if (!model) return;
    removeBubble(id);
    const sprite = bubble(text, '#3a2212'); sprite.material.depthTest = true; model.add(sprite); bubbles.set(id, { sprite, until: clock + 2 });
  }
  // Burning breath: tongues of fire three metres ahead of the mouth.
  function flame(id, own) {
    const model = players.get(id); if (!own && !model) return;
    camera.updateMatrixWorld();
    const mouth = own ? new THREE.Vector3(0.1, -0.18, -0.6).applyMatrix4(camera.matrixWorld) : model.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    const ahead = own ? new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion) : new THREE.Vector3(-Math.sin(model.rotation.y), 0, -Math.cos(model.rotation.y));
    const from = [mouth.x, mouth.y, mouth.z], size = own ? 0.5 : 1;
    for (let i = 0; i < 16; i++) {
      const reach = 1 + Math.random() * 2, stray = [Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5];
      const to = [ahead.x * reach + stray[0], ahead.y * reach + stray[1] * 0.6, ahead.z * reach + stray[2]];
      const lick = sphere(from, i % 3 ? '#ff7a1a' : '#ffd23a', 0.9);
      lick.scale.setScalar(0.05 * size);
      addEffect(lick, 0.35 + Math.random() * 0.3, (o, f) => { o.position.set(from[0] + to[0] * f, from[1] + to[1] * f, from[2] + to[2] * f); o.scale.setScalar((0.05 + f * 0.32) * size); o.material.opacity = 0.9 * (1 - f); });
    }
  }
  // Sparks spitting out of the top of a keg.
  function hiss(pos, seconds) {
    const top = [pos[0], pos[1] + 1.1, pos[2]], spark = sphere(top, '#ffd23a', 0.95);
    spark.scale.setScalar(0.12);
    addEffect(spark, seconds, o => { o.scale.setScalar(0.08 + Math.random() * 0.16); o.position.set(top[0] + (Math.random() - 0.5) * 0.15, top[1] + Math.random() * 0.15, top[2] + (Math.random() - 0.5) * 0.15); o.material.opacity = 0.6 + Math.random() * 0.4; });
  }

  // Cigarette smoke: a few seconds of small grey puffs from the smoker's mouth (your own drift up in front of you).
  const smokers = new Map();
  function smoke(id, own) { if (own || players.has(id)) smokers.set(id, { own, until: clock + 4, next: clock }); }
  function puffSmokers() {
    for (const [id, s] of smokers) {
      const model = players.get(id);
      if (clock >= s.until || (!s.own && !model?.visible)) { smokers.delete(id); continue; }
      if (clock < s.next) continue;
      s.next = clock + 0.22; camera.updateMatrixWorld();
      const at = s.own ? new THREE.Vector3(0.12, -0.2, -0.7).applyMatrix4(camera.matrixWorld) : model.position.clone().add(new THREE.Vector3(0, 1.62, 0));
      const from = [at.x, at.y, at.z], drift = (Math.random() - 0.5) * 0.3, puff = sphere(from, '#e2ddd2', 0.5);
      const size = s.own ? 0.35 : 1;      // your own puffs are right in front of your eyes
      puff.scale.setScalar(0.05 * size);
      addEffect(puff, 1.6, (o, f) => { o.position.set(from[0] + drift * f, from[1] + f * 0.7, from[2] + drift * f); o.scale.setScalar((0.05 + f * 0.2) * size); o.material.opacity = 0.6 * (1 - f); });
    }
  }

  // The train (null between its visits) and the Gatling guns, which follow their gunner's aim.
  let rails = null, trainModel = null, trainState = null, puffAt = 0, guns = [], lamps = [];
  const firedAt = new Map();
  function buildFrontier(map) {
    for (const old of [trainModel, ...guns, ...lamps]) if (old) { scene.remove(old); dispose(old); }
    lamps = (map.signals ?? []).map(at => { const l = buildLamp(); l.position.set(at.x, at.y + 1.2, at.z); scene.add(l); return l; });
    rails = map.train ?? null; trainModel = rails ? buildTrain(rails) : null; trainState = null;
    if (trainModel) { trainModel.visible = false; trainModel.position.z = rails.z; scene.add(trainModel); }
    guns = (map.gatlings ?? []).map(at => {
      const g = buildGatling(); g.userData.at = at; scene.add(g); aimGun(g, Math.PI, 0); return g;        // at rest it looks down on the street
    });
  }
  function aimGun(g, yaw, pitch) {
    const { at, tilt } = g.userData;
    g.position.set(at.x - Math.sin(yaw) * 1.05, at.y + 0.95, at.z - Math.cos(yaw) * 1.05); g.rotation.y = yaw; tilt.rotation.x = pitch;
  }
  // The signal lamps: red from shortly before a pass until the train is gone, green otherwise, dark when the map has no timetable.
  function setSignal(signal) {
    const color = signal?.lamp === 'red' ? '#ff3b2f' : signal ? '#46e06a' : '#555555';
    for (const l of lamps) l.userData.lens.material.color.set(color);
  }
  function setTrain(train) {
    trainState = train && { ...train };
    if (!trainModel) return;
    trainModel.visible = !!train;
    if (train) { trainModel.position.x = train.x; trainModel.rotation.y = train.dir > 0 ? 0 : Math.PI; }
  }
  // list: the guns of the snapshot; aimOf(id): where that player looks.
  // Horses from the snapshot. A ridden one goes where its rider is (poseOf), and turns after them rather than with every flick of the mouse.
  const horses = [];
  function setHorses(list, poseOf, dt) {
    const n = list?.length ?? 0;
    while (horses.length > n) { const h = horses.pop(); scene.remove(h); dispose(h); }
    while (horses.length < n) { const h = makeHorse(HORSE_COATS[horses.length % HORSE_COATS.length]); h.userData.fresh = true; scene.add(h); horses.push(h); }
    horses.forEach((h, i) => {
      const s = list[i], rider = s.by === null ? null : poseOf(s.by), at = rider ?? s, d = h.userData, was = h.position.clone();
      let turn = Math.atan2(Math.sin(at.yaw - h.rotation.y), Math.cos(at.yaw - h.rotation.y));
      if (d.fresh || !rider) { h.rotation.y = s.yaw; turn = 0; } else h.rotation.y += turn * Math.min(1, dt * 7);
      h.position.set(at.x, at.y, at.z);
      const moved = d.fresh || dt <= 0 || was.distanceTo(h.position) > 3 ? null : h.position.clone().sub(was).divideScalar(dt);   // a respawn is no gallop
      d.fresh = false;
      const climb = moved?.y ?? 0, airborne = !!rider && (rider.onGround === undefined ? Math.abs(climb) > 0.6 : !rider.onGround);
      const speed = moved ? Math.hypot(moved.x, moved.z) : 0;
      animateHorse(h, { speed, climb, airborne, duck: rider?.duck ?? 0 }, dt, clock);
      setHorseDetail(h, h.position.distanceTo(camera.position) > 22);
      const dust = n => { for (let k = 0; k < n; k++) {                    // kicked up by the hooves
        const from = [at.x + (Math.random() - 0.5) * 0.7, at.y + 0.12, at.z + (Math.random() - 0.5) * 0.7], puff = sphere(from, '#cfa976', 0.45), rise = 0.3 + Math.random() * 0.4;
        puff.scale.setScalar(0.12);
        addEffect(puff, 0.9, (o, f) => { o.position.y = from[1] + f * rise; o.scale.setScalar(0.12 + f * 0.5); o.material.opacity = 0.45 * (1 - f); });
      } };
      if (rider && d.wasAir && !airborne) dust(6);
      else if (rider && !airborne && speed > 5 && clock >= (d.nextDust ?? 0)) { d.nextDust = clock + 0.13; dust(1); }
      d.wasAir = airborne;
      const lit = clock < (d.smokeUntil ?? 0); d.cigarette.visible = lit;
      if (lit && clock >= d.nextPuff) {                    // the cigarette in its mouth smokes by itself
        d.nextPuff = clock + 0.28; h.updateMatrixWorld(true);
        const at = d.rig.localToWorld(new THREE.Vector3(...CIGARETTE_TIP)), from = [at.x, at.y, at.z], drift = (Math.random() - 0.5) * 0.3, puff = sphere(from, '#e2ddd2', 0.5);
        puff.scale.setScalar(0.04);
        addEffect(puff, 1.8, (o, f) => { o.position.set(from[0] + drift * f, from[1] + f * 0.8, from[2] + drift * f); o.scale.setScalar(0.04 + f * 0.22); o.material.opacity = 0.6 * (1 - f); });
      }
    });
  }
  const noteReload = id => { const m = players.get(id); if (m) m.userData.reloadAt = clock; };
  function horseSmoke(i, text) {
    const h = horses[i]; if (!h) return;
    h.userData.smokeUntil = clock + 8; h.userData.nextPuff = clock + 0.4;
    removeBubble(`horse${i}`);
    const sprite = bubble(text, '#3a2212', 2); sprite.renderOrder = 11; sprite.position.y += 0.1; h.add(sprite); bubbles.set(`horse${i}`, { sprite, until: clock + 3.5 });
  }
  function setGatlings(list, aimOf) {
    guns.forEach((g, i) => {
      const by = list?.[i]?.by ?? null, aim = by === null ? null : aimOf(by);
      aimGun(g, aim ? aim.yaw : Math.PI, aim ? aim.pitch : 0); g.userData.by = by;
    });
  }
  const gatlingShot = id => firedAt.set(id, clock);
  function moveFrontier(dt) {
    for (const g of guns) if (clock - (firedAt.get(g.userData.by) ?? -1) < 0.2) g.userData.barrels.rotation.z += dt * 24;
    if (!trainState || !trainModel) return;
    trainModel.position.x += trainState.dir * trainState.speed * dt;             // glide between snapshots
    if (clock < puffAt) return;
    puffAt = clock + 0.12;
    const from = [trainModel.position.x + trainState.dir * 6.4, 3.3, rails.z], smoke = sphere(from, '#d9d2c4', 0.7);
    smoke.scale.setScalar(0.3);
    addEffect(smoke, 2.2, (o, f) => { o.position.y = from[1] + f * 3; o.scale.setScalar(0.3 + f * 1.1); o.material.opacity = 0.6 * (1 - f); });
  }

  // May be called again when the host picks another map: everything of the old one goes first.
  function buildMap(map) {
    clearRound();
    if (world) { scene.remove(world); dispose(world); }
    world = new THREE.Group(); scene.add(world); mapId = map.id;
    kegs.length = 0; textured.length = 0; glows.length = 0; ambience = null; solid = map.boxes.filter(b => b.kind !== 'keg'); repaintShadows();
    buildFrontier(map);
    world.add(buildGround(map)); world.getObjectByName('sand-detail').visible = fancy;     // the grain layer is for the pretty settings
    const groups = new Map(), outline = [];                                    // one baked mesh per surface: [group, its texture]
    const groupOf = b => {
      const surface = surfaceOf(b), key = surface ? `${surface.tile}:${surface.metres}` : b.kind === 'rock' || (b.kind === 'wall' && map.id === 'mine') ? 'rock' : 'grain';
      if (!groups.has(key)) { const g = new THREE.Group(); world.add(g); groups.set(key, [g, surface ? art.detail(surface.tile, surface.metres, { strength: surface.strength }) : key === 'rock' ? rock : grain]); }
      return groups.get(key)[0];
    };
    for (const b of map.boxes) {
      if (b.kind === 'keg') {
        const keg = new THREE.Mesh(kegWhole, modelMaterial); keg.castShadow = true; keg.position.set((b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2); keg.userData.shared = true; world.add(keg); kegs.push(keg); continue;
      }
      const size = b.max.map((v, i) => v - b.min[i]);
      if (!matCache.has(b.color)) matCache.set(b.color, new THREE.MeshLambertMaterial({ color: b.color }));
      const m = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), matCache.get(b.color));
      m.position.set(b.min[0] + size[0] / 2, b.min[1] + size[1] / 2, b.min[2] + size[2] / 2);
      groupOf(b).add(m);
      const edges = new THREE.EdgesGeometry(m.geometry).translate(m.position.x, m.position.y, m.position.z);
      for (const v of edges.attributes.position.array) outline.push(v);
      edges.dispose();
    }
    for (const [group, texture] of groups.values()) {
      bakeStatic(group);
      for (const m of group.children) {
        lightWalls(m.geometry, map.interiors);
        m.castShadow = m.receiveShadow = true;
        if (m.material.vertexColors) { m.material.map = fancy ? texture : null; textured.push([m.material, texture]); }
      }
    }
    const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3));
    world.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: '#2a170b', transparent: true, opacity: 0.22 })));
    const decor = bakeStatic((map.id === 'mine' ? buildMineDecor : map.id === 'creek' ? buildCreekDecor : buildDecor)(map)); world.add(decor);
    const reach = Math.max(48, (map.size.maxX - map.size.minX) / 2 + 8);              // the sun's shadows cover the whole map
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach }); sun.shadow.camera.updateProjectionMatrix();
    decor.traverse(o => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = o.receiveShadow = true; });
    decor.traverse(o => {
      if (!o.isMesh) return;
      if (o.material.vertexColors && o.geometry.attributes.color) shadeBases(o.geometry, 0.78);
    });
    glows.push(...lampsOf(decor));
    ambience = createAmbience(world, { stage: scene, hemisphere, sunLight: sun, skyMesh: decor.getObjectByName('sky'), horizon: decor.getObjectByName('horizon'), sunDisc: decor.getObjectByName('sun'), map });
    if (hour) ambience.setTimeOfDay(hour);
  }
  const setKegs = blown => kegs.forEach((keg, i) => {
    const next = blown.includes(i) ? kegBlown : kegWhole;
    if (keg.geometry !== next) { keg.geometry = next; repaintShadows(); }
  });
  // nameOf(id) is used to label teammates; enemies never get a tag. The big screen labels everyone.
  function syncPlayers(list, localId, watchedId = null, { myTeam = null, allTags = false, nameOf = () => '' } = {}) {
    const seen = new Set();
    for (const [id, p] of list) {
      if (id === localId) continue;
      seen.add(id);
      let m = players.get(id);
      if (!m || m.userData.team !== p.team || m.userData.hat !== p.hat || m.userData.scarf !== p.scarf) {
        if (m) { scene.remove(m); dispose(m); }
        m = makeCowboy(p.team, p.hat, p.scarf, p.weapon); scene.add(m); players.set(id, m);
      }
      setHeld(m, p.weapon);
      if (m.userData.wasAlive && !p.alive) fall(m, id);
      m.userData.wasAlive = p.alive;
      const reload = m.userData.reloadAt === undefined ? 0 : (clock - m.userData.reloadAt) / 1.4;
      walk(m, p.moving, clock, { riding: !!p.riding, reloading: reload < 1 ? Math.max(0.001, reload) : 0 });
      const label = allTags || p.team === myTeam ? nameOf(id) : '';
      if (m.userData.label !== label) {
        if (m.userData.tag) { m.remove(m.userData.tag); dispose(m.userData.tag); m.userData.tag = null; }
        if (label) {
          m.userData.tag = nameTag(label, TEAM_LOOK[p.team].tag); m.add(m.userData.tag);
          if (allTags) { m.userData.tag.material.sizeAttenuation = false; m.userData.tag.material.depthTest = false; m.userData.tag.scale.set(0.15, 0.0375, 1); }   // readable across a room
        }
        m.userData.label = label;
      }
      if (!!p.wanted !== !!m.userData.star) {                      // everyone can see who has a price on their head
        if (p.wanted) { m.userData.star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starMap })); m.userData.star.scale.set(0.45, 0.45, 1); m.userData.star.position.y = 2.75; m.userData.star.userData.shared = true; m.add(m.userData.star); }
        else { m.remove(m.userData.star); m.userData.star.material.dispose(); m.userData.star = null; }
      }
      m.visible = p.alive && id !== watchedId;   // never draw the player whose eyes we are looking through
      m.position.set(p.x, p.y + (p.riding ? HORSE_SEAT : 0), p.z); m.rotation.y = p.yaw;
    }
    for (const [id, m] of players) if (!seen.has(id)) { scene.remove(m); dispose(m); players.delete(id); }
    let n = 0;
    for (const m of players.values()) {
      if (!m.visible || n >= 32) continue;
      const { x, y, z } = m.position, above = y + 0.05, floor = above - rayWorld([x, above, z], [0, -1, 0], solid, above);
      spots.setMatrixAt(n++, spot.makeTranslation(x, floor + 0.03, z));
    }
    spots.count = n; spots.instanceMatrix.needsUpdate = true;
  }
  // A dead cowboy tips over where they stood; the hat goes its own way (farther after a headshot).
  function fall(model, id) {
    const d = model.userData, headshot = headshots.delete(id);
    const body = makeCowboy(d.team, d.hat, d.scarf, d.weapon); body.userData.hatMesh.visible = false;
    body.position.copy(model.position); body.rotation.order = 'YXZ'; body.rotation.y = model.rotation.y; scene.add(body);
    const hat = makeHat(d.team, d.hat);
    hat.geometry.computeBoundingBox();
    const centre = hat.geometry.boundingBox.getCenter(new THREE.Vector3());
    const holder = new THREE.Group().add(hat); hat.position.copy(centre).negate();
    holder.position.copy(model.position).add(centre); scene.add(holder);
    const force = headshot ? 4 : 1.4;
    corpses.push({ body, hat: holder, age: 0, y: model.position.y, v: [Math.sin(model.rotation.y) * force, headshot ? 6 : 2.5, Math.cos(model.rotation.y) * force] });
    while (corpses.length > 16) removeCorpse(corpses.shift());
  }
  const removeCorpse = c => { freeCowboy(c.body); scene.remove(c.body, c.hat); };
  const clearRound = () => { hazards.clear(); corpses.splice(0).forEach(removeCorpse); decals.clear(); headshots.clear(); [...marks.keys()].forEach(removeMark); };
  function animateCorpses(dt) {
    for (const c of corpses) {
      c.age += dt;
      const f = Math.min(1, c.age / 0.45), floor = c.y + 0.13;
      c.body.rotation.x = Math.PI / 2 * f * f; c.body.position.y = c.y + 0.18 * f;
      if (c.hat.position.y <= floor && c.v[1] <= 0) continue;
      c.v[1] -= 12 * dt;
      c.hat.position.x += c.v[0] * dt; c.hat.position.y = Math.max(floor, c.hat.position.y + c.v[1] * dt); c.hat.position.z += c.v[2] * dt;
      c.hat.rotation.x += 7 * dt; c.hat.rotation.z += 4 * dt;
      if (c.hat.position.y <= floor) c.hat.rotation.set(0, c.hat.rotation.y, 0);
    }
  }
  const noteHeadshot = id => headshots.add(id);
  function bulletHole(point, normal) {
    if (document.hidden) return;
    decals.add(point, normal);
    for (let i = 0; i < 3; i++) {                                 // splinters
      const m = new THREE.Mesh(UNIT_BOX, SPLINTER_LOOK); m.scale.set(0.02, 0.02, 0.07); m.position.set(...point);
      const v = [0, 1, 2].map(k => normal[k] * 1.6 + (Math.random() - 0.5) * 1.8);
      addEffect(m, 0.35, (o, f) => { const t = f * 0.35; o.position.set(point[0] + v[0] * t, point[1] + v[1] * t - 4 * t * t, point[2] + v[2] * t); o.rotation.set(t * 20, t * 14, 0); }, true);
    }
  }
  const setTimeOfDay = name => { hour = name; ambience?.setTimeOfDay(name); repaintShadows(); };
  function syncDrops(list = []) {
    const seen = new Set();
    for (const d of list) {
      seen.add(d.id);
      if (drops.has(d.id)) continue;
      const gun = droppedGun(d.weapon), holder = new THREE.Group().add(gun);
      holder.position.set(d.x, d.y + 0.07, d.z); holder.rotation.y = d.id * 2.4; scene.add(holder); drops.set(d.id, holder);
    }
    for (const [id, m] of drops) if (!seen.has(id)) { scene.remove(m); drops.delete(id); }          // shapes are shared with the cowboys
  }
  function setBomb(view) {
    const show = !!view && (view.state === 'dropped' || view.state === 'planted') && view.x !== undefined;
    bomb.visible = show;
    if (!show) return;
    bomb.position.set(view.x, view.y, view.z);
    const rate = view.state === 'planted' ? (view.timeLeft < 10 ? 8 : 2) : 1;
    bomb.userData.spark.visible = Math.floor(clock * rate * 2) % 2 === 0;
    bomb.userData.spark.scale.setScalar(view.state === 'planted' ? 1.3 : 1);
  }
  function setCamera(x, y, z, yaw, pitch) {
    const s = shakeAmount * 0.12;
    camera.position.set(x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s, z + (Math.random() - 0.5) * s);
    camera.rotation.set(pitch + (Math.random() - 0.5) * shakeAmount * 0.03 + Math.sin(clock * 1.7) * 0.02 * sway, yaw + Math.sin(clock * 1.1) * 0.03 * sway, Math.sin(clock * 2.3) * 0.06 * sway);
  }
  const setViewModel = id => view.setWeapon(id);
  const setViewState = state => view.setState(state);
  const setSleeve = team => view.setSleeve((TEAM_LOOK[team] ?? TEAM_LOOK.outlaws).body);
  const setZoom = fov => { zoom = fov; };      // null: normal view
  const setSway = amount => { sway = calm ? 0 : amount; };     // tipsy from whiskey
  // Shadows and wood grain cost some speed: the settings can switch them off.
  // "Glow and film colours": the picture is drawn into a buffer first, then bright spots bleed a little and the colours
  // get more contrast and warmth. Costs a second full-screen pass, so it is off unless asked for.
  let postOn = false, film = null;
  function filmPass() {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (film && film.target.width === size.x && film.target.height === size.y) return film;
    film?.target.dispose();
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const material = film?.material ?? new THREE.ShaderMaterial({
      uniforms: { map: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D map; varying vec2 vUv;
        vec3 bright(float lod) { return max(textureLod(map, vUv, lod).rgb - 1.0, 0.0); }
        void main() {
          vec3 c = texture2D(map, vUv).rgb;
          c += (bright(2.0) + bright(3.0) + bright(4.0) + bright(5.0) + bright(6.0)) * 0.16;      // glow
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, 1.14) * vec3(1.035, 1.0, 0.955);                                     // richer and warmer
          c = mix(c, c * c * (3.0 - 2.0 * min(c, 1.0)), 0.18 * step(l, 1.0));                      // a little more contrast
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    material.uniforms.map.value = target.texture;
    const quad = film?.scene ?? new THREE.Scene();
    if (!film) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); mesh.frustumCulled = false; quad.add(mesh); }
    film = { target, material, scene: quad, camera: film?.camera ?? new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    return film;
  }
  function setPost(on) { postOn = !!on; if (!postOn && film) { film.target.dispose(); film.target = { width: 0, height: 0, dispose() {} }; } }
  // Drawn pixels per CSS pixel.
  function setResolution(ratio) { if (ratio !== renderer.getPixelRatio()) { renderer.setPixelRatio(ratio); resize(); } }
  function setFancy(on) {
    if (on === fancy) return;
    fancy = on; sun.castShadow = on; repaintShadows();
    const grain = world?.getObjectByName('sand-detail'); if (grain) grain.visible = on;
    for (const [m, texture] of textured) { const map = on ? texture : null; if (m.map !== map) { m.map = map; m.needsUpdate = true; } }
  }
  const shake = amount => { if (!calm) shakeAmount = Math.max(shakeAmount, amount); };
  const setFov = degrees => { baseFov = degrees; };
  const setCalm = on => { calm = on; if (on) { shakeAmount = 0; sway = 0; } };

  // Geometry is always shared; a material is thrown away with its effect unless it was shared too.
  const drop = e => { if (!e.obj) return; if (!e.obj.isPuff) scene.remove(e.obj); if (e.obj.isInstancedMesh) e.obj.dispose(); if (!e.shared) e.obj.material.dispose(); };
  // Events keep arriving while a background tab draws nothing, so nothing may queue up there.
  function addEffect(obj, life, update, shared = false) {
    if (document.hidden) { if (!shared) obj?.material.dispose(); if (obj?.isInstancedMesh) obj.dispose(); return; }
    if (obj && !obj.isPuff) scene.add(obj);
    effects.push({ obj, until: clock + life, start: clock, life, update, shared });
    while (effects.length > MAX_EFFECTS) drop(effects.shift());
  }
  const sphere = puff;        // a soft round cloud of that radius (scale) rather than a ball
  function tracer(from, to) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b);
    if (len < 0.01) return;
    const m = new THREE.Mesh(UNIT_BOX, TRACER_LOOK);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(0.025, 0.025, len); addEffect(m, 0.09, undefined, true);
    for (let i = 0; i < 2; i++) {                                 // dust where the bullet lands
      const rise = 0.15 + Math.random() * 0.35, grow = 0.2 + i * 0.22, dust = sphere(to, i ? '#cdb48a' : '#e3cfa6', 0.75);
      dust.scale.setScalar(0.05);
      addEffect(dust, 0.4 + i * 0.35, (o, f) => { o.position.y = to[1] + rise * f; o.scale.setScalar(0.05 + Math.sqrt(f) * grow); o.material.opacity = 0.75 * (1 - f); });
    }
  }
  // A rope from one player to another (or to where the throw ran out). The local player is where the camera is.
  function lasso(fromId, toId, end, localId) {
    const rope = new THREE.Group(); rope.material = new THREE.MeshBasicMaterial({ color: '#c9a45a' });   // drop() disposes obj.material
    const line = new THREE.Mesh(UNIT_BOX, rope.material), loop = new THREE.Mesh(LOOP, rope.material);
    loop.rotation.x = Math.PI / 2; rope.add(line, loop);
    const hand = () => (fromId === localId ? new THREE.Vector3(0.25, -0.3, -0.5).applyMatrix4(camera.matrixWorld) : players.get(fromId)?.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
    const caught = () => (toId === null ? new THREE.Vector3(...end) : toId === localId ? camera.position.clone().add(new THREE.Vector3(0, -0.55, 0)) : players.get(toId)?.position.clone().add(new THREE.Vector3(0, 1.15, 0)));
    addEffect(rope, toId === null ? 0.35 : LASSO_TIME, (o, f) => {
      camera.updateMatrixWorld();
      const a = hand(), b = caught(); o.visible = !!a && !!b;
      if (!o.visible) return;
      if (toId === null) b.lerpVectors(a, b, Math.min(1, f * 2.5));                 // flies out and falls short
      line.position.copy(a).add(b).multiplyScalar(0.5); line.lookAt(b); line.scale.set(0.03, 0.03, Math.max(0.01, a.distanceTo(b)));
      loop.position.copy(b);
    });
  }
  function setLight(color, intensity, distance, decay) { light.color.set(color); light.intensity = intensity; light.distance = distance; light.decay = decay; }
  function muzzleFlash(silent = false) {
    if (!booming && !silent) { setLight('#ffb040', 9, 9, 2); camera.updateMatrixWorld(); light.position.set(0.3, -0.1, -1).applyMatrix4(camera.matrixWorld); flashUntil = clock + 0.07; }
    view.shot();
    addEffect(null, 0.07);
  }
  function flashAt(pos, big = 1) {            // muzzle flash of another player's gun; `big` swells its powder smoke
    const s = new THREE.Sprite(flashLook);
    s.position.set(...pos); s.scale.set(0.9, 0.9, 1); addEffect(s, 0.07, undefined, true);
    for (let i = 0; i < 3; i++) {                                 // black powder hangs in the air
      const dx = (Math.random() - 0.5) * 0.5, dz = (Math.random() - 0.5) * 0.5, rise = 0.3 + Math.random() * 0.5, smoke = sphere(pos, i ? '#cfc6b4' : '#e6dfd0', 0.5);
      smoke.scale.setScalar(0.1);
      addEffect(smoke, (0.8 + i * 0.5) * big, (o, f) => { o.position.set(pos[0] + dx * f * big, pos[1] + rise * f, pos[2] + dz * f * big); o.scale.setScalar(0.1 + Math.sqrt(f) * (0.3 + i * 0.12) * big); o.material.opacity = 0.5 * (1 - f); });
    }
  }
  function explosion(pos) {
    const m = sphere(pos, '#ff8a1c', 0.85); m.scale.setScalar(0.5);
    addEffect(m, 0.6, (o, f) => { o.scale.setScalar(0.5 + f * 5.5); o.material.opacity = 0.85 * (1 - f); });
  }
  function bigExplosion(pos) {
    setLight('#ff7a20', 900, 80, 1.2); light.position.set(pos[0], pos[1] + 3, pos[2]); booming = true;
    for (const [color, size, life] of [['#fff3b0', 7, 0.5], ['#ff8a1c', 13, 1.1], ['#c8361a', 17, 1.5]]) {
      addEffect(sphere(pos, color, 0.9), life, (o, f) => { o.scale.setScalar(1 + size * Math.sqrt(f)); o.material.opacity = 0.9 * (1 - f); });
    }
    for (let i = 0; i < 14; i++) {                                               // rising smoke
      const p = [pos[0] + (Math.random() - 0.5) * 6, pos[1] + 0.5, pos[2] + (Math.random() - 0.5) * 6], size = 1.5 + Math.random() * 2.5, rise = 4 + Math.random() * 8;
      const puff = sphere(p, i % 2 ? '#3d322b' : '#6b5a4a', 0.7); puff.scale.setScalar(size * 0.4);
      addEffect(puff, 3 + Math.random(), (o, f) => { o.position.y = p[1] + rise * f; o.scale.setScalar(size * (0.4 + f)); o.material.opacity = 0.7 * (1 - f); });
    }
    {                                                                             // flying debris: one instanced mesh, one draw call
      const life = 1.8, pieces = Array.from({ length: DEBRIS_COUNT }, () => ({
        sx: 0.12 + Math.random() * 0.25, sz: 0.12 + Math.random() * 0.3, a: Math.random() * Math.PI * 2, v: 4 + Math.random() * 12, up: 6 + Math.random() * 12,
      }));
      const debris = new THREE.InstancedMesh(UNIT_BOX, debrisLook, DEBRIS_COUNT), at = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      debris.frustumCulled = false; debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pieces.forEach((_, i) => debris.setColorAt(i, DEBRIS_COLORS[i % 3]));
      const move = (o, f) => {
        const t = f * life;
        pieces.forEach((d, i) => {
          p.set(pos[0] + Math.cos(d.a) * d.v * t, Math.max(0.05, pos[1] + d.up * t - 10 * t * t), pos[2] + Math.sin(d.a) * d.v * t);
          q.setFromEuler(e.set(t * 9, t * 7, 0)); at.compose(p, q, sc.set(d.sx, 0.1, d.sz)); o.setMatrixAt(i, at);
        });
        o.instanceMatrix.needsUpdate = true;
      };
      move(debris, 0); addEffect(debris, life, move, true);
    }
    shake(2.5);
  }
  function render(dt) {
    clock += dt;
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i], f = Math.min(1, (clock - e.start) / e.life);
      if (clock >= e.until) { drop(e); effects.splice(i, 1); continue; }
      e.update?.(e.obj, f);
    }
    for (const [id, m] of marks) if (clock >= m.until) removeMark(id);
    for (const [id, b] of bubbles) if (clock >= b.until) removeBubble(id);
    for (const [id, r] of reveals) if (clock >= r.until) removeReveal(id);
    puffSmokers();
    hazards.update(clock);
    smokeCloud.begin();
    for (const e of effects) if (e.obj?.isPuff) smokeCloud.push(e.obj.position.x, e.obj.position.y, e.obj.position.z, e.obj.scale.x * 1.3, e.obj.color, e.obj.material.opacity);
    smokeCloud.end();
    glowCloud.begin();
    const glow = (GLOW[hour] ?? 0.35) * (0.92 + Math.sin(clock * 9) * 0.04 + Math.sin(clock * 23) * 0.04);       // lamps flicker a little
    for (const g of glows) { glowCloud.push(g.at.x, g.at.y, g.at.z, 1.5, g.color, glow * 0.55); glowCloud.push(g.at.x, g.at.y, g.at.z, 0.5, g.color, glow); }
    glowCloud.end();
    ambience?.update(dt, camera.position);
    moveFrontier(dt);
    animateCorpses(dt);
    if (clock > flashUntil && !booming) light.intensity = 0;
    if (booming) { light.intensity = Math.max(0, light.intensity - dt * 700); booming = light.intensity > 0; }
    shakeAmount = Math.max(0, shakeAmount - dt * 2);
    const fov = zoom ?? baseFov;
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 14); camera.updateProjectionMatrix(); }
    view.update(dt, hemisphere);
    renderer.info.reset();
    const film = postOn ? filmPass() : null;
    if (film) renderer.setRenderTarget(film.target);
    renderer.render(scene, camera);
    if (!(zoom !== null && camera.fov < 45)) view.draw(renderer);      // behind the scope there are no hands
    if (film) { renderer.setRenderTarget(null); renderer.render(film.scene, film.camera); }
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); view.resize(w / h);
  }
  resize();
  const countPointLights = () => { let n = 0; scene.traverse(o => { if (o.isPointLight) n++; }); return n; };
  const stats = () => ({
    hazards: hazards.stats(),
    pixelRatio: renderer.getPixelRatio(), shadows: sun.castShadow,
    remotePlayers: [...players.values()].filter(m => m.visible).length, effects: effects.length,
    nameTags: [...players.values()].filter(m => m.visible && m.userData.tag).length, bombVisible: bomb.visible, fov: camera.fov, stars: [...players.values()].filter(m => m.visible && m.userData.star).length, blownKegs: kegs.filter(k => k.geometry === kegBlown).length,
    map: mapId, drops: drops.size, train: !!trainModel?.visible, gatlings: guns.length, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, holding: view.weapon, marks: marks.size, bubbles: bubbles.size, smokers: smokers.size, reveals: reveals.size, decals: decals.count, corpses: corpses.length, hour: ambience?.hour, pointLights: countPointLights(),
  });
  return { smoke, reveal, cough, flame, hiss, buildMap, setTrain, setSignal, setHorses, horseSmoke, noteReload, setPost, setResolution, horses: () => horses, setGatlings, gatlingShot, lasso, syncPlayers, syncDynamites: hazards.syncThrown, syncClouds: hazards.syncClouds, syncTraps: hazards.syncTraps, setPreview: hazards.setPreview, smokeAt: hazards.smokeAt, syncDrops, setBomb, setCamera, setViewModel, setViewState, setSleeve, setFancy, setZoom, setSway, setFov, setCalm, setKegs, setTimeOfDay, bulletHole, noteHeadshot, clearRound, ping, say, shake, tracer, muzzleFlash, flashAt, explosion, bigExplosion, render, resize, stats };
}
