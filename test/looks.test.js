// What the graphics review of 2026-12-24 found (docs/graphics-review.md, L1 to L13), measured, so that it stays repaired.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { distance, looseOnMap, looseParts, piecesOf, pointPiece, surfaceGap } from '../tools/coherence.js';
import { HAT_NAMES, TEAM_LOOK, gripsOf, makeCowboy, makeHat, walk } from '../public/js/cowboy.js';
import { animateHorse, makeHorse } from '../public/js/horse.js';
import { buildGatling, buildTrain } from '../public/js/frontier.js';
import { bundle } from '../public/js/props.js';
import { buildDecor } from '../public/js/decor.js';
import { buildMineDecor } from '../public/js/decor-mine.js';
import { buildCreekDecor } from '../public/js/decor-creek.js';
import { buildMissionDecor } from '../public/js/decor-mission.js';
import { makeViewModels } from '../public/js/viewmodel.js';
import { HORSE_SEAT } from '../shared/constants.js';
import { MAPS } from '../shared/maps.js';
import { WEAPONS } from '../shared/weapons.js';

const pen = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : pen(), set: () => true, apply: () => pen() });
globalThis.document = /** @type {any} */ ({ createElement: () => ({ getContext: () => pen(), width: 0, height: 0 }) });       // signs are painted on a canvas

const LONG = Object.keys(WEAPONS).filter(id => WEAPONS[id].slot === 1), PISTOLS = ['revolver', 'walker', 'sawedoff', 'colts'], ALL = Object.keys(WEAPONS);
const named = (model, name) => piecesOf(model.getObjectByName(name));
const points = pieces => pieces.flatMap(p => p.tris.flatMap(t => [t.a, t.b, t.c]));
const biggest = pieces => pieces.slice().sort((a, b) => b.box.getSize(new THREE.Vector3()).length() - a.box.getSize(new THREE.Vector3()).length())[0];
const touching = (these, those) => these.some(a => those.some(b => a.box.clone().expandByScalar(0.005).intersectsBox(b.box) && distance(a, b) === 0));
const cm = m => `${(m * 100).toFixed(1)} cm`;
const settled = (model, state, moving = false) => { for (let i = 0; i < 60; i++) walk(model, moving, 1 + i / 30, state); return model; };

// ---- L1 and L12: hats ----
test('a hat sits on the skull all round, with no sky between them, and leaves the eyebrows free', () => {
  const head = named(makeCowboy('outlaws'), 'body').filter(p => p.box.min.y > 1.42);
  HAT_NAMES.forEach((name, i) => {
    const all = points([biggest(piecesOf(makeHat('outlaws', i)).filter(p => p.box.max.y > 1.85))]), rim = Math.min(...all.map(v => v.y));
    for (let k = 0; k < 16; k++) {
      const mine = all.filter(v => v.y < rim + 0.012 && Math.abs(Math.atan2(Math.sin(Math.atan2(v.x, v.z) - k * Math.PI / 8), Math.cos(Math.atan2(v.x, v.z) - k * Math.PI / 8))) < 0.25), edge = mine.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
      const gap = Math.min(...head.map(p => distance(pointPiece(edge.toArray()), p)));
      assert.ok(gap < 0.002, `${name}: ${cm(gap)} of air at ${Math.round(k * 22.5)} degrees`);
    }
    const front = all.filter(v => v.z < -0.1 && Math.abs(v.x) < 0.08 && v.z > -0.16);
    assert.ok(Math.min(...front.map(v => v.y)) > 1.678, `${name} covers the eyebrows`);
  });
});
test('the band goes round the outside of every hat, all the way', () => {
  const band = new THREE.Color(TEAM_LOOK.outlaws.band), eye = new THREE.Raycaster();
  HAT_NAMES.forEach((name, i) => {
    const hat = makeHat('outlaws', i), p = hat.geometry.attributes.position, c = hat.geometry.attributes.color, mine = k => Math.abs(c.getX(k) - band.r) + Math.abs(c.getY(k) - band.g) + Math.abs(c.getZ(k) - band.b) < 0.02;
    const ys = Array.from({ length: p.count }, (_, k) => k).filter(mine).map(k => p.getY(k)), y = (Math.min(...ys) + Math.max(...ys)) / 2;
    for (let k = 0; k < 24; k++) {
      const a = k * Math.PI / 12 + 0.05, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      if (name === 'Coonskin' && out.z > 0.85) continue;                                     // there the tail hangs over it
      eye.set(out.clone().multiplyScalar(0.24).setY(y), out.clone().negate());
      const hit = eye.intersectObject(hat)[0]; assert.ok(hit && mine(hit.face.a), `${name}: the crown covers the band at ${k * 15} degrees`);
    }
  });
});

// ---- L2, L7, L8, L9, L10: what the others hold, and how ----
test('a long gun is held beside the body: it goes neither through the chest nor through the arm above it', () => {
  for (const id of LONG) {
    const c = makeCowboy('outlaws', 0, 0, id), held = named(c, 'held');
    for (const p of named(c, 'body')) for (const h of held) assert.ok(!h.box.intersectsBox(p.box) || distance(h, p) > 0, `${id} goes through the body at ${p.box.getCenter(new THREE.Vector3()).toArray().map(v => v.toFixed(2))}`);
  }
});
test('everybody has hands: a palm and five fingers round everything they hold', () => {
  for (const id of ALL) {
    const c = makeCowboy('outlaws', 0, 0, id), held = named(c, 'held'), arms = named(c, 'arms'), grips = gripsOf(id);
    assert.equal(grips.length, WEAPONS[id].slot === 1 || id === 'colts' || id === 'bow' ? 2 : 1, `${id}: hands on it`);
    for (const { side, at, reach } of grips) {
      const near = arms.filter(p => p.box.distanceToPoint(new THREE.Vector3(...at)) < reach + 0.03 && p.box.getSize(new THREE.Vector3()).length() < 0.16);
      assert.ok(near.length >= 6, `${id}, ${side} hand: ${near.length} parts`);
      const on = near.filter(p => surfaceGap([p], held) < 0.006).length; assert.ok(on >= 4, `${id}, ${side} hand: only ${on} of its parts touch it`);
    }
  }
  const free = named(makeCowboy('outlaws'), 'arms').filter(p => p.box.max.x < -0.25 && p.box.max.y < 0.95 && p.box.getSize(new THREE.Vector3()).length() < 0.16);
  assert.ok(free.length >= 6, `the free hand has ${free.length} parts`);
});
test('nothing on a weapon hovers, whoever holds it', () => {
  for (const id of ALL) for (const l of looseParts(named(makeCowboy('outlaws', 0, 0, id), 'held'))) if (!(id === 'colts' && l.pieces > 4)) assert.fail(`${id}: ${cm(l.gap)} from the rest at ${l.at.map(v => v.toFixed(2))}`);
});
test('the grip of a pistol leans back towards the hand', () => {
  for (const id of PISTOLS) {
    const all = points(named(makeCowboy('outlaws', 0, 0, id), 'held')).filter(v => v.x > 0), low = Math.min(...all.map(v => v.y)), mean = list => list.reduce((s, v) => s + v.z, 0) / list.length;
    const butt = mean(all.filter(v => v.y < low + 0.03)), throat = mean(all.filter(v => v.y > low + 0.09 && v.y < 1.2 && v.z > -0.33));
    assert.ok(butt > throat + 0.015, `${id}: butt at ${butt.toFixed(3)}, top of the grip at ${throat.toFixed(3)}`);
  }
});
test('a rifle stock drops towards the shoulder, wrist and all', () => {
  for (const id of LONG) {
    const all = points(named(makeCowboy('outlaws', 0, 0, id), 'held')), back = Math.max(...all.map(v => v.z)), butt = Math.max(...all.filter(v => v.z > back - 0.06).map(v => v.y)), comb = Math.max(...all.filter(v => Math.abs(v.z - back + 0.27) < 0.04 && v.y < 1.24).map(v => v.y));
    assert.ok(butt < comb - 0.015, `${id}: the comb goes from ${comb.toFixed(3)} to ${butt.toFixed(3)}`);
  }
});
test('the bow is drawn: the string runs from both tips to the fingers that hold it', () => {
  const c = makeCowboy('outlaws', 0, 0, 'bow'), held = named(c, 'held'), [nock] = gripsOf('bow').filter(g => g.side === 'right');
  const strings = held.filter(p => { const s = p.box.getSize(new THREE.Vector3()); return s.y > 0.2 && s.x < 0.012 && Math.abs(p.box.max.z - nock.at[2]) < 0.02; });
  const all = strings.reduce((b, s) => b.union(s.box), new THREE.Box3()); assert.ok(all.max.y > nock.at[1] + 0.25 && all.min.y < nock.at[1] - 0.25, 'an upper and a lower half');
  assert.ok(all.max.z - all.min.z > 0.15, `drawn ${cm(all.max.z - all.min.z)}`); assert.ok(touching(strings, named(c, 'arms')), 'the fingers have it');
  assert.ok(touching(strings, held.filter(p => !strings.includes(p) && p.box.max.y > 1.5)) && touching(strings, held.filter(p => !strings.includes(p) && p.box.min.y < 0.92)), 'and it ends at the tips');
});
test('the knife has one blade from the guard to the point', () => {
  const held = named(makeCowboy('outlaws', 0, 0, 'knife'), 'held'), tip = held.reduce((a, b) => (a.box.min.z < b.box.min.z ? a : b));
  assert.ok(tip.box.max.z > -0.43, `the piece with the point ends at ${tip.box.max.z.toFixed(2)}`);
});
test('a pistol is either in the holster or in the hand', () => {
  const holstered = id => named(makeCowboy('outlaws', 0, 0, id), 'body').filter(p => p.box.min.x > 0.2 && p.box.max.y > 0.88 && p.box.max.y < 1).length > 0;
  for (const id of ALL) assert.equal(holstered(id), !PISTOLS.includes(id), id);
  const c = makeCowboy('outlaws', 0, 0, 'rifle'); assert.ok(c.children.length); let meshes = 0; c.traverse(o => { if (/** @type {any} */ (o).isMesh) meshes++; }); assert.ok(meshes <= 5, `${meshes} draw calls`);
});

// ---- L3 and L4: postures ----
test('crouching, the soles stay flat on the ground, also on the move', () => {
  for (const moving of [false, true]) {
    const c = makeCowboy('outlaws'); let low = Infinity, high = -Infinity;
    for (let i = 0; i < 90; i++) { walk(c, moving, 1 + i / 30, { low: true }); if (i < 50) continue; const sole = Math.min(...named(c, 'legs').map(p => p.box.min.y)); low = Math.min(low, sole); high = Math.max(high, sole); }
    assert.ok(low > -0.006 && high < 0.02, `${moving ? 'moving' : 'still'}: the lower sole is between ${cm(low)} and ${cm(high)}`);
  }
});
test('going down on the haunches and coming up again, no boot dips into the ground', () => {
  const c = makeCowboy('outlaws'); let low = Infinity;
  for (let i = 0; i < 60; i++) { walk(c, false, 1 + i / 60, { low: i < 30 }); low = Math.min(low, ...named(c, 'legs').map(p => p.box.min.y)); }
  assert.ok(low > -0.012, cm(low));
});
test('while reloading the arms stay on the shoulders and the gun goes down', () => {
  for (const id of ['rifle', 'revolver']) {
    const c = makeCowboy('lawmen', 0, 0, id), muzzle = () => points(named(c, 'held')).reduce((a, b) => (a.z < b.z ? a : b)), before = muzzle(); walk(c, false, 1, { reloading: 0.5 });
    const arms = c.getObjectByName('arms'); arms.updateMatrix();
    for (const x of [-0.27, 0.27]) { const moved = new THREE.Vector3(x, 1.37, 0).applyMatrix4(arms.matrix).distanceTo(new THREE.Vector3(x, 1.37, 0)); assert.ok(moved < 0.015, `${id}: a shoulder moves ${cm(moved)}`); }
    assert.ok(muzzle().y < before.y - 0.15, `${id}: the muzzle goes from ${before.y.toFixed(2)} to ${muzzle().y.toFixed(2)}`);
  }
});

// ---- L6 and L7: the horse and its rider ----
const run = (horse, state, each) => { for (let i = 0; i < 60; i++) { animateHorse(horse, state, 1 / 30, 10 + i / 30); if (i > 40 && i % 3 === 0) each(i); } };
test('the tail streams out behind the horse, at a gallop and in a jump', () => {
  for (const state of [{ speed: 9 }, { speed: 9, airborne: true, climb: 2 }]) {
    const h = makeHorse(); run(h, state, () => {
      const tail = piecesOf(h.userData.tail), body = Math.max(...piecesOf(h.userData.body).map(p => p.box.max.z)), tip = tail.reduce((a, b) => (a.box.max.z > b.box.max.z ? a : b));
      assert.ok(tip.box.max.z > body + 0.15, `the tail reaches ${cm(tip.box.max.z - body)} past the rump`);
    });
  }
});
test('a rider stands in the stirrups, and the gun passes beside the neck', () => {
  for (const speed of [0, 8]) {
    const h = makeHorse(), c = makeCowboy('outlaws', 0, 0, 'carbine'); c.position.y = HORSE_SEAT; settled(c, { riding: true }, speed > 0);
    const legs = named(c, 'legs').filter(p => p.box.max.y < 1.35); let t = 0;
    run(h, { speed, ridden: true }, () => {
      walk(c, speed > 0, 3 + t++ / 10, { riding: true }); c.position.y = HORSE_SEAT + h.userData.rig.position.y;                      // he goes up and down with the saddle (renderer.js)
      if (speed === 0) for (const side of [-1, 1]) {
        const ring = piecesOf(h.userData.stand).filter(p => { const s = p.box.getSize(new THREE.Vector3()), at = p.box.getCenter(new THREE.Vector3()); return at.x * side > 0.3 && s.z < 0.06 && s.x > 0.1 && at.y < 1.3; });
        assert.equal(ring.length, 1, 'one stirrup'); assert.ok(touching(ring, legs.filter(p => p.box.getCenter(new THREE.Vector3()).x * side > 0)), 'with a boot in it');
      }
      const gun = named(c, 'held'), neck = piecesOf(h.userData.neck);
      assert.ok(!touching(gun, neck), `at ${speed} m/s the gun goes through the neck`);
    });
  }
});

// ---- L11 and L12: props ----
test('models hang together: the star on the vest, the Gatling, the train, the planted dynamite with a fuse under its spark', () => {
  for (const team of ['outlaws', 'lawmen']) assert.deepEqual(looseParts(named(makeCowboy(team), 'body')).map(l => cm(l.gap)), [], team);
  for (const [name, model] of /** @type {[string, any][]} */ ([['gatling', buildGatling()], ['train', buildTrain({ halfWidth: 1.4, height: 3.2, length: 44 })], ['dynamite', bundle()]]))
    assert.deepEqual(looseParts(piecesOf(model)).map(l => `${cm(l.gap)} at ${l.at.map(v => v.toFixed(2))}`), [], name);
});
test('behind the Gatling both hands are on its handles', () => {
  const gun = buildGatling(); gun.position.set(0, 0.95, -1.05);                     // where frontierview.js puts it in front of the gunner
  const c = makeCowboy('outlaws', 0, 0, 'gatling'), arms = named(c, 'arms'), parts = piecesOf(gun);
  for (const side of [-1, 1]) assert.ok(touching(arms.filter(p => p.box.getCenter(new THREE.Vector3()).x * side > 0.02), parts), side < 0 ? 'left' : 'right');
});

// ---- L5, L11, L12: the maps ----
const DECOR = { mine: buildMineDecor, creek: buildCreekDecor, mission: buildMissionDecor };
for (const id of Object.keys(MAPS)) test(`${id}: nothing hangs or stands in the air, no lantern, no flame, no beam`, () => {
  const loose = looseOnMap(MAPS[id], (DECOR[id] ?? buildDecor)(MAPS[id])).inside.filter(l => l.gap > 0.065 && l.at[1] < 9);        // signs hang up to 6 cm in front of their wall
  assert.deepEqual(loose.map(l => `${cm(l.gap)} at ${l.at.map(v => v.toFixed(1))}`), []);
});
test('San Perdido: plants stand in their pots and every candle flame on a candle', () => {
  const loose = looseOnMap(MAPS.mission, buildMissionDecor(MAPS.mission)).inside.filter(l => l.at[1] < 1.8 && l.gap > 0.01);
  assert.deepEqual(loose.map(l => `${cm(l.gap)} at ${l.at.map(v => v.toFixed(1))}`), []);
});

// ---- L8 and L13: your own hands ----
test('your own bow is drawn too: the string bends to your fingers, and is straight again while you fetch an arrow', () => {
  const bow = makeViewModels('#c0392b').models.bow, drawn = bow.getObjectByName('string'), rest = bow.getObjectByName('string-rest');
  assert.ok(drawn && rest); const box = new THREE.Box3().setFromObject(drawn), flat = new THREE.Box3().setFromObject(rest);
  assert.ok(box.max.z - box.min.z > 0.06, `drawn ${cm(box.max.z - box.min.z)}`); assert.ok(flat.max.z - flat.min.z < 0.01);
  assert.ok(touching(piecesOf(drawn), piecesOf(bow.getObjectByName('hand-left'))), 'the fingers have it');
});
test('your sleeves reach nearly to the wrists on every long gun, on both arms', () => {
  const vm = makeViewModels('#c0392b');
  for (const id of LONG) for (const name of ['hand-right', 'hand-left']) {
    const sleeve = vm.models[id].getObjectByName(name).children.find(m => m.userData.sleeve), wrist = new THREE.Vector3(...sleeve.userData.wrist), p = sleeve.geometry.attributes.position, at = new THREE.Vector3(); let bare = Infinity;
    for (let i = 0; i < p.count; i++) bare = Math.min(bare, at.fromBufferAttribute(p, i).distanceTo(wrist));
    assert.ok(bare < 0.1, `${id}, ${name}: ${cm(bare)} of bare arm`);
  }
});
