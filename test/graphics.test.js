import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { HAT_NAMES, TEAM_LOOK, builtShapes, freeCowboy, makeCowboy, makeHat, prepareCowboys, walk } from '../public/js/cowboy.js';
import { makeViewModels } from '../public/js/viewmodel.js';
import { animateHorse, makeHorse } from '../public/js/horse.js';
import { bakeStatic, lampsOf, part, shadeBases } from '../public/js/merge.js';
import { groundShadows } from '../public/js/ground.js';
import { HATS, SCARF_COLORS, HEAD_BOTTOM, HEAD_HALF_WIDTH, PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../shared/constants.js';
import { MAP } from '../shared/map.js';

const meshes = root => { const out = []; root.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const triangles = root => meshes(root).reduce((n, m) => n + (m.geometry.index ?? m.geometry.attributes.position).count / 3, 0);
const vertices = mesh => { const p = mesh.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]); };

test('a cowboy is detailed but cheap enough for a full town', () => {
  for (const w of ['revolver', 'rifle', 'shotgun', 'knife', 'dynamite']) {
    const c = makeCowboy('lawmen', 1, 1, w);
    assert.ok(triangles(c) > 1500, `${w}: only ${triangles(c)} triangles, still a box figure`);
    assert.ok(triangles(c) <= 7000, `${w}: ${triangles(c)} triangles`);
    assert.ok(meshes(c).length <= 5, `${w}: ${meshes(c).length} draw calls`);
  }
});
test('what you see of a cowboy is what you can hit', () => {
  const c = makeCowboy('outlaws', 0, 0, 'revolver'), body = vertices(c.getObjectByName('body'));
  for (const [x, y, z] of [...body, ...vertices(c.getObjectByName('legs'))]) {
    const half = y > HEAD_BOTTOM + 0.05 ? HEAD_HALF_WIDTH : PLAYER_HALF_WIDTH + 0.07;     // shoulders and boots may show a little
    assert.ok(Math.abs(x) <= half && Math.abs(z) <= half, `sticks out at ${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`);
    assert.ok(y >= -0.01 && y <= PLAYER_HEIGHT + 0.01, `height ${y}`);
  }
});
test('knees bend when he walks, and he comes to rest when he stops', () => {
  const c = makeCowboy('outlaws'), bones = c.getObjectByName('legs').skeleton.bones;
  const shin = bones.find(b => b.name === 'shin-left'), thigh = bones.find(b => b.name === 'thigh-left');
  let bent = 0, swung = 0, step = 0;
  for (let t = 0; t < 2; t += 0.016) {
    walk(c, true, t); bent = Math.min(bent, shin.rotation.x); swung = Math.max(swung, Math.abs(thigh.rotation.x));
    assert.ok(shin.rotation.x <= 0, 'a knee only bends backwards');
  }
  assert.ok(bent < -0.4, `knee ${bent}`); assert.ok(swung > 0.4, `thigh ${swung}`);
  walk(c, false, 2.016); step = Math.abs(thigh.rotation.x) + Math.abs(shin.rotation.x);
  for (let t = 2.032; t < 3; t += 0.016) walk(c, false, t);
  assert.ok(Math.abs(thigh.rotation.x) + Math.abs(shin.rotation.x) < 0.02, 'standing still');
  assert.ok(step > 0.02, 'he does not snap to attention within one frame');
});
test('a cowboy who leaves frees his skeleton', () => {
  const c = makeCowboy('outlaws'), legs = c.getObjectByName('legs'); let freed = 0;
  legs.skeleton.dispose = () => freed++;
  freeCowboy(c); assert.equal(freed, 1);
  assert.notEqual(makeCowboy('outlaws').getObjectByName('legs').material, c.getObjectByName('body').material, 'skinned and rigid meshes must not share a material');
});
test('your own hands are rounded, within a sensible budget', () => {
  const vm = makeViewModels('#c0392b');
  for (const [id, g] of Object.entries(vm.models)) assert.ok(triangles(g) <= 14000, `${id}: ${triangles(g)}`);
  assert.ok(triangles(vm.models.revolver.getObjectByName('hand-right')) > 1500, 'still box fingers');
});
const seen = root => { const out = []; root.traverseVisible(o => { if (o.isMesh) out.push(o); }); return out; };
const pose = (h, state, seconds = 12) => { const neck = [], tail = []; for (let t = 0; t < seconds; t += 0.05) { animateHorse(h, state, 0.05, t); neck.push(h.userData.neck.rotation.x); tail.push(h.userData.tail.rotation.z); } return { neck, tail }; };
test('a horse stands on the ground, is cheap while it stands and looks alive', () => {
  const h = makeHorse('#7a4a2a');
  assert.ok(seen(h).length <= 3, `${seen(h).length} draw calls`); assert.ok(seen(h).reduce((n, m) => n + triangles(m), 0) <= 14000, `${seen(h).reduce((n, m) => n + triangles(m), 0)}`);
  h.updateMatrixWorld(true);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(h).min.y) < 0.03);
  const { tail } = pose(h, {});
  assert.ok(new Set(tail.map(v => v.toFixed(1))).size > 2, 'the tail swishes');
});
test('a horse left to itself puts its head down to graze now and then, one on the move does not', () => {
  const idle = pose(makeHorse(), { graze: true }, 40).neck;
  assert.ok(Math.min(...idle) < -0.7, `head down ${Math.min(...idle)}`); assert.ok(Math.max(...idle) > -0.15, 'and up again');
  assert.ok(Math.min(...pose(makeHorse(), { graze: true, speed: 8 }, 40).neck) > -0.4);
  assert.ok(Math.min(...pose(makeHorse(), {}, 40).neck) > -0.4, 'a ridden or waiting horse only when asked');
});
test('in the saddle he sits astride and does not walk', () => {
  const c = makeCowboy('outlaws'), bone = name => c.userData.bones.find(b => b.name === name);
  const at = t => { walk(c, true, t, { riding: true }); return [bone('thigh-left'), bone('shin-left'), bone('thigh-right'), bone('shin-right')].map(b => [b.rotation.x, b.rotation.z]); };
  let first; for (let t = 0; t < 1; t += 0.016) first = at(t);
  const later = at(1.21);
  assert.ok(first[0][0] > 0.8 && first[2][0] > 0.8, `thighs forward ${first[0][0]}`);
  assert.ok(first[1][0] < -0.6 && first[3][0] < -0.6, `knees bent ${first[1][0]}`);
  assert.ok(first[0][1] < -0.3 && first[2][1] > 0.3, 'knees out round the horse');
  assert.deepEqual(later.map(v => v.map(n => n.toFixed(2))), first.map(v => v.map(n => n.toFixed(2))));
  for (let t = 1.22; t < 2; t += 0.016) walk(c, false, t);
  assert.ok(Math.abs(bone('thigh-left').rotation.z) < 0.01 && Math.abs(bone('thigh-left').rotation.x) < 0.02, 'off the horse he stands straight again');
});
test('reloading takes the gun down to the belt and brings it back', () => {
  const c = makeCowboy('lawmen', 0, 0, 'rifle'), middle = name => { const m = c.getObjectByName(name); m.updateMatrix(); m.geometry.computeBoundingBox(); return m.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrix).y; };
  walk(c, false, 0); const held = middle('held'), arms = middle('arms');
  walk(c, false, 0.02, { reloading: 0.5 }); assert.ok(middle('held') < held - 0.1 && middle('arms') < arms - 0.05, `${held} to ${middle('held')}`);
  walk(c, false, 0.1); assert.ok(Math.abs(middle('held') - held) < 0.01 && Math.abs(middle('arms') - arms) < 0.01);
});
test('lamps glow, the faintly glowing water does not', () => {
  const root = new THREE.Group(), lit = (opts, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ emissive: '#ffb23c', ...opts })); m.position.set(x, 2, 0); root.add(m); };
  lit({}, 3); lit({ transparent: true, opacity: 0.8 }, 9); root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial()));
  const lamps = lampsOf(root);
  assert.equal(lamps.length, 1); assert.deepEqual(lamps[0].at.toArray(), [3, 2, 0]);
});
test('walls get darker towards the ground', () => {
  const g = new THREE.Group(); g.add(part(new THREE.BoxGeometry(4, 3, 1), '#808080', 0, 1.5, 0));
  const geo = bakeStatic(g).children[0].geometry, before = geo.attributes.color.getX(0);
  shadeBases(geo, 0.7);
  const p = geo.attributes.position, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) assert.ok(Math.abs(c.getX(i) - before * (p.getY(i) < 0.05 ? 0.7 : 1)) < 1e-6);
});
test('everything that stands on the ground throws a soft shadow around its foot', () => {
  const shadows = groundShadows(MAP), standing = MAP.boxes.filter(b => b.min[1] <= 0.05);
  assert.equal(shadows.length, standing.length);
  assert.ok(shadows.length > 20 && shadows.length < MAP.boxes.length + 1);
  for (const [i, s] of shadows.entries()) assert.deepEqual([s.x0, s.z0, s.x1, s.z1], [standing[i].min[0], standing[i].min[2], standing[i].max[0], standing[i].max[2]]);
});
test('every look is built before the match, so nobody new costs a frame', () => {
  prepareCowboys();
  const built = builtShapes();
  for (const team of ['outlaws', 'lawmen']) for (let hat = 0; hat < HATS; hat++) for (let scarf = 0; scarf < SCARF_COLORS.length; scarf++)
    for (const w of ['revolver', 'rifle', 'shotgun', 'knife', 'dynamite', 'gatling']) makeCowboy(team, hat, scarf, w);
  assert.equal(builtShapes(), built);
});
test('every hat has a name, sits on the head, shows the colour of the side, and no two look alike', () => {
  assert.equal(HAT_NAMES.length, HATS); assert.ok(HATS >= 6 && SCARF_COLORS.length >= 8); assert.equal(new Set(SCARF_COLORS).size, SCARF_COLORS.length); const sizes = new Set();
  for (let i = 0; i < HATS; i++) {
    const g = makeHat('outlaws', i).geometry, band = new THREE.Color(TEAM_LOOK.outlaws.band), c = g.attributes.color; g.computeBoundingBox(); const { min, max } = g.boundingBox;
    assert.ok(min.y > 1.4 && max.y < 2.2, `${HAT_NAMES[i]}: ${min.y} to ${max.y}`); let shown = 0; for (let k = 0; k < c.count; k++) if (Math.abs(c.getX(k) - band.r) + Math.abs(c.getY(k) - band.g) + Math.abs(c.getZ(k) - band.b) < 0.02) shown++;
    assert.ok(shown > 10, `${HAT_NAMES[i]} has no band`); sizes.add([min.x, max.y, max.z].map(n => n.toFixed(2)).join());
  }
  assert.equal(sizes.size, HATS);
});
test('the reins stay in the saddle whatever the neck does', () => {
  for (const [name, how] of [['standing', {}], ['grazing', { graze: true }], ['ducking under the rider\'s aim', { duck: 1 }], ['galloping', { speed: 9 }]]) {
    const horse = makeHorse();
    for (let i = 0; i < 60; i++) animateHorse(horse, { speed: 0, ...how }, 0.1, Math.PI / 2 / 0.35);
    horse.updateMatrixWorld(true);
    horse.position.set(0, 0, 0);
    let nearest = Infinity;
    const horn = new THREE.Vector3(0.05, 1.68, -0.24), at = new THREE.Vector3(), rig = horse.userData.rig;
    horn.applyMatrix4(rig.matrixWorld);                        // the saddle moves with the gait, and so must the rein
    horse.traverseVisible(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) nearest = Math.min(nearest, at.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).distanceTo(horn));
    });
    assert.ok(nearest < 0.013, `${name}: the reins end ${(nearest * 100).toFixed(0)} cm from the saddle horn`);
  }
});
