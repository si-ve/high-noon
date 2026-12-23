// Crouching: lower eyes, a smaller target, slow and silent. And a stick that says how far it is pushed.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Game } from '../server/game.js';
import { thinkBot } from '../server/bots.js';
import { rewound } from '../server/lagcomp.js';
import { parseClientMessage } from '../shared/protocol.js';
import { rayPlayer } from '../shared/raycast.js';
import { movePlayer } from '../shared/physics.js';
import { createDecoder, createEncoder } from '../shared/wire.js';
import { TICK_DT, WALK_SPEED } from '../shared/constants.js';
import { makeCowboy, walk } from '../public/js/cowboy.js';
import { aimFriction } from '../public/js/touch.js';
import { createFreeCam } from '../public/js/freecam.js';
import { FAST, TEST_MAP, advance, cmd, liveGame, place } from './helpers.js';

const NO = { f: false, b: false, l: false, r: false, j: false, walk: false, c: false };
let seq = 1000;
const send = (game, p, keys, o = {}) => { game.queueInput(p.id, cmd(++seq, { keys: { ...NO, ...keys }, ...o })); game.tick(TICK_DT); };

test('who crouches looks and shoots from lower down, and stands again when he lets go', () => {
  const { game, a } = liveGame();
  send(game, a, { c: true }); assert.equal(a.low, true); assert.ok(Math.abs(game.eye(a)[1] - 1.05) < 0.001);
  send(game, a, {}); assert.equal(a.low, false); assert.ok(Math.abs(game.eye(a)[1] - 1.6) < 0.001);
});
test('a shot at head height goes over somebody who crouches; the lower head still counts as one', () => {
  const at = (y, low) => rayPlayer([0, y, 0], [0, 0, -1], { x: 0, y: 0, z: -10, low });
  assert.equal(at(1.6, false).headshot, true); assert.equal(at(1.6, true), null);
  assert.equal(at(1.1, true).headshot, true); assert.equal(at(0.6, true).headshot, false); assert.equal(at(1.1, false).headshot, false);
});
test('crouching is slow and silent', () => {
  const { game, a } = liveGame(); send(game, a, { f: true, c: true });
  assert.ok(Math.hypot(a.vx, a.vz) < WALK_SPEED * 0.5); assert.equal(a.sneaking, true);
});
test('a rider and a duellist do not crouch', () => {
  const { game, a, b } = liveGame(); a.riding = true; send(game, a, { c: true }); assert.equal(a.low, false); a.riding = false;
  game.duel = { a: a.id, b: b.id, drawn: false, drawAt: game.time + 99, until: game.time + 99 };
  send(game, a, { c: true }); assert.equal(a.low, false);
});
test('lag compensation knows who was crouching at the time', () => {
  const { game, a } = liveGame();
  for (let i = 0; i < 6; i++) send(game, a, { c: true });
  const then = game.time - 0.5 * TICK_DT; for (let i = 0; i < 3; i++) send(game, a, {});
  assert.equal(rewound(game, then).find(p => p.id === a.id).low, true); assert.equal(rewound(game, Infinity).find(p => p.id === a.id).low, false);
});
test('everybody sees who crouches, and a new round finds him standing', () => {
  const { game, a, b } = liveGame(); send(game, a, { c: true });
  const seen = createDecoder()(JSON.parse(JSON.stringify(createEncoder()(game.snapshotFor(b.id)))));
  assert.deepEqual(seen.players.filter(p => p.low).map(p => p.id), [a.id]);
  game.spawn?.(a); a.low = true; game.stopMatch(); game.startMatch(); assert.equal(a.low, false);
});
test('the figure goes down with the hat at the height of the hit box, its boots on the ground', () => {
  const man = makeCowboy('outlaws'), top = () => { man.updateMatrixWorld(true); return new THREE.Box3().setFromObject(man.userData.hatMesh).max.y; };
  for (let t = 0; t < 2; t += 0.05) walk(man, false, t); const tall = top();
  for (let t = 2; t < 4; t += 0.05) walk(man, false, t, { low: true });
  assert.ok(Math.abs(tall - top() - 0.55) < 0.03, `${tall} -> ${top()}`);
  const [, , shin] = man.userData.bones, foot = shin.localToWorld(new THREE.Vector3(0, -0.43, 0));
  assert.ok(Math.abs(foot.y) < 0.06, `boot at ${foot.y}`);
});
test('aim assist finds somebody who crouches where he is', () => {
  const low = { x: 0, y: 0, z: -10, alive: true, low: true }, down = Math.atan2(0.7 - 1.6, 10);
  assert.equal(aimFriction([0, 1.6, 0], 0, down, [low], []), 0.45); assert.equal(aimFriction([0, 1.6, 0], 0, 0.02, [low], []), 1);
});
test('a bot now and then crouches to shoot from afar, but not behind something it could not see over', () => {
  let seed = 5; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const share = (boxes, far) => {
    const game = new Game({ config: { ...FAST, roundTime: 120 }, map: { ...TEST_MAP, boxes }, rng }), human = game.addPlayer('Ann').player, bot = game.addBot('lawmen').player;
    game.startMatch(); advance(game, 0.2); let low = 0;
    for (let i = 0; i < 100; i++) {
      place(human, 8, 28); place(bot, 8, 28 - far); Object.assign(bot, { yaw: Math.PI, current: 'rifle', weapons: { rifle: { mag: 9, reserve: 9 } } });
      Object.assign(bot.brain, { errAt: 0, seen: human.id, lookAt: game.time + 1, target: null });
      if (thinkBot(game, bot, TICK_DT).keys.c) low++;
    }
    return low / 100;
  };
  const open = TEST_MAP.boxes.slice(0, 4), fence = { min: [6, 0, 8], max: [10, 1.3, 8.2], color: '#888888', kind: 'cover' };
  const often = share(open, 25); assert.ok(often > 0.15 && often < 0.6, `${often}`);
  assert.equal(share(open, 8), 0, 'close up it stays on its feet'); assert.equal(share([...open, fence], 25), 0);
});

test('a stick pushed halfway walks at half the speed, in any direction', () => {
  const go = keys => { const body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, onGround: true }; movePlayer(body, { ...NO, ...keys }, 0, TICK_DT, []); return body; };
  const half = go({ x: 0, y: 0.5 }); assert.ok(Math.abs(half.vz + WALK_SPEED / 2) < 1e-9);
  const aside = go({ x: 0.6, y: 0.8 }); assert.ok(Math.abs(aside.vx - WALK_SPEED * 0.6) < 1e-9 && Math.abs(aside.vz + WALK_SPEED * 0.8) < 1e-9);
  assert.ok(Math.hypot(go({ x: 1, y: 1 }).vx, go({ x: 1, y: 1 }).vz) <= WALK_SPEED + 1e-9, 'never faster than running');
  assert.ok(Math.hypot(go({ x: 0, y: 1, c: true }).vz) < WALK_SPEED * 0.5, 'crouched it is still slow');
});
test('the server takes a push only as numbers between -1 and 1', () => {
  const keys = k => parseClientMessage(JSON.stringify({ t: 'input', seq: 1, yaw: 0, pitch: 0, keys: k }))?.keys;
  assert.deepEqual([keys({ x: 0.5, y: -0.25 }).x, keys({ x: 0.5, y: -0.25 }).y], [0.5, -0.25]);
  assert.deepEqual([keys({ x: 9, y: -9 }).x, keys({ x: 9, y: -9 }).y], [1, -1]);
  assert.equal('x' in keys({ f: true }), false, 'a keyboard sends none'); assert.equal('x' in keys({ x: 'far', y: 0 }), false);
  assert.equal(keys({ c: true }).c, true); assert.equal(keys({ c: 1 }).c, false);
});
test('a light push is quiet, a full one is not', () => {
  const { game, a } = liveGame(); send(game, a, { x: 0, y: 0.5 }); assert.equal(a.sneaking, true); send(game, a, { x: 0, y: 1 }); assert.equal(a.sneaking, false);
});
test('the free camera flies as fast as the stick is pushed', () => {
  const cam = createFreeCam(); cam.toggle([0, 5, 0]); const [, , z] = cam.move({ x: 0, y: 0.5 }, 0, 0, 0.1); assert.ok(Math.abs(z + 0.6) < 1e-9, `${z}`);
});
