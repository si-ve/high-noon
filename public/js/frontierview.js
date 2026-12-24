// The train, its signal lamps, the Gatling guns and the horses, as the snapshot tells them.
import * as THREE from 'three';
import { TRAIN_CHIMNEY, buildGatling, buildLamp, buildTrain } from './frontier.js';
import { CIGARETTE_TIP, HORSE_COATS, animateHorse, makeHorse, setHorseDetail } from './horse.js';
import { dispose } from './sprites.js';

export function createFrontierView({ scene, camera, signs, now, fx: { addEffect, sphere, drifting } }) {
  // The train (null between its visits) and the Gatling guns, which follow their gunner's aim.
  let rails = null, trainModel = null, trainState = null, puffAt = 0, guns = [], lamps = [];
  const firedAt = new Map();
  function buildFrontier(map) {
    for (const old of [trainModel, ...guns, ...lamps]) if (old) { scene.remove(old); dispose(old); }
    lamps = (map.signals ?? []).map(at => { const l = buildLamp(); l.position.set(at.x, at.y + 1.2, at.z); scene.add(l); return l; });
    rails = map.train ?? null; trainModel = rails ? buildTrain(rails) : null; trainState = null;
    if (trainModel) { trainModel.visible = false; trainModel.position.z = rails.z; scene.add(trainModel); }
    guns = (map.gatlings ?? []).map(at => {
      const g = buildGatling(); g.userData.at = at; scene.add(g); aimGun(g, at.yaw ?? Math.PI, at.pitch ?? 0); return g;        // at rest it looks where the map says (down on the street by default)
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
      animateHorse(h, { speed, climb, airborne, duck: rider?.duck ?? 0, ridden: !!rider }, dt, now()); d.by = rider ? s.by : null;
      setHorseDetail(h, h.position.distanceTo(camera.position) > 22);
      const dust = n => { for (let k = 0; k < n; k++) {                    // kicked up by the hooves
        const from = [at.x + (Math.random() - 0.5) * 0.7, at.y + 0.12, at.z + (Math.random() - 0.5) * 0.7], puff = sphere(from, '#cfa976', 0.45), rise = 0.3 + Math.random() * 0.4;
        puff.scale.setScalar(0.12);
        addEffect(puff, 0.9, (o, f) => { o.position.y = from[1] + f * rise; o.scale.setScalar(0.12 + f * 0.5); o.material.opacity = 0.45 * (1 - f); });
      } };
      if (rider && d.wasAir && !airborne) dust(6);
      else if (rider && !airborne && speed > 5 && now() >= (d.nextDust ?? 0)) { d.nextDust = now() + 0.13; dust(1); }
      d.wasAir = airborne;
      const lit = now() < (d.smokeUntil ?? 0); d.cigarette.visible = lit;
      if (lit && now() >= d.nextPuff) {                    // the cigarette in its mouth smokes by itself
        d.nextPuff = now() + 0.28; h.updateMatrixWorld(true);
        const at = d.rig.localToWorld(new THREE.Vector3(...CIGARETTE_TIP)), from = [at.x, at.y, at.z], way = drifting(from, 0.8, 0.9), puff = sphere(from, '#e2ddd2', 0.5);
        puff.scale.setScalar(0.04);
        addEffect(puff, 1.8, (o, f) => { o.position.set(...way(f)); o.scale.setScalar(0.04 + f * 0.22); o.material.opacity = 0.6 * (1 - f); });
      }
    });
  }
  // How far the horse under a rider is off the ground at this moment of its gallop: he goes up and down with the saddle.
  const liftOf = id => horses.find(h => h.userData.by === id)?.userData.rig.position.y ?? 0;
  function horseSmoke(i, text) {
    const h = horses[i]; if (!h) return;
    h.userData.smokeUntil = now() + 8; h.userData.nextPuff = now() + 0.4;
    signs.speak(`horse${i}`, h, text, { wide: 2, seconds: 3.5, lift: 0.1 });
  }
  function setGatlings(list, aimOf) {
    guns.forEach((g, i) => {
      const by = list?.[i]?.by ?? null, aim = by === null ? null : aimOf(by);
      const { at } = g.userData; aimGun(g, aim ? aim.yaw : at.yaw ?? Math.PI, aim ? aim.pitch : at.pitch ?? 0); g.userData.by = by;
    });
  }
  const gatlingShot = id => firedAt.set(id, now());
  function moveFrontier(dt) {
    for (const g of guns) if (now() - (firedAt.get(g.userData.by) ?? -1) < 0.2) g.userData.barrels.rotation.z += dt * 24;
    if (!trainState || !trainModel) return;
    trainModel.position.x += trainState.dir * trainState.speed * dt;             // glide between snapshots
    if (now() < puffAt) return;
    puffAt = now() + 0.12;
    const from = [trainModel.position.x + trainState.dir * (rails.length / 2 - TRAIN_CHIMNEY), 3.3, rails.z], smoke = sphere(from, '#d9d2c4', 0.7);
    smoke.scale.setScalar(0.3);
    addEffect(smoke, 2.2, (o, f) => { o.position.y = from[1] + f * 3; o.scale.setScalar(0.3 + f * 1.1); o.material.opacity = 0.6 * (1 - f); });
  }
  return { buildFrontier, setSignal, setTrain, setHorses, liftOf, horseSmoke, setGatlings, gatlingShot, moveFrontier, horses, stats: () => ({ train: !!trainModel?.visible, gatlings: guns.length }) };
}
