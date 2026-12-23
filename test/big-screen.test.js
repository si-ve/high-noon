// The big screen: where its camera goes, and what the room hears.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createDirector, viewOf } from '../public/js/spectate.js';
import { createScreenSound } from '../public/js/screensound.js';
import { rayWorld } from '../shared/raycast.js';

const SIZE = { minX: -40, maxX: 40, minZ: -30, maxZ: 30 }, HOUSE = { min: [-5, 0, 2], max: [5, 7, 8] };
const clear = (from, to, boxes) => { const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], len = Math.hypot(...d); return rayWorld(from, d.map(v => v / len), boxes, len) >= len - 1e-6; };
const at = (id, x, z) => ({ id, alive: true, x, y: 0, z });
const world = (o = {}) => ({ phase: 'live', players: [at(1, 0, 0), at(2, 0, -8), at(3, 20, 20)], pair: null, bomb: { state: 'idle' }, boxes: [HOUSE], size: SIZE, angle: 0, ...o });

test('a close view of a spot looks at it, from a place no house stands in front of', () => {
  const v = viewOf([[0, 0, 0]], [HOUSE], SIZE);
  assert.ok(clear([0, 1.3, 0], [v.x, v.y, v.z], [HOUSE])); assert.ok(v.y > 2 && Math.hypot(v.x, v.z) < 14);
  const look = [-Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), -Math.cos(v.yaw) * Math.cos(v.pitch)], to = [-v.x, 1 - v.y, -v.z], len = Math.hypot(...to);
  assert.ok(look.reduce((s, c, i) => s + c * to[i] / len, 0) > 0.99, 'looks at it');
});
test('two people are seen side by side, both of them', () => {
  const v = viewOf([[0, 0, 0], [0, 0, -12]], [HOUSE], SIZE);
  assert.ok(Math.abs(v.z + 6) < 6 && Math.abs(v.x) > 6, `from the side: ${v.x} ${v.z}`);
  for (const z of [0, -12]) assert.ok(clear([0, 1.3, z], [v.x, v.y, v.z], [HOUSE]));
});
test('no view at all from inside a closed room: then none is offered', () => {
  const room = [{ min: [-2, 0, -2], max: [-1.8, 3, 2] }, { min: [1.8, 0, -2], max: [2, 3, 2] }, { min: [-2, 0, -2], max: [2, 3, -1.8] }, { min: [-2, 0, 1.8], max: [2, 3, 2] }, { min: [-2, 3, -2], max: [2, 3.2, 2] }];
  assert.equal(viewOf([[0, 0, 0]], room, SIZE), null);
});
test('the camera cuts to a kill, stays a few seconds, then circles again', () => {
  const d = createDirector(); assert.equal(d.view(0, world()).shot, 'orbit');
  d.kill([0, 0, -8], [0, 0, 0], 10); assert.equal(d.view(10, world()).shot, 'kill'); assert.equal(d.view(13.5, world()).shot, 'kill'); assert.equal(d.view(14.5, world()).shot, 'orbit');
});
test('it does not jump about: a second kill at once waits, and an old one is not shown', () => {
  const d = createDirector(); d.view(0, world()); d.kill([0, 0, -8], null, 10); const first = d.view(10, world());
  d.kill([20, 0, 20], null, 10.5); assert.equal(d.view(10.6, world()).x, first.x, 'still the first'); assert.equal(d.view(14.5, world()).shot, 'orbit', 'too late to show it');
  d.kill([0, 0, -8], null, 20); d.view(20, world()); d.kill([20, 0, 20], null, 22.4); d.view(22.5, world()); assert.ok(d.view(22.6, world()).x > 5, 'after a while it may cut again');
});
test('the planted dynamite is watched between kills, and a duel or showdown before everything', () => {
  const d = createDirector(), planted = { state: 'planted', x: 0, y: 0, z: 0 }; d.view(0, world());
  assert.equal(d.view(5, world({ bomb: planted })).shot, 'bomb'); d.kill([0, 0, -8], null, 9); assert.equal(d.view(9, world({ bomb: planted })).shot, 'kill');
  assert.equal(d.view(14, world({ bomb: planted })).shot, 'bomb'); assert.equal(d.view(20, world({ bomb: planted, pair: [1, 2] })).shot, 'pair');
  d.kill([20, 0, 20], null, 21); assert.equal(d.view(23, world({ pair: [1, 2] })).shot, 'pair');
});
test('it never gives the carrier or a dropped bundle away, and rests outside the rounds', () => {
  const d = createDirector(); d.view(0, world());
  assert.equal(d.view(5, world({ bomb: { state: 'dropped', x: 0, y: 0, z: 0 } })).shot, 'orbit'); assert.equal(d.view(9, world({ bomb: { state: 'carried', x: 0, y: 0, z: 0 } })).shot, 'orbit');
  d.kill([0, 0, 0], null, 12); assert.equal(d.view(12, world({ phase: 'freeze' })).shot, 'orbit');
});

function room() {
  const said = [], heard = [], audio = new Proxy({}, { get: (_, name) => (...a) => (name === 'say' ? said.push(a[0]) : heard.push([name, ...a])) });
  const sound = createScreenSound(audio, { ear: () => ({ at: [0, 20, 0], yaw: 0 }), view: () => ({ team: null, myId: null, phase: 'live', teams: new Map(), alive: new Set() }), mouth: () => [30, 2, 0] });
  return { sound, said, heard, names: () => heard.map(h => h[0]) };
}
test('the room hears shots, blasts, the bell and the train, closer than the camera is', () => {
  const { sound, heard, names } = room();
  sound.event({ type: 'shot', id: 1, weapon: 'rifle', from: [0, 1.6, 0], ends: [[0, 1, -9]] }); sound.event({ type: 'explode', pos: [0, 0, 30] }); sound.event({ type: 'showdown', ids: [1, 2] }); sound.event({ type: 'trainWhistle', dir: 1 });
  assert.ok(['shot', 'explosion', 'bell', 'steam'].every(n => names().includes(n)), names().join());
  assert.ok(heard.find(h => h[0] === 'shot')[2] < 9, 'a shot 18 m under the camera sounds near');
});
test('the bow stays silent, and nothing about a hidden bundle or a set trap is heard', () => {
  const { sound, heard } = room(); sound.event({ type: 'shot', id: 1, weapon: 'bow', from: [0, 1.6, 0], ends: [] }); sound.event({ type: 'trapSet', id: 1, pos: [0, 0, 0] }); sound.event({ type: 'nonsense' });
  assert.deepEqual(heard, []);
});
