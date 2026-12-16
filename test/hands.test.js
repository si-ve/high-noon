import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeViewModels } from '../public/js/viewmodel.js';
import { createGunAnim } from '../public/js/gunanim.js';
import { depth, inside, span, spanAll } from '../public/js/hold.js';
import { loft } from '../public/js/shapes.js';
import { bakeParts } from '../public/js/merge.js';

// The hands hold the guns instead of being inside them. Each hand says what it holds (userData.avoid: the grip, the
// stock, the fore-end... as the gun is built from them, in the hand's own group); no part of the hand may be inside
// those, and some part must touch them.
const vm = makeViewModels('#c0392b');
const TOUCH = 0.012, SLACK = 0.004;          // how close counts as holding; how far a rounded edge may go into a finger

function handsOf(id) {
  const out = [];
  vm.models[id].traverse(o => { if (/^hand-/.test(o.name) && o.visible && o.userData.avoid) out.push(o); });
  return out;
}
// Every corner of the hand's skin (fingers, thumb, palm, wrist: each corner once), in the coordinates of the group it
// hangs in (as the solids are).
const corners = new WeakMap();
function skinPoints(hand) {
  hand.updateMatrix();
  const skin = hand.children.find(m => m.isMesh && !m.userData.sleeve), p = skin.geometry.attributes.position;
  if (!corners.has(skin)) {
    const seen = new Map();
    for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`; if (!seen.has(k)) seen.set(k, new THREE.Vector3().fromBufferAttribute(p, i)); }
    corners.set(skin, [...seen.values()]);
  }
  return corners.get(skin).map(v => v.clone().applyMatrix4(hand.matrix));
}
// A solid on a part that moves (on: 'lever', 'barrels') is given where that part rests: a point is taken back from
// where the part is now to where it rests before it is measured.
const rest = new Map();
for (const g of Object.values(vm.models)) g.traverse(o => { o.updateMatrix(); rest.set(o, o.matrix.clone()); });
// A plate's box, 2 cm larger all round: a point outside it is too far out to matter (and to be worth measuring).
const NEAR = 0.02, boxes = new WeakMap();
function far(solid, q) {
  if (!solid.outline) return false;
  if (!boxes.has(solid)) {
    const zs = solid.outline.flatMap(c => c.length === 2 ? [c[0]] : [c[0], c[2]]), ys = solid.outline.flatMap(c => c.length === 2 ? [c[1]] : [c[1], c[3]]);
    boxes.set(solid, { z: [Math.min(...zs) - NEAR, Math.max(...zs) + NEAR], y: [Math.min(...ys) - NEAR, Math.max(...ys) + NEAR], x: solid.width / 2 + NEAR });
  }
  const b = boxes.get(solid);
  return q.z < b.z[0] || q.z > b.z[1] || q.y < b.y[0] || q.y > b.y[1] || Math.abs(q.x - (solid.x ?? 0)) > b.x;
}
function deepest(model, hand) {
  let worst = -Infinity, closest = -Infinity, where = null;
  const back = new Map(), q = new THREE.Vector3();
  for (const solid of hand.userData.avoid) if (solid.on && !back.has(solid.on)) {
    const part = model.getObjectByName(solid.on); part.updateMatrix();
    back.set(solid.on, rest.get(part).clone().multiply(part.matrix.clone().invert()));
  }
  for (const p of skinPoints(hand)) for (const solid of hand.userData.avoid) {
    q.copy(p); if (solid.on) q.applyMatrix4(back.get(solid.on));
    const d = far(solid, q) ? -NEAR : depth(solid, [q.x, q.y, q.z]);
    if (d > worst) { worst = d; where = [p.x, p.y, p.z]; }
    closest = Math.max(closest, d);
  }
  return { worst, closest, where };
}

test('the outline geometry: spans across a grip, inside, and how deep a point is', () => {
  const square = [[0, 0], [1, 0], [1, 1], [0, 1]];
  assert.deepEqual(span(square, 'y', 0.5), [0, 1]);
  assert.deepEqual(span(square, 'z', 0.25), [0, 1]);
  assert.equal(span(square, 'y', 2), null);
  assert.deepEqual(spanAll([{ outline: square, width: 0.1 }, { outline: [[-1, 0], [0.5, 0], [0.5, 1]], width: 0.3 }], 'y', 0.5), { range: [-0.25, 1], width: 0.3 });
  assert.ok(inside(square, 0.5, 0.5)); assert.ok(!inside(square, 1.5, 0.5));
  const plate = { outline: square, width: 0.2 };
  assert.ok(Math.abs(depth(plate, [0, 0.5, 0.5]) - 0.1) < 1e-9, 'the middle of the plate is half its thickness in');
  assert.ok(Math.abs(depth(plate, [0.3, 0.5, 0.5]) + 0.2) < 1e-9, 'beside it');
  assert.ok(Math.abs(depth(plate, [0, 0.5, 1.5]) + 0.5) < 1e-9, 'in front of it');
  assert.ok(Math.abs(depth({ bar: { y: 0, r: 0.1, z: [-1, 1] } }, [0, 0.05, 0]) - 0.05) < 1e-9);
  assert.ok(Math.abs(depth({ post: { x: 0, z: 0, r: 0.1, y: [-1, 1] } }, [0.3, 0, 0]) + 0.2) < 1e-9);
  assert.ok(Math.abs(depth({ ball: { at: [0, 0, 0], r: 0.1 } }, [0, 0, 0.05]) - 0.05) < 1e-9);
  // a curve counts by its shape, not by the straight line to its end (which would give z = 0.5 at this height)
  const curved = [[0, 0], [0, 1, 1, 1], [1, 0]];
  assert.ok(Math.abs(span(curved, 'y', 0.5)[0] - (1 - Math.SQRT1_2) ** 2) < 0.01);
});

test('a finger is one closed, smooth form, its faces outwards, its shading kept when baked', () => {
  const finger = loft([[0, 0, 0], [0, 0, -0.03], [0, -0.02, -0.05], [0, -0.04, -0.05]], { size: u => [0.012 - 0.002 * u, 0.013 - 0.002 * u], toward: p => [0, -0.03, -0.03], skin: '#d9a27a', crease: '#a46c4a', nail: '#efc6aa' });
  const g = finger.geometry, index = g.index.array, pos = g.attributes.position, edges = new Map();
  for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = index[i + k], b = index[i + (k + 1) % 3], key = Math.min(a, b) + ',' + Math.max(a, b);
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  assert.ok([...edges.values()].every(n => n === 2), 'closed: every edge between two faces');
  let volume = 0; const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < index.length; i += 3) { a.fromBufferAttribute(pos, index[i]); b.fromBufferAttribute(pos, index[i + 1]); c.fromBufferAttribute(pos, index[i + 2]); volume += a.dot(b.clone().cross(c)) / 6; }
  assert.ok(volume > 0, 'faces outwards');
  const baked = bakeParts([finger]), col = baked.attributes.color, tones = new Set();
  for (let i = 0; i < col.count; i++) tones.add(col.getX(i).toFixed(3));
  assert.ok(tones.size > 5, 'darker between fingers and in the creases, a lighter nail');
});

const HELD = ['revolver', 'walker', 'colts', 'sawedoff', 'rifle', 'carbine', 'evans', 'buffalo', 'shotgun', 'knife', 'dynamite', 'bottle', 'firebottle', 'smokepot'];
test('every hand that holds something says what it holds', () => {
  for (const id of HELD) {
    const hands = handsOf(id);
    assert.ok(hands.length >= 1, `${id}: no hand with something to hold`);
    for (const h of hands) assert.ok(h.userData.avoid.length, `${id} ${h.name}`);
  }
  for (const id of ['rifle', 'carbine', 'evans', 'buffalo', 'shotgun']) assert.equal(handsOf(id).length, 2, `${id}: both hands on the gun`);
  assert.equal(handsOf('colts').length, 2, 'a hand round each Colt');
});

test('no finger, thumb or palm is inside the gun, and every hand touches what it holds', () => {
  const problems = [];
  for (const id of HELD) for (const hand of handsOf(id)) {
    const { worst, closest, where } = deepest(vm.models[id], hand);
    if (worst > SLACK) problems.push(`${id} ${hand.name}: ${(worst * 1000).toFixed(1)} mm inside at ${where.map(v => v.toFixed(3)).join(', ')}`);
    if (closest < -TOUCH) problems.push(`${id} ${hand.name}: holds nothing, ${(-closest * 1000).toFixed(1)} mm away`);
  }
  assert.deepEqual(problems, []);
});

// The guns whose action moves under a hand: the lever swings down after a shot and the left hand reloads at the
// receiver; the shotgun's barrels and fore-end tip down while the left hand loads the breech. Played as the game
// plays them (gunanim.js, applied as viewlayer.js does), no hand may be inside the gun at any moment.
test('the hands keep out of the gun while it is worked and reloaded', () => {
  const worst = new Map();                     // the deepest moment per gun, hand and what it is doing
  for (const id of ['rifle', 'carbine', 'evans', 'buffalo', 'shotgun']) {
    const model = vm.models[id], lever = model.getObjectByName('lever'), barrels = model.getObjectByName('barrels'), left = model.getObjectByName('hand-left');
    const anim = createGunAnim(), state = { weapon: id, moving: 0, yawRate: 0, pitchRate: 0, aiming: false, reloading: false, rounds: 6, reloadTime: 2.2 };
    anim.update(0.5, state);
    const play = (seconds, what) => {
      for (let t = 0; t < seconds; t += 0.02) {
        const pose = anim.update(0.02, state);
        if (lever) lever.rotation.x = pose.lever;
        if (barrels) barrels.rotation.x = pose.barrels;
        left.position.set(...pose.leftHand.offset);
        for (const hand of handsOf(id)) {
          const d = deepest(model, hand), key = `${id} ${hand.name} ${what}`;
          if (d.worst > SLACK && d.worst > (worst.get(key)?.worst ?? 0)) worst.set(key, { ...d, t });
        }
      }
    };
    anim.shot(id); play(0.8, 'after a shot');
    state.reloading = true; play(2.4, 'reloading');
    if (lever) lever.rotation.x = 0;
    if (barrels) barrels.rotation.x = 0;
    left.position.set(0, 0, 0);
  }
  assert.deepEqual([...worst].map(([key, d]) => `${key} at ${d.t.toFixed(2)} s: ${(d.worst * 1000).toFixed(1)} mm inside at ${d.where.map(v => v.toFixed(3)).join(', ')}`), []);
});
