import * as THREE from 'three';
import { buildDecor } from './decor.js';
import { bakeStatic, lampsOf, lightWalls, shadeBases } from './merge.js';
import { art } from './art.js';
import { surfaceOf } from './surfaces.js';
import { CIGARETTE_MOUTH, droppedGun, mouthCigarette, makeCowboy, prepareCowboys, setFar, setHeld, TEAM_LOOK, teamColors, walk } from './cowboy.js';
import { buildGround } from './ground.js';
import { createAmbience } from './ambience.js';
import { buildMineDecor } from './decor-mine.js';
import { buildCreekDecor } from './decor-creek.js';
import { buildMissionDecor } from './decor-mission.js';
import { makeViewModels } from './viewmodel.js';
import { createViewLayer } from './viewlayer.js';
import { HORSE_SEAT, TEAM_MARKS } from '../../shared/constants.js';
import { createBillboards } from './billboards.js';
import { createHazardView } from './hazardview.js';
import { rayWorld } from '../../shared/raycast.js';
import { createFilm } from './film.js';
import { createSigns, dispose } from './sprites.js';
import { flinchLean } from './logic.js';
import { createEffects } from './effects.js';
import { createFrontierView } from './frontierview.js';
import { createCorpses } from './corpses.js';
import { createPinataView, pinataHat } from './pinata.js';
import { bundle, flashTexture, grainTexture, groundMesh, kegGeometry, nameTag, poolTexture, rockTexture, starTexture } from './props.js';

const FAR_FROM = 28;                                     // metres; from here cowboys are drawn simpler (cowboy.js)
const MAX_PUFFS = 180;

const modelMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
const DECOR = { mine: buildMineDecor, creek: buildCreekDecor, mission: buildMissionDecor };     // every other map is dressed as the town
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
  const smokeCloud = createBillboards(MAX_PUFFS), glowCloud = createBillboards(96, { additive: true }), glows = [];
  scene.add(smokeCloud.mesh, glowCloud.mesh);
  const GLOW = { morning: 0.3, noon: 0.22, sunset: 0.6, dusk: 0.9, night: 1.2 };
  // Light on the ground under each lantern, and the flash of a shot that is seen from far away: only at night.
  const pools = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTexture(), color: '#ffb65c', transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 96), FLARE = 0.28, FLARE_COLOR = new THREE.Color('#ffc36a');
  pools.count = 0; pools.visible = false; pools.frustumCulled = false; scene.add(pools);
  const grain = grainTexture(), rock = rockTexture(), textured = [];       // [material, its texture]
  let fancy = true, painted = true, world = null, mapId = null, hour = null;                // world: everything that belongs to the current map

  const flashMap = flashTexture(), starMap = starTexture(), kegWhole = kegGeometry(false), kegBlown = kegGeometry(true), kegs = [];
  let sway = 0;
  prepareCowboys();
  const view = createViewLayer(makeViewModels(TEAM_LOOK.outlaws.body), flashMap);
  let clock = 0, zoom = null, shakeAmount = 0;

  const matCache = new Map();
  const players = new Map(), drops = new Map(), hazards = createHazardView(scene);
  const bomb = bundle(); bomb.visible = false; scene.add(bomb);
  const now = () => clock;
  let ambience = null;
  const signs = createSigns({ players, now });
  const { say, reveal, cough } = signs;
  const shake = amount => { if (!calm) shakeAmount = Math.max(shakeAmount, amount); };
  const fx = createEffects({ scene, camera, players, view, flashMap, now, night: () => hour === 'night', shake }), { addEffect, sphere, drifting } = fx;
  const setWind = angle => { fx.setWind(angle); hazards.setWind(angle ?? 0); };
  const frontier = createFrontierView({ scene, camera, signs, now, fx }), { horses } = frontier;
  const { corpses, fall, noteHeadshot, animateCorpses, clear: clearCorpses } = createCorpses({ scene, now });
  const pinata = createPinataView({ scene, now });
  const syncPinata = view => pinata.sync(view, solid);
  const noteReload = id => { const m = players.get(id); if (m) m.userData.reloadAt = clock; };

  // May be called again when the host picks another map: everything of the old one goes first.
  function buildMap(map) {
    clearRound();
    if (world) { scene.remove(world); dispose(world); }
    world = new THREE.Group(); scene.add(world); mapId = map.id;
    kegs.length = 0; textured.length = 0; glows.length = 0; ambience = null; solid = map.boxes.filter(b => b.kind !== 'keg'); repaintShadows();
    frontier.buildFrontier(map);
    world.add(buildGround(map)); world.getObjectByName('sand-detail').visible = painted;     // the grain layer is part of the painted look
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
        if (m.material.vertexColors) { m.material.map = painted ? texture : null; textured.push([m.material, texture]); }
      }
    }
    const lines = new THREE.BufferGeometry(); lines.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3));
    world.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: '#2a170b', transparent: true, opacity: 0.22 })));
    const decor = bakeStatic((DECOR[map.id] ?? buildDecor)(map)); world.add(decor);
    const reach = Math.max(48, (map.size.maxX - map.size.minX) / 2 + 8);              // the sun's shadows cover the whole map
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach }); sun.shadow.camera.updateProjectionMatrix();
    decor.traverse(o => { if (o.isMesh && o.material.isMeshLambertMaterial) o.castShadow = o.receiveShadow = true; });
    decor.traverse(o => {
      if (!o.isMesh) return;
      if (o.material.vertexColors && o.geometry.attributes.color) shadeBases(o.geometry, 0.78);
    });
    glows.push(...lampsOf(decor)); pools.count = Math.min(96, glows.length);
    for (let i = 0; i < pools.count; i++) { const { x, y, z } = glows[i].at, down = rayWorld([x, y, z], [0, -1, 0], map.boxes, y); pools.setMatrixAt(i, new THREE.Matrix4().makeScale(3.6, 1, 3.6).setPosition(x, y - down + 0.04, z)); }
    pools.instanceMatrix.needsUpdate = true;
    ambience = createAmbience(world, { stage: scene, hemisphere, sunLight: sun, skyMesh: decor.getObjectByName('sky'), horizon: decor.getObjectByName('horizon'), sunDisc: decor.getObjectByName('sun'), map });
    if (hour) ambience.setTimeOfDay(hour);
  }
  const setKegs = blown => kegs.forEach((keg, i) => {
    const next = blown.includes(i) ? kegBlown : kegWhole;
    if (keg.geometry !== next) { keg.geometry = next; repaintShadows(); }
  });
  // nameOf(id) is used to label teammates; enemies never get a tag. The big screen labels everyone.
  function syncPlayers(list, localId, watchedId = null, { myTeam = null, allTags = false, nameOf = _id => '' } = {}) {
    const seen = new Set(), ablaze = [];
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
      walk(m, p.moving, clock, { riding: !!p.riding, low: !!p.low, reloading: reload < 1 ? Math.max(0.001, reload) : 0, lean: m.userData.hit && flinchLean(p.yaw, p, m.userData.hit.from, m.userData.hit.damage, clock - m.userData.hit.at) });
      const label = allTags || p.team === myTeam ? nameOf(id) : '';
      if (m.userData.label !== label) {
        if (m.userData.tag) { m.remove(m.userData.tag); dispose(m.userData.tag); m.userData.tag = null; }
        if (label) {
          m.userData.tag = nameTag(`${TEAM_MARKS[p.team]} ${label}`, TEAM_LOOK[p.team].tag); m.add(m.userData.tag);
          if (allTags) { m.userData.tag.material.sizeAttenuation = false; m.userData.tag.material.depthTest = false; m.userData.tag.scale.set(0.15, 0.0375, 1); }   // readable across a room
        }
        m.userData.label = label;
      }
      if (!!p.wanted !== !!m.userData.star) {                      // everyone can see who has a price on their head
        if (p.wanted) { m.userData.star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starMap })); m.userData.star.scale.set(0.45, 0.45, 1); m.userData.star.position.y = 2.75; m.userData.star.userData.shared = true; m.add(m.userData.star); }
        else { m.remove(m.userData.star); m.userData.star.material.dispose(); m.userData.star = null; }
      }
      m.visible = p.alive && id !== watchedId && !(p.safe && clock * 8 % 1 < 0.35);      // flickering: just stood up, cannot be hurt yet
        // never draw the player whose eyes we are looking through
      const away = Math.hypot(p.x - camera.position.x, p.z - camera.position.z) * camera.fov / 75;         // through a scope they are nearer
      setFar(m, away > (m.userData.far ? FAR_FROM - 3 : FAR_FROM));
      m.position.set(p.x, p.y + (p.riding ? HORSE_SEAT + frontier.liftOf(id) : 0), p.z); m.rotation.y = p.yaw;
      if (!!p.mega !== !!m.userData.mega) {                       // whoever broke the piñata wears it
        if (p.mega) m.userData.upper.add(m.userData.mega = pinataHat(m.userData.hatMesh)); else { m.userData.mega.removeFromParent(); m.userData.mega = null; }
      }
      if (p.mega && m.visible && clock >= (m.userData.nextPaper ?? 0)) { m.userData.nextPaper = clock + 0.1; fx.confetti([p.x, m.position.y + 2, p.z], 2, 1.5); }
      if (p.burning && m.visible) ablaze.push({ id, x: p.x, y: m.position.y, z: p.z });
      if (p.smoking || m.userData.cigarette) mouthCigarette(m).visible = !!p.smoking && m.visible;
      if (m.userData.cigarette?.visible && clock >= (m.userData.nextPuff ?? 0)) {                  // it smokes by itself while it burns
        m.userData.nextPuff = clock + (fancy ? 0.5 : 0.8); m.updateMatrixWorld(true);
        const at = m.userData.upper.localToWorld(new THREE.Vector3(...CIGARETTE_MOUTH)), from = [at.x, at.y, at.z], way = drifting(from, 0.75, 0.9), puff = sphere(from, '#e2ddd2', 0.5);
        puff.scale.setScalar(0.04);
        addEffect(puff, 1.6, (o, f) => { o.position.set(...way(f)); o.scale.setScalar(0.04 + f * 0.2); o.material.opacity = 0.55 * (1 - f); });
      }
    }
    hazards.setBurning(ablaze);
    for (const [id, m] of players) if (!seen.has(id)) { scene.remove(m); dispose(m); players.delete(id); }
    let n = 0;
    for (const m of players.values()) {
      if (!m.visible || n >= 32) continue;
      const { x, y, z } = m.position, above = y + 0.05, floor = above - rayWorld([x, above, z], [0, -1, 0], solid, above);
      spots.setMatrixAt(n++, spot.makeTranslation(x, floor + 0.03, z));
    }
    spots.count = n; spots.instanceMatrix.needsUpdate = true;
  }
  // Into a replay or out of it: nobody has died just because the picture changed.
  const jumpCut = () => { for (const m of players.values()) m.userData.wasAlive = false; };
  const clearRound = () => { hazards.clear(); clearCorpses(); fx.clear(); };
  // Somebody was hit: he is thrown back a little (syncPlayers).
  const flinch = (id, from, damage) => { const m = players.get(id); if (m && from) m.userData.hit = { from, damage, at: clock }; };
  const setTimeOfDay = name => { hour = name; pools.visible = name === 'night'; ambience?.setTimeOfDay(name); repaintShadows(); };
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
  let sleeve = null, safeColors = false;
  const setSleeve = team => { sleeve = team; view.setSleeve((TEAM_LOOK[team] ?? TEAM_LOOK.outlaws).body); };
  // The colour-blind palette: everybody is dressed again with the next snapshot.
  function setTeamColors(safe) {
    if (safe === safeColors) return;
    safeColors = safe; teamColors(safe); setSleeve(sleeve); hazards.syncTraps([]);
    for (const [id, m] of players) { scene.remove(m); dispose(m); players.delete(id); }
  }
  const setZoom = fov => { zoom = fov; };      // null: normal view
  const setSway = amount => { sway = calm ? 0 : amount; };     // tipsy from whiskey
  // Shadows and wood grain cost some speed: the settings can switch them off.
  const film = createFilm(renderer);
  // Drawn pixels per CSS pixel.
  function setResolution(ratio) { if (ratio !== renderer.getPixelRatio()) { renderer.setPixelRatio(ratio); resize(); } }
  // On high the cowboys and horses near by throw real shadows too: then the shadow map is painted again every other frame.
  const calls = { picture: 0, shadows: 0 };           // draw calls for what is seen, and what painting the shadows adds
  const SHADOWS_TO = 25, HORSE_SHADOWS_TO = 14; let live = false, odd = false;
  function setLiveShadows(on) { if (on !== live) { live = on; spots.material.opacity = on ? 0.15 : 0.3; castNearby(); repaintShadows(); } }
  function castNearby() {
    const near = (m, reach) => live && fancy && m.visible && Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z) < reach;
    for (const m of [...players.values(), ...horses, ...corpses.map(c => c.body)]) {
      const on = near(m, m.userData.rig ? HORSE_SHADOWS_TO : SHADOWS_TO);        // a horse has fourteen parts
      if (!!m.userData.casts === on) continue;
      m.userData.casts = on; m.traverse(o => { if (o.isMesh) o.castShadow = on; });
    }
  }
  function setFancy(on) {
    if (on === fancy) return;
    fancy = on; sun.castShadow = on; repaintShadows();
  }
  // The painted pictures: on the boxes, the sand and the guns. Off only at the lowest setting.
  function setPainted(on) {
    view.setFinish(on);                // before the check below: the guns start plain, so the low setting never fetches their picture
    if (on === painted) return;
    painted = on;
    const grain = world?.getObjectByName('sand-detail'); if (grain) grain.visible = on;
    for (const [m, texture] of textured) { const map = on ? texture : null; if (m.map !== map) { m.map = map; m.needsUpdate = true; } }
  }
  const setFov = degrees => { baseFov = degrees; };
  const setCalm = on => { calm = on; if (on) { shakeAmount = 0; sway = 0; } };

  function render(dt) {
    clock += dt;
    fx.update(dt); pinata.update(); signs.update(); hazards.update(clock);
    const { effects, flares } = fx;
    smokeCloud.begin();
    for (const e of effects) if (e.obj?.isPuff) smokeCloud.push(e.obj.position.x, e.obj.position.y, e.obj.position.z, e.obj.scale.x * 1.3, e.obj.color, e.obj.material.opacity);
    smokeCloud.end();
    glowCloud.begin();
    const glow = (GLOW[hour] ?? 0.35) * (0.92 + Math.sin(clock * 9) * 0.04 + Math.sin(clock * 23) * 0.04);       // lamps flicker a little
    for (const g of glows) { glowCloud.push(g.at.x, g.at.y, g.at.z, 1.5, g.color, glow * 0.55); glowCloud.push(g.at.x, g.at.y, g.at.z, 0.5, g.color, glow); }
    for (let i = flares.length - 1; i >= 0; i--) { const f = (clock - flares[i].born) / FLARE; if (f >= 1) flares.splice(i, 1); else { const [x, y, z] = flares[i].at; glowCloud.push(x, y, z, 1.9 * (1 - f * 0.4), FLARE_COLOR, 0.9 * (1 - f)); } }
    glowCloud.end();
    ambience?.update(dt, camera.position);
    frontier.moveFrontier(dt);
    animateCorpses(dt);
    shakeAmount = Math.max(0, shakeAmount - dt * 2);
    const fov = zoom ?? baseFov;
    if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 14); camera.updateProjectionMatrix(); }
    if (live && fancy) { castNearby(); if (odd = !odd) repaintShadows(); }
    view.update(dt, hemisphere);
    renderer.info.reset(); const repainting = renderer.shadowMap.needsUpdate && sun.castShadow;
    const grade = film.active ? film.pass() : null;
    if (grade) renderer.setRenderTarget(grade.target);
    renderer.render(scene, camera);
    if (!(zoom !== null && camera.fov < 45)) view.draw(renderer);      // behind the scope there are no hands
    if (grade) { renderer.setRenderTarget(null); renderer.render(grade.scene, grade.camera); }
    if (repainting) calls.shadows = Math.max(0, renderer.info.render.calls - calls.picture); else calls.picture = renderer.info.render.calls;
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); view.resize(w / h);
  }
  resize();
  const countPointLights = () => { let n = 0; scene.traverse(o => { if ('isPointLight' in o) n++; }); return n; };
  const stats = () => ({
    hazards: hazards.stats(), pinata: pinata.shown(), megas: [...players.values()].filter(m => m.visible && m.userData.mega).length,
    pixelRatio: renderer.getPixelRatio(), shadows: sun.castShadow, casting: [...players.values()].filter(m => m.userData.casts).length,
    remotePlayers: [...players.values()].filter(m => m.visible).length, ...fx.stats(), ...frontier.stats(),
    nameTags: [...players.values()].filter(m => m.visible && m.userData.tag).length, bombVisible: bomb.visible, fov: camera.fov, stars: [...players.values()].filter(m => m.visible && m.userData.star).length, blownKegs: kegs.filter(k => k.geometry === kegBlown).length,
    map: mapId, drops: drops.size, drawCalls: calls.picture, shadowCalls: calls.shadows, triangles: renderer.info.render.triangles, holding: view.weapon, viewCigarette: view.cigarette, ...signs.counts(), cigarettes: [...players.values()].filter(m => m.visible && m.userData.cigarette?.visible).length, corpses: corpses.length, hour: ambience?.hour, pointLights: countPointLights(),
  });
  const { setTrain, setSignal, setHorses, horseSmoke, setGatlings, gatlingShot } = frontier, { smoke, flame, hiss, splash, bulletHole, tracer, lasso, muzzleFlash, flashAt, explosion, bigExplosion } = fx;
  return { syncPinata, pinataHit: pinata.hit, confetti: fx.confetti, setLiveShadows, splash, flinch, jumpCut, setTeamColors, setFireDetail: hazards.setDetail, smoke, reveal, cough, flame, hiss, buildMap, setPainted, setTrain, setSignal, setHorses, horseSmoke, noteReload, setPost: film.set, setResolution, horses: () => horses, setGatlings, setWind, gatlingShot, lasso, syncPlayers, syncDynamites: hazards.syncThrown, syncClouds: hazards.syncClouds, syncTraps: hazards.syncTraps, setPreview: hazards.setPreview, smokeAt: hazards.smokeAt, syncDrops, setBomb, setCamera, setViewModel, setViewState, setSleeve, setFancy, setZoom, setSway, setFov, setCalm, setKegs, setTimeOfDay, bulletHole, noteHeadshot, clearRound, say, shake, tracer, muzzleFlash, flashAt, explosion, bigExplosion, render, resize, stats };
}
