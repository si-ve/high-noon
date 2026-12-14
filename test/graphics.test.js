import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { builtShapes, freeCowboy, makeCowboy, prepareCowboys, walk } from '../public/js/cowboy.js';
import { makeViewModels } from '../public/js/viewmodel.js';
import { animateHorse, makeHorse } from '../public/js/horse.js';
import { bakeStatic, part, shadeBases } from '../public/js/merge.js';
import { groundShadows } from '../public/js/ground.js';
import { HEAD_BOTTOM, HEAD_HALF_WIDTH, PLAYER_HALF_WIDTH, PLAYER_HEIGHT } from '../shared/constants.js';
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
test('a horse stands on the ground, costs three draw calls and moves its head and tail', () => {
  const h = makeHorse('#6e4023');
  assert.ok(meshes(h).length <= 3); assert.ok(triangles(h) <= 6000, `${triangles(h)}`);
  h.updateMatrixWorld(true);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(h).min.y) < 0.03);
  const neck = h.getObjectByName('neck'), tail = h.getObjectByName('tail'), poses = new Set();
  for (let t = 0; t < 10; t += 0.5) { animateHorse(h, t); poses.add(`${neck.rotation.x.toFixed(2)} ${tail.rotation.z.toFixed(2)}`); }
  assert.ok(poses.size > 5);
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
  for (const team of ['outlaws', 'lawmen']) for (let hat = 0; hat < 3; hat++) for (let scarf = 0; scarf < 5; scarf++)
    for (const w of ['revolver', 'rifle', 'shotgun', 'knife', 'dynamite', 'gatling']) makeCowboy(team, hat, scarf, w);
  assert.equal(builtShapes(), built);
});
