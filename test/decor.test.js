import { test } from 'node:test'; import assert from 'node:assert/strict';
import { buildDecor } from '../public/js/decor.js';
import { buildMissionDecor } from '../public/js/decor-mission.js';
import { lampsOf } from '../public/js/merge.js';
import { MAPS } from '../shared/maps.js';
import * as THREE from 'three';
import { createAmbience } from '../public/js/ambience.js';

// Signs and lettering are painted on a canvas; here every drawing call is simply swallowed.
const pen = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : pen(), set: () => true, apply: () => pen() });
globalThis.document = { createElement: () => ({ getContext: () => pen(), width: 0, height: 0 }) };

test('a lamp has one halo: the renderer gives it, the set dressing adds none of its own', () => {
  for (const map of Object.values(MAPS)) {
    const decor = (map.id === 'mission' ? buildMissionDecor : buildDecor)(map), points = [];
    decor.traverse(o => { if (o.isPoints) points.push(o); });
    assert.equal(points.length, 0, `${map.id}: ${points.length} extra sprite sets`);
  }
  assert.ok(lampsOf(buildDecor(MAPS.gulch)).length >= 4, 'the street lanterns still count as lamps');
  assert.ok(lampsOf(buildMissionDecor(MAPS.mission)).length >= 12, 'San Perdido has lanterns for its dark rounds');
});

test('a scenery horse far from the eye is drawn from fewer triangles', () => {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#ffffff', 1, 100);
  const ambience = createAmbience(scene, { hemisphere: new THREE.HemisphereLight(), sunLight: new THREE.DirectionalLight(), skyMesh: { material: { uniforms: { time: {} } } }, sunDisc: null, map: MAPS.gulch });
  const count = h => { let n = 0; h.traverseVisible(o => { if (o.isMesh) n += (o.geometry.index ?? o.geometry.attributes.position).count / 3; }); return n; };
  const [near, ...far] = ambience.horses;
  ambience.update(0.1, near.position.clone().add(new THREE.Vector3(2, 1.6, 0)));
  for (const h of far) assert.ok(count(h) < count(near) / 2, `${count(h)} triangles far away, ${count(near)} near`);
});

test('every wagon in the town stands on four wheels, and the wheels are only for the eye', () => {
  const map = MAPS.gulch, wagons = map.boxes.filter(b => b.kind === 'prop' && b.color === '#7a5a3a' && b.max[1] === 2.2);
  assert.ok(wagons.length >= 8, `${wagons.length} wagons`);
  const decor = buildDecor(map), wheels = [];
  decor.traverse(o => { if (o.userData.wheel) wheels.push(o); });
  assert.equal(wheels.length, wagons.length * 4);
  for (const w of wheels) assert.ok(w.position.y >= 0.3 && w.position.y <= 0.8, 'a wheel sits on the ground');
});
