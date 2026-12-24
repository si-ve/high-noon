// The fallen: a cowboy goes down the way he was hit (falls.js) and lies there until the next round; his hat flies.
import * as THREE from 'three';
import { freeCowboy, makeCowboy, makeHat } from './cowboy.js';
import { fallOf, fallPose } from './falls.js';

export function createCorpses({ scene, now }) {
  const corpses = [], headshots = new Set();
  // A dead cowboy goes down away from the shot (falls.js); the hat goes its own way (farther after a headshot).
  function fall(model, id) {
    const d = model.userData, headshot = headshots.delete(id);
    const body = makeCowboy(d.team, d.hat, d.scarf, d.weapon); body.userData.hatMesh.visible = false;
    body.position.copy(model.position); body.rotation.y = model.rotation.y; scene.add(body);
    const hit = d.hit && now() - d.hit.at < 1 ? d.hit : null, way = fallOf({ at: model.position, yaw: model.rotation.y, from: hit?.from ?? null, damage: hit?.damage, headshot });
    const hat = makeHat(d.team, d.hat);
    hat.geometry.computeBoundingBox();
    const centre = hat.geometry.boundingBox.getCenter(new THREE.Vector3());
    const holder = new THREE.Group().add(hat); hat.position.copy(centre).negate();
    holder.position.copy(model.position).add(centre); scene.add(holder);
    const force = headshot ? 4 : 1.4;
    corpses.push({ body, hat: holder, age: 0, way, stood: model.position.clone(), facing: body.quaternion.clone(), y: model.position.y, v: [way.way[0] * force, headshot ? 6 : 2.5, way.way[1] * force] });
    while (corpses.length > 16) removeCorpse(corpses.shift());
  }
  const TIPPED = new THREE.Quaternion(), AXIS = new THREE.Vector3();
  const removeCorpse = c => { freeCowboy(c.body); scene.remove(c.body, c.hat); };
  function animateCorpses(dt) {
    for (const c of corpses) {
      c.age += dt;
      const floor = c.y + 0.13, pose = fallPose(c.way, c.age);
      c.body.quaternion.copy(TIPPED.setFromAxisAngle(AXIS.fromArray(pose.axis), pose.tip)).multiply(c.facing);
      c.body.position.set(c.stood.x + pose.slide[0], c.y + 0.18 * Math.sin(pose.tip) - pose.sink, c.stood.z + pose.slide[1]);
      const [, thighL, shinL, thighR, shinR] = c.body.userData.bones;             // on his knees: the shins lie back, the thighs stay upright
      shinL.rotation.x = shinR.rotation.x = -1.5 * pose.knees; thighL.rotation.x = 0.1 * pose.knees; thighR.rotation.x = -0.1 * pose.knees;
      if (c.hat.position.y <= floor && c.v[1] <= 0) continue;
      c.v[1] -= 12 * dt;
      c.hat.position.x += c.v[0] * dt; c.hat.position.y = Math.max(floor, c.hat.position.y + c.v[1] * dt); c.hat.position.z += c.v[2] * dt;
      c.hat.rotation.x += 7 * dt; c.hat.rotation.z += 4 * dt;
      if (c.hat.position.y <= floor) c.hat.rotation.set(0, c.hat.rotation.y, 0);
    }
  }
  const noteHeadshot = id => headshots.add(id);
  const clear = () => { corpses.splice(0).forEach(removeCorpse); headshots.clear(); };
  return { corpses, fall, noteHeadshot, animateCorpses, clear };
}
