import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHazardView } from '../public/js/hazardview.js';
import { TEAM_LOOK } from '../public/js/cowboy.js';
import { ammoStyle, deathRecap, throwPreview } from '../public/js/logic.js';
import { prompts } from '../public/js/prompts.js';
import { pickTip } from '../public/js/tips.js';
import { WEAPONS } from '../shared/weapons.js';

const me = (current, count = 1) => ({ alive: true, current, weapons: { [current]: { count } } });
const body = { x: 0, y: 0, z: 0 }, level = { yaw: 0, pitch: 0 }, eye = [0, 1.6, 0];

test('with something to throw in hand you are shown where it goes', () => {
  const p = throwPreview(me('dynamite'), eye, level, body, []);
  assert.ok(p.points.length > 10);
  assert.ok(p.end[2] < -5, `lands ahead, ${p.end[2]}`);
  assert.equal(p.radius, WEAPONS.dynamite.radius);
});
test('with a trap in hand you are shown the spot it will be set on', () => {
  const p = throwPreview(me('beartrap'), eye, level, body, []);
  assert.equal(p.points, undefined);
  assert.ok(Math.abs(p.spot[2] + 1.2) < 1e-6);
  assert.equal(p.radius, WEAPONS.beartrap.radius);
});
test('there is nothing to show for a gun, an empty hand or a dead man', () => {
  assert.equal(throwPreview(me('revolver'), eye, level, body, []), null);
  assert.equal(throwPreview(me('dynamite', 0), eye, level, body, []), null);
  assert.equal(throwPreview({ ...me('dynamite'), alive: false }, eye, level, body, []), null);
});

test('thrown things come and go with the snapshot', () => {
  const view = createHazardView(new THREE.Scene());
  view.syncThrown([{ id: 1, x: 0, y: 1, z: 0 }, { id: 2, x: 1, y: 1, z: 0, kind: 'firebottle' }, { id: 3, x: 2, y: 1, z: 0, kind: 'smokepot' }]);
  assert.equal(view.stats().thrown, 3);
  view.syncThrown([{ id: 2, x: 1, y: 1, z: 0, kind: 'firebottle' }]);
  assert.equal(view.stats().thrown, 1);
});
test('a smoke cloud is thick in the middle and clear outside, and fades once it is gone', () => {
  const view = createHazardView(new THREE.Scene());
  view.syncClouds([{ id: 5, kind: 'smoke', x: 0, y: 0, z: 0, r: 4.5 }]);
  view.update(1);
  assert.ok(view.stats().smoke > 40);
  assert.ok(view.smokeAt([0, 1.6, 0]) > 0.6);
  assert.equal(view.smokeAt([10, 1.6, 0]), 0);
  view.syncClouds([]); view.update(3);
  assert.equal(view.stats().smoke, 0);
  assert.equal(view.smokeAt([0, 1.6, 0]), 0);
});
test('fire burns with flames of its own and does not blind', () => {
  const view = createHazardView(new THREE.Scene());
  view.syncClouds([{ id: 6, kind: 'fire', x: 0, y: 0, z: 0, r: 3.5 }]);
  view.update(1);
  assert.ok(view.stats().flames > 20);
  assert.equal(view.smokeAt([0, 1.6, 0]), 0);
});
test('traps lie where the server says', () => {
  const scene = new THREE.Scene(), view = createHazardView(scene);
  view.syncTraps([{ id: 7, x: 3, y: 0, z: 4, team: 'lawmen' }]);
  assert.equal(view.stats().traps, 1);
  view.syncTraps([]);
  assert.equal(view.stats().traps, 0);
});
test('the helper draws dots along the flight and a ring as wide as the effect', () => {
  const view = createHazardView(new THREE.Scene());
  view.setPreview(throwPreview(me('smokepot'), eye, level, body, []), [1, 0, 0]);
  assert.ok(view.stats().dots > 8);
  assert.equal(view.stats().ring, WEAPONS.smokepot.radius);
  view.setPreview(throwPreview(me('beartrap'), eye, level, body, []), [1, 0, 0]);
  assert.equal(view.stats().dots, 0);
  assert.equal(view.stats().ring, WEAPONS.beartrap.radius);
  view.setPreview(null);
  assert.equal(view.stats().ring, 0);
});
test('a death by fire or trap is not blamed on the dynamite', () => {
  assert.equal(deathRecap({ weapon: 'firebottle' }, null, 'Fire Bottle'), 'Burnt in your own side’s fire');
  assert.equal(deathRecap({ weapon: 'beartrap' }, null, 'Bear Trap'), 'Caught in a bear trap');
});

test('the ammunition is drawn like the gun it belongs to', () => {
  assert.equal(ammoStyle('revolver'), 'revolver'); assert.equal(ammoStyle('walker'), 'revolver');
  assert.equal(ammoStyle('sawedoff'), 'shotgun'); assert.equal(ammoStyle('shotgun'), 'shotgun');
  assert.equal(ammoStyle('buffalo'), 'rifle'); assert.equal(ammoStyle('bow'), 'rifle');
  assert.equal(ammoStyle('evans'), 'rifle many'); assert.equal(ammoStyle('colts'), 'rifle many');
});
test('a new long gun on the ground can be taken like the old ones', () => {
  const view = { me: { alive: true, team: 'lawmen', weapons: { carbine: {} } }, bomb: {}, body: { x: 0, y: 0, z: 0 }, level: {}, phase: 'lobby', nameOf: () => '', snap: { drops: [{ x: 0, z: 0, weapon: 'evans' }], horses: [], gatlings: [] } };
  assert.equal(prompts(view).prompt, 'E: take the Evans Repeater');
});
test('the first time you hold something to throw you are told about the dotted line', () => {
  const seen = new Set(['welcome', 'shop']), me = { phase: 'live', alive: true, current: 'smokepot' };
  assert.equal(pickTip(seen, me), 'throwing');
  assert.equal(pickTip(seen, { ...me, current: 'beartrap' }), 'trap');
});
test('a trap shows the colour of its team in the centre, so that you can tell whether it is meant for you', () => {
  const scene = new THREE.Scene(), view = createHazardView(scene);
  view.syncTraps([{ id: 1, x: 0, y: 0, z: 0, team: 'outlaws' }, { id: 2, x: 5, y: 0, z: 0, team: 'lawmen' }]);
  const centres = {};
  scene.traverse(o => { if (o.name === 'team-mark') centres[Math.round(o.parent.position.x)] = '#' + o.material.color.getHexString(); });
  assert.deepEqual(centres, { 0: TEAM_LOOK.outlaws.body, 5: TEAM_LOOK.lawmen.body });
});
test('the landing ring is a western red, or brass gold when the throw will burst in the air', () => {
  const scene = new THREE.Scene(), view = createHazardView(scene), colours = [];
  for (const airburst of [false, true]) {
    view.setPreview({ points: [[0, 1, 0], [1, 1, 0], [2, 1, 0]], end: [3, 0, 0], radius: 3, airburst }, [1, 0, 0]);
    scene.traverse(o => { if (o.isMesh && o.geometry.type === 'RingGeometry' && o.geometry.parameters.innerRadius > 0.5) colours.push('#' + o.material.color.getHexString()); });
  }
  assert.deepEqual(colours, ['#a3281c', '#d9972b']);
});
test('a burning cowboy is seen by everybody: flames over his whole body that follow him, and go out with the fire', () => {
  const view = createHazardView(new THREE.Scene());
  view.setBurning([{ id: 3, x: 5, y: 0, z: 2 }]); view.update(1);
  assert.equal(view.stats().burning, 1); const flames = view.stats().flames; assert.ok(flames >= 10, `flames: ${flames}`);
  view.setBurning([{ id: 3, x: 6, y: 0, z: 2 }, { id: 4, x: 0, y: 0, z: 0 }]); view.update(1.1); assert.ok(view.stats().flames > flames);
  view.setBurning([]); view.update(1.2); assert.equal(view.stats().flames, 0);
});
test('sixteen burning cowboys and sixteen patches of fire all fit', () => {
  const view = createHazardView(new THREE.Scene());
  view.syncClouds(Array.from({ length: 16 }, (_, i) => ({ id: i + 1, kind: 'fire', x: i * 4, y: 0, z: 0, r: 2 }))); view.update(1);
  const fires = view.stats().flames;
  view.setBurning(Array.from({ length: 16 }, (_, i) => ({ id: i, x: i, y: 0, z: 9 }))); view.update(1); assert.ok(view.stats().flames >= fires + 160);
});
test('a fire on wood grows by the clock of the server, from what it was told once', () => {
  const view = createHazardView(new THREE.Scene()), told = { id: 8, kind: 'fire', x: 0, y: 0, z: 0, r: 1.5, to: 3, born: 10 };
  const size = now => { view.syncClouds([told], now); return view.stats().fires[0]; };
  assert.deepEqual([size(10), size(11.5), size(13), size(20)], [1.5, 2.25, 3, 3]);
});
