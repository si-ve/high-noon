import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeViewModels } from '../public/js/viewmodel.js';
import { WEAPONS } from '../shared/weapons.js';

const vm = makeViewModels('#c0392b');
const has = (id, name) => !!vm.models[id].getObjectByName(name);
const meshes = root => { const out = []; root.traverse(o => { if (o.isMesh) out.push(o); }); return out; };

test('every weapon is held in a hand, long guns in two', () => {
  for (const id of ['revolver', 'rifle', 'shotgun', 'knife', 'dynamite', 'bottle']) assert.ok(has(id, 'hand-right'), `${id} has no hand`);
  for (const id of ['rifle', 'shotgun']) assert.equal(vm.models[id].getObjectByName('hand-left').visible, true, id);
  assert.equal(vm.models.revolver.getObjectByName('hand-left').visible, false, 'the other hand only comes to reload');
});
test('the guns have the parts that move', () => {
  for (const [id, parts] of [['revolver', ['cylinder', 'hammer']], ['rifle', ['lever']], ['shotgun', ['barrels', 'shells']], ['knife', ['blade']], ['dynamite', ['fuse', 'spark']]])
    for (const p of parts) assert.ok(has(id, p), `${id} has no ${p}`);
});
test('each weapon costs only a handful of draw calls and only one is shown', () => {
  for (const [id, g] of Object.entries(vm.models)) assert.ok(meshes(g).length <= 14, `${id}: ${meshes(g).length} meshes`);
  assert.ok(Object.values(vm.models).every(g => !g.visible));
});
test('the sleeves take the team colour', () => {
  vm.setSleeve('#3b7bd8');
  const sleeve = meshes(vm.models.revolver).find(m => m.userData.sleeve);
  assert.equal('#' + sleeve.material.color.getHexString(), '#3b7bd8');
});
test('the muzzle sits at the front end of each gun', () => {
  for (const id of ['revolver', 'rifle', 'shotgun', 'walker', 'colts', 'sawedoff', 'carbine', 'evans', 'buffalo']) {
    vm.models[id].updateMatrixWorld(true);
    const front = new THREE.Box3().setFromObject(vm.models[id]).min.z;
    assert.ok(Math.abs(vm.muzzle[id][2] - front) < 0.08, `${id}: muzzle ${vm.muzzle[id][2]} front ${front}`);
  }
});
test('every weapon there is can be seen in your own hand', () => {
  for (const id of Object.keys(WEAPONS)) assert.ok(vm.models[id] && has(id, 'hand-right'), id);
  for (const id of ['carbine', 'evans', 'buffalo', 'bow']) assert.equal(vm.models[id].getObjectByName('hand-left').visible, true, id);
  assert.ok(has('colts', 'hand-second'), 'a gun in each hand');
});
