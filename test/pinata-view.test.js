// What the piñata looks like and what is said about it (public/js/pinata.js, pinatawords.js).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createPinataView, donkey, pinataHat } from '../public/js/pinata.js';
import { megaLine, pinataPrompt, pinataWords } from '../public/js/pinatawords.js';
import { deathRecap } from '../public/js/logic.js';
import { announce } from '../public/js/soundscape.js';
import { createEffects } from '../public/js/effects.js';
import { PINATA_HANG } from '../shared/pinata.js';
import { HAT_NAMES, makeHat } from '../public/js/cowboy.js';

const who = { myId: 1, myTeam: 'outlaws', teamOf: id => (id === 3 ? 'lawmen' : 'outlaws'), nameOf: id => ['', 'Ann', 'Bob', 'Cid'][id] };
test('everybody is told in their own words: the holder, their side, and the other side', () => {
  assert.match(pinataWords({ what: 'up' }, who).center, /knife/i);
  assert.match(pinataWords({ what: 'pop', id: 1 }, who).center, /MEGA.*30/); assert.match(pinataWords({ what: 'pop', id: 2 }, who).center, /Bob.*with/i); assert.match(pinataWords({ what: 'pop', id: 3 }, who).center, /Cid IS MEGA.*away/i);
  assert.match(pinataWords({ what: 'pop', id: 3 }, who).feed, /Cid broke the piñata/); assert.match(pinataWords({ what: 'boom', id: 3 }, who).feed, /Cid went off/);
  assert.deepEqual(pinataWords({ what: 'hit', id: 1 }, who), {}); assert.deepEqual(pinataWords({ what: 'gone' }, who), {});
});
test('the holder sees the seconds that are left, nobody else does', () => {
  assert.match(megaLine({ holder: 1, left: 12 }, 1), /MEGA.*12 s/); assert.equal(megaLine({ holder: 1, left: 12 }, 2), ''); assert.equal(megaLine({ x: 0, z: 0 }, 1), ''); assert.equal(megaLine(null, 1), '');
});
test('close to it one is told what to do', () => {
  assert.match(pinataPrompt({ x: 0, z: 0 }, { x: 2, z: 0 }, 'rifle'), /knife/i); assert.match(pinataPrompt({ x: 0, z: 0 }, { x: 2, z: 0 }, 'knife'), /strike/i);
  assert.equal(pinataPrompt({ x: 0, z: 0 }, { x: 9, z: 0 }, 'rifle'), ''); assert.equal(pinataPrompt({ holder: 1, left: 3 }, { x: 0, z: 0 }, 'rifle'), ''); assert.equal(pinataPrompt(null, { x: 0, z: 0 }, 'rifle'), '');
});
test('the end of a holder is named, and the announcer calls the piñata', () => {
  assert.match(deathRecap({ weapon: 'pinata' }, null, 'Piñata'), /piñata/i);
  const view = { myId: 1, team: 'outlaws', phase: 'live', teams: new Map(), alive: new Set() }; assert.match(announce({ type: 'pinata', what: 'up' }, view), /piñata/i); assert.match(announce({ type: 'pinata', what: 'pop', id: 1 }, view), /mega/i); assert.equal(announce({ type: 'pinata', what: 'hit' }, view), null);
});
test('a donkey of paper: one mesh about a metre long, its belly in the middle, small enough for a phone', () => {
  const m = donkey(), box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
  assert.ok(m.isMesh); assert.ok(Math.max(size.x, size.z) > 0.9 && Math.max(size.x, size.z) < 1.8, `${Math.max(size.x, size.z)}`); assert.ok(box.min.y > -PINATA_HANG && box.max.y < 1.2);
  assert.ok(m.geometry.attributes.position.count / 3 < 1500, 'triangles');
});
test('the small one sits on every hat, not in the head and not in the air', () => {
  for (let i = 0; i < HAT_NAMES.length; i++) { const hat = makeHat('outlaws', i), top = new THREE.Box3().setFromObject(hat).max.y, low = new THREE.Box3().setFromObject(pinataHat(hat)).min.y; assert.ok(low < top + 0.03 && low > top - 0.2, `${HAT_NAMES[i]}: ${low} on ${top}`); }
});
test('it hangs from the sky, under a roof from the roof, swings when it is hit, and is gone when it is broken', () => {
  const scene = new THREE.Scene(); let t = 0; const view = createPinataView({ scene, now: () => t }), belly = () => { scene.updateMatrixWorld(true); return scene.getObjectByName('pinata').getWorldPosition(new THREE.Vector3()); };
  view.sync({ x: 3, z: -4 }, []); view.update(); assert.equal(view.shown(), true); const p = belly(); assert.ok(Math.hypot(p.x - 3, p.y - PINATA_HANG, p.z + 4) < 0.15);
  assert.ok(new THREE.Box3().setFromObject(scene).max.y > 10); view.sync({ x: 3, z: -4 }, [{ min: [0, 4, -8], max: [8, 4.5, 0] }]); view.update(); assert.ok(new THREE.Box3().setFromObject(scene).max.y < 4.2);
  view.hit(); let far = 0; for (let i = 0; i < 30; i++) { t += 0.03; view.update(); far = Math.max(far, Math.hypot(belly().x - 3, belly().z + 4)); } assert.ok(far > 0.15 && far < 0.9, `${far}`);
  t += 10; view.update(); assert.ok(Math.hypot(belly().x - 3, belly().z + 4) < 0.15); view.sync(null, []); assert.equal(view.shown(), false); view.sync({ holder: 1, left: 3 }, []); assert.equal(view.shown(), false);
});
test('confetti is paper from the one mesh of small bits, never more than it holds', () => {
  globalThis.document = /** @type {any} */ ({ hidden: false, createElement: () => ({ getContext: () => null }) });
  const scene = new THREE.Scene(), fx = createEffects({ scene, camera: new THREE.PerspectiveCamera(), players: new Map(), view: {}, flashMap: null, now: () => 0, night: () => false, shake() {} });
  const before = scene.children.length; fx.confetti([0, 2, 0], 60, 5); fx.update(0.01); const bits = scene.getObjectByName('bits'); assert.equal(bits.count, 60); fx.confetti([0, 2, 0], 900, 9); fx.update(0.01);
  assert.ok(bits.count <= bits.instanceMatrix.count); assert.equal(scene.children.length, before);
});
