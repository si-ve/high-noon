import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cmd, place, advance, liveGame, newGame, TEST_MAP } from './helpers.js';
import { giveWeapon } from '../server/player.js';
import { INPUT_QUEUE_MAX } from '../shared/constants.js';

const aimY = (dz, y) => Math.atan2(y - 1.6, dz);   // pitch from eye (1.6) toward height y at horizontal distance dz
const send = (g, p, o) => { g.queueInput(p.id, cmd(++p.__s || (p.__s = 1), o)); };

test('lobby join spawns alive at own team spawn with 100 hp and knife+revolver', () => {
  const g = newGame(); const { ok, player } = g.addPlayer('Doc');
  assert.equal(ok, true); assert.equal(player.alive, true); assert.equal(player.hp, 100);
  assert.deepEqual([player.x, player.z], [TEST_MAP.spawns.outlaws[0][0], TEST_MAP.spawns.outlaws[0][2]]);
  assert.deepEqual(Object.keys(player.weapons).sort(), ['knife', 'revolver']);
});
test('freeze: movement ignored, yaw/pitch applied', () => {
  const g = newGame({ freezeTime: 5, roundTime: 30, roundEndTime: 1, matchEndTime: 1, roundsToWin: 2 });
  const a = g.addPlayer('A').player; g.addPlayer('B'); g.startMatch(); assert.equal(g.phase, 'freeze');
  const x = a.x, z = a.z; g.queueInput(a.id, cmd(1, { keys: { f: true, b: false, l: false, r: false, j: false }, yaw: 1 })); g.tick();
  assert.equal(a.x, x); assert.equal(a.z, z); assert.equal(a.yaw, 1);
});
test('live: revolver body shot from 10 m → b.hp 70, shot + hit events', () => {
  const { game, a, b } = liveGame(); game.drainEvents?.(); game.events.length = 0;
  send(game, a, { fire: true, pitch: aimY(10, 1.0) }); game.tick();
  assert.equal(b.hp, 70);
  assert.ok(game.events.some(e => e.type === 'shot' && e.id === a.id)); assert.ok(game.events.some(e => e.type === 'hit' && e.target === b.id && e.damage === 30));
});
test('fire interval respected: two fire inputs in one tick → one shot', () => {
  const { game, a, b } = liveGame(); send(game, a, { fire: true, pitch: aimY(10, 1.0) }); send(game, a, { fire: true, pitch: aimY(10, 1.0) }); game.tick();
  assert.equal(b.hp, 70); assert.equal(a.weapons.revolver.mag, 5);
});
test('4 revolver body shots 0.4 s apart kill: kill event, kills 1, money 1100', () => {
  const { game, a, b } = liveGame();
  for (let i = 0; i < 4; i++) { send(game, a, { fire: true, pitch: aimY(10, 1.0) }); game.tick(); advance(game, 0.4); }
  assert.equal(b.alive, false); assert.equal(a.kills, 1); assert.equal(b.deaths, 1); assert.equal(a.money, 1100);
  assert.ok(game.events.some(e => e.type === 'kill' && e.killer === a.id && e.victim === b.id && e.weapon === 'revolver'));
});
test('empty mag + fire starts reload; ammo 6/30 after 2.2 s', () => {
  const { game, a } = liveGame(); a.weapons.revolver.mag = 0;
  send(game, a, { fire: true }); game.tick(); assert.ok(a.reloadUntil > 0);
  advance(game, 2.4); assert.deepEqual(a.weapons.revolver, { mag: 6, reserve: 30 });
});
test('dynamite explodes after 2.5 s, enemy damaged, thrower not, loadout updated', () => {
  const { game, a, b } = liveGame(); place(b, 0, -2); giveWeapon(a, 'dynamite');
  send(game, a, { fire: true, pitch: -1.2 }); game.tick(); assert.equal(game.dynamites.size, 1);
  advance(game, 2.3); assert.equal(b.hp, 100); advance(game, 0.4);
  assert.ok(b.hp < 100 && b.hp > 0, 'hp ' + b.hp); assert.equal(a.hp, 100); assert.equal(game.dynamites.size, 0);
  assert.equal(a.weapons.dynamite, undefined); assert.equal(a.current, 'revolver');
});
test('input flood: queue capped, ≤3 processed per tick', () => {
  const { game, a } = liveGame();
  for (let i = 1; i <= 20; i++) game.queueInput(a.id, cmd(i));
  assert.equal(a.inputQueue.length, INPUT_QUEUE_MAX); game.tick();
  assert.equal(a.lastSeq, 15); assert.equal(a.inputQueue.length, INPUT_QUEUE_MAX - 3);
});
test('silent player in the air falls to the ground', () => {
  const { game, a } = liveGame(); a.y = 3; a.onGround = false; advance(game, 1); assert.equal(a.y, 0); assert.equal(a.onGround, true);
});
test('dead player inputs do not move them', () => {
  const { game, a } = liveGame(); a.alive = false; const z = a.z;
  send(game, a, { keys: { f: true, b: false, l: false, r: false, j: false } }); game.tick(); assert.equal(a.z, z);
});
