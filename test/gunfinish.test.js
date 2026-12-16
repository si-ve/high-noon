import { test } from 'node:test'; import assert from 'node:assert/strict';

// The painted finishes on the guns (wood grain, bluing, engraving): fetched only for the pretty settings, and only
// switched on once the picture is there, so a missing or slow picture leaves the plain vertex colours.
const requests = [], arrive = [];
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({}) }) };
globalThis.Image = class { set src(v) { requests.push(v); this.naturalWidth = 384; this.naturalHeight = 384; arrive.push(() => this.onload()); } };
const { makeViewModels } = await import('../public/js/viewmodel.js');

const meshes = g => { const out = []; g.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
const gunMaterials = models => [...new Set(meshes(models.models.revolver).filter(m => m.geometry.attributes.finish).map(m => m.material))];

test('the metal and the wood of a gun say which painted finish each part takes; the hands take none', () => {
  const models = makeViewModels('#445566');
  const finishes = new Set();
  for (const m of meshes(models.models.revolver)) {
    const f = m.geometry.attributes.finish;
    if (m.material.isMeshPhongMaterial) assert.ok(f, 'every gun mesh has finishes');
    else assert.equal(f, undefined, 'skin and sleeve stay plain');
    if (f) for (const v of f.array) finishes.add(v);
  }
  assert.ok(finishes.has(1), 'the walnut grip');
  assert.ok(finishes.has(4), 'the case-hardened frame');
  assert.ok(finishes.has(3), 'the blued barrel');
  assert.ok([...finishes].every(v => Number.isInteger(v) && v >= 0 && v <= 9));
});

test('on the low setting the picture is never fetched and the guns stay as they were', () => {
  const models = makeViewModels('#445566');
  models.tick(); models.setFinish(false); models.tick();
  assert.equal(requests.length, 0);
  for (const m of gunMaterials(models)) assert.equal(m.defines?.GUN_FINISH, undefined);
});

test('on the pretty settings the picture is fetched once, and the finish goes on only when it has arrived', () => {
  const models = makeViewModels('#445566');
  const materials = gunMaterials(models);
  assert.ok(materials.length >= 2, 'metal and timber');
  models.setFinish(true); models.tick(); models.tick();
  assert.deepEqual(requests, ['art/gun-finishes.webp']);
  for (const m of materials) assert.equal(m.defines?.GUN_FINISH, undefined, 'the 2 px stand-in is not multiplied onto the guns');
  const versions = materials.map(m => m.version);
  arrive.shift()(); models.tick();
  materials.forEach((m, i) => { assert.equal(m.defines.GUN_FINISH, ''); assert.ok(m.version > versions[i], 'recompiled'); });
  models.setFinish(false); models.tick();
  for (const m of materials) assert.equal(m.defines.GUN_FINISH, undefined, 'switched off again on the low setting');
  models.setFinish(true); models.tick();
  for (const m of materials) assert.equal(m.defines.GUN_FINISH, '');
  assert.equal(requests.length, 1, 'still the one picture');
});

test('the shader takes the finish from the picture by the part it belongs to', () => {
  const models = makeViewModels('#445566');
  const [m] = gunMaterials(models);
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <uv_vertex>\n', fragmentShader: '#include <common>\n#include <color_fragment>\n' };
  m.onBeforeCompile(shader);
  assert.ok(shader.uniforms.finishMap);
  assert.match(shader.vertexShader, /attribute float finish/);
  assert.match(shader.fragmentShader, /#ifdef GUN_FINISH/);
  assert.match(shader.fragmentShader, /diffuseColor\.rgb \*=/);
});
