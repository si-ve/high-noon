import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeViewModels } from '../public/js/viewmodel.js';
import { createViewLayer } from '../public/js/viewlayer.js';

const light = { color: new THREE.Color(), groundColor: new THREE.Color() };
function layerWith(weapon) {
  const models = makeViewModels('#c0392b'), layer = createViewLayer(models, null);
  layer.setWeapon(weapon); layer.update(0.016, light);
  return Object.assign(layer, { models });
}

test('twin colts fire from the right gun, then the left one, then the right one again', () => {
  const layer = layerWith('colts');
  const first = layer.shot(), second = layer.shot(), third = layer.shot();
  assert.ok(first.x - second.x > 0.3, `the second shot comes out of the left gun (${first.x} then ${second.x})`);
  assert.ok(Math.abs(third.x - first.x) < 0.01, 'the third is the right gun again');
});
test('only the gun that fired kicks back', () => {
  const layer = layerWith('colts');
  layer.shot(); layer.update(0.016, light);
  const [right, left] = ['first', 'second'].map(n => layer.models.models.colts.getObjectByName(n).position.z);
  assert.ok(right > 0.004 && left === 0, `right gun ${right}, left gun ${left}`);
});
test('a single gun always fires from the same place', () => {
  const layer = layerWith('revolver'), a = layer.shot(), b = layer.shot();
  assert.ok(a.distanceTo(b) < 0.001);
});
