// Everything that flares up and is gone again: shots, smoke, splashes, splinters, fire and explosions.
import * as THREE from 'three';
import { LASSO_TIME, LOW_DROP } from '../../shared/constants.js';
import { puff } from './billboards.js';
import { createBits } from './bits.js';
import { createDecals } from './decals.js';
import { impactLook, puffPath } from './logic.js';
import { PAPER } from './pinata.js';

const MAX_EFFECTS = 180;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1), LOOP = new THREE.TorusGeometry(0.45, 0.025, 6, 16);
// Looks that never change from one effect to the next are shared, not made (and thrown away) for every shot.
const TRACER_LOOK = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.9 });
const RIPPLE = new THREE.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2), WATER_TOP = 0.215;
const DEBRIS_COUNT = 70, DEBRIS_COLORS = ['#2a1a0e', '#7a4a25', '#7a4a25'].map(c => new THREE.Color(c));

// players: the cowboys by id; view: the hands, which show the shot; now(): the picture's clock; night(): is it dark; shake(amount): the camera.
export function createEffects({ scene, camera, players, view, flashMap, now, night, shake }) {
  const effects = [], flares = [], bits = createBits(300), decals = createDecals(scene); scene.add(bits.mesh);
  const light = new THREE.PointLight('#ffb040', 0, 9); scene.add(light);   // the only point light: muzzle flash or big explosion
  let booming = false, flashUntil = 0;
  const flashLook = new THREE.SpriteMaterial({ map: flashMap, blending: THREE.AdditiveBlending, transparent: true });
  const debrisLook = new THREE.MeshLambertMaterial({ color: '#ffffff' });          // tinted per piece

  // Geometry is always shared; a material is thrown away with its effect unless it was shared too.
  const drop = e => { if (!e.obj) return; if (!e.obj.isPuff) scene.remove(e.obj); if (e.obj.isInstancedMesh) e.obj.dispose(); if (!e.shared) e.obj.material.dispose(); };
  // Events keep arriving while a background tab draws nothing, so nothing may queue up there.
  function addEffect(obj, life, update, shared = false) {
    if (document.hidden) { if (!shared) obj?.material.dispose(); if (obj?.isInstancedMesh) obj.dispose(); return; }
    if (obj && !obj.isPuff) scene.add(obj);
    effects.push({ obj, until: now() + life, start: now(), life, update, shared });
    while (effects.length > MAX_EFFECTS) drop(effects.shift());
  }
  const sphere = puff;        // a soft round cloud of that radius (scale) rather than a ball
  function tracer(from, to) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), len = a.distanceTo(b);
    if (len < 0.01) return;
    const m = new THREE.Mesh(UNIT_BOX, TRACER_LOOK);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); m.scale.set(0.025, 0.025, len); addEffect(m, 0.09, undefined, true);
  }
  // A rope from one player to another (or to where the throw ran out). The local player is where the camera is.
  function lasso(fromId, toId, end, localId) {
    const rope = Object.assign(new THREE.Group(), { material: new THREE.MeshBasicMaterial({ color: '#c9a45a' }) });   // drop() disposes obj.material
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
    if (!booming && !silent) { setLight('#ffb040', 9, 9, 2); camera.updateMatrixWorld(); light.position.set(0.3, -0.1, -1).applyMatrix4(camera.matrixWorld); flashUntil = now() + 0.07; }
    view.shot();
    addEffect(null, 0.07);
  }
  function flashAt(pos, big = 1) {            // muzzle flash of another player's gun; `big` swells its powder smoke
    if (night() && !document.hidden) flares.push({ at: pos, born: now() });
    const s = new THREE.Sprite(flashLook);
    s.position.fromArray(pos); s.scale.set(0.9, 0.9, 1); addEffect(s, 0.07, undefined, true);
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
    for (const [color, size, life] of /** @type {[string, number, number][]} */ ([['#fff3b0', 7, 0.5], ['#ff8a1c', 13, 1.1], ['#c8361a', 17, 1.5]])) {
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
  // Burning breath: tongues of fire three metres ahead of the mouth.
  function flame(id, own) {
    const model = players.get(id); if (!own && !model) return;
    camera.updateMatrixWorld();
    const mouth = own ? new THREE.Vector3(0.1, -0.18, -0.6).applyMatrix4(camera.matrixWorld) : model.position.clone().add(new THREE.Vector3(0, 1.6 - LOW_DROP * (model.userData.down ?? 0), 0));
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

  // Cigarette smoke: your own drifts up in front of you for a few seconds after lighting up; everybody else smokes from the
  // cigarette in the corner of the mouth for as long as it burns (syncPlayers).
  const smokers = new Map();
  let wind = 0;                                   // the round's wind (snapshot): smoke drifts with it, so it can be read
  const setWind = angle => { wind = angle ?? 0; };
  const drifting = (from, rise, blow) => puffPath(from, { stray: (Math.random() - 0.5) * 0.3, rise, blow, wind });
  function smoke(id, own) { if (own) smokers.set(id, { own, until: now() + 4, next: now() }); }
  function puffSmokers() {
    for (const [id, s] of smokers) {
      const model = players.get(id);
      if (now() >= s.until || (!s.own && !model?.visible)) { smokers.delete(id); continue; }
      if (now() < s.next) continue;
      s.next = now() + 0.22; camera.updateMatrixWorld();
      const at = s.own ? new THREE.Vector3(0.12, -0.2, -0.7).applyMatrix4(camera.matrixWorld) : model.position.clone().add(new THREE.Vector3(0, 1.62 - LOW_DROP * (model.userData.down ?? 0), 0));
      const from = [at.x, at.y, at.z], way = drifting(from, 0.7, s.own ? 0.35 : 0.9), puff = sphere(from, '#e2ddd2', 0.5);
      const size = s.own ? 0.35 : 1;      // your own puffs are right in front of your eyes
      puff.scale.setScalar(0.05 * size);
      addEffect(puff, 1.6, (o, f) => { o.position.set(...way(f)); o.scale.setScalar((0.05 + f * 0.2) * size); o.material.opacity = 0.6 * (1 - f); });
    }
  }

  // material: sand, wood, metal or stone (materialAt in soundscape.js).
  function bulletHole(point, normal, material) {
    if (document.hidden) return;
    if (material === 'water') return splash(point[0], point[2], 1.6);
    const look = impactLook(material), fast = look.sparks ? 2.4 : 1;
    decals.add(point, normal);
    for (let i = 0; i < look.puffs; i++) {
      const grow = look.size * (0.6 + i * 0.5), rise = (normal[1] > 0.5 ? 0.5 : 0.2) + Math.random() * 0.4, dust = sphere(point, look.dust, 0.75);
      dust.scale.setScalar(0.05);
      addEffect(dust, 0.4 + i * 0.3, (o, f) => { o.position.set(point[0] + normal[0] * f * 0.4, point[1] + rise * f, point[2] + normal[2] * f * 0.4); o.scale.setScalar(0.05 + Math.sqrt(f) * grow); o.material.opacity = 0.75 * (1 - f); });
    }
    for (let i = 0; i < look.pieces; i++) {                       // splinters, chips or sparks
      bits.add({ at: point, v: [0, 1, 2].map(k => (normal[k] * 1.6 + (Math.random() - 0.5) * 1.8) * fast), color: look.piece, life: 0.35,
        size: look.sparks ? [0.012, 0.012, 0.09] : material === 'stone' ? [0.035, 0.03, 0.035] : [0.02, 0.02, 0.07] }, now());
    }
  }
  // A foot, a hoof or a bullet in the creek: drops fly up and a ring runs out over the water. `size` 1 is a step.
  function splash(x, z, size = 1) {
    if (document.hidden || Math.hypot(x - camera.position.x, z - camera.position.z) > 45) return;
    for (let i = 0; i < 5 * size; i++) {
      const a = Math.random() * Math.PI * 2, out = 0.4 + Math.random() * 0.7;
      bits.add({ at: [x, WATER_TOP, z], v: [Math.cos(a) * out, (1.4 + Math.random() * 1.2) * Math.sqrt(size), Math.sin(a) * out], color: '#d9eef0', life: 0.42, size: [0.03, 0.03, 0.03] }, now());
    }
    const ring = new THREE.Mesh(RIPPLE, new THREE.MeshBasicMaterial({ color: '#e6f6f6', transparent: true, depthWrite: false }));
    ring.position.set(x, WATER_TOP, z); addEffect(ring, 0.9, (o, f) => { o.scale.setScalar((0.15 + 0.75 * Math.sqrt(f)) * Math.sqrt(size)); o.material.opacity = 0.5 * (1 - f); });
  }
  // Paper out of the piñata: `force` metres a second in every direction.
  function confetti(at, count, force) {
    if (document.hidden) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, out = Math.random() * force;
      bits.add({ at, v: [Math.cos(a) * out, Math.random() * force * 0.9 + 1, Math.sin(a) * out], color: PAPER[i % PAPER.length], life: 0.9 + Math.random() * 0.9, size: [0.07, 0.01, 0.05] }, now());
    }
  }
  function update(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i], f = Math.min(1, (now() - e.start) / e.life);
      if (now() >= e.until) { drop(e); effects.splice(i, 1); continue; }
      e.update?.(e.obj, f);
    }
    puffSmokers(); bits.update(now());
    if (now() > flashUntil && !booming) light.intensity = 0;
    if (booming) { light.intensity = Math.max(0, light.intensity - dt * 700); booming = light.intensity > 0; }
  }
  const clear = () => { decals.clear(); bits.clear(); };
  const stats = () => ({ effects: effects.length, wind, smokers: smokers.size, decals: decals.count });
  return { confetti, effects, flares, addEffect, sphere, drifting, setWind, clear, update, stats, flame, hiss, smoke, bulletHole, splash, tracer, lasso, muzzleFlash, flashAt, explosion, bigExplosion };
}
