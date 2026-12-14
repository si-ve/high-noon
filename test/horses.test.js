import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { HORSE_SEAT, PLAYER_HEIGHT } from '../shared/constants.js';
import { MAPS } from '../shared/maps.js';
import { overlapsAny, playerAabb } from '../shared/physics.js';
import { rayPlayer } from '../shared/raycast.js';
import { FAST, TEST_MAP, advance, cmd, place } from './helpers.js';

const stable = () => new Game({ config: FAST, map: { ...TEST_MAP, horses: [{ x: -20, z: -20, yaw: 0 }] }, rng: () => 0.5 });
function rider(game) {
  const p = game.addPlayer('Ann').player;
  place(p, -20, -19);
  return p;
}
let seq = 0;
const send = (game, p, o) => { game.queueInput(p.id, cmd(++seq, o)); game.tick(); };
const press = (game, p) => { send(game, p, { use: true }); send(game, p, {}); };
function run(game, p, seconds, keys) { for (let i = 0; i < seconds * 30; i++) send(game, p, { keys: { f: false, b: false, l: false, r: false, j: false, ...keys } }); }

test('E next to a horse mounts it, E again gets off and leaves the horse there', () => {
  const game = stable(), p = rider(game);
  press(game, p);
  assert.equal(p.riding, true); assert.equal(game.horses[0].by, p.id);
  assert.deepEqual([p.x, p.z], [-20, -20]);
  assert.equal(game.snapshotFor(p.id).me.riding, true);
  run(game, p, 1, { f: true });
  press(game, p);
  assert.equal(p.riding, false); assert.equal(game.horses[0].by, null);
  assert.ok(Math.abs(game.horses[0].z - p.z) < 1e-9 && game.horses[0].z < -25, 'the horse stands where it was left');
});
test('a horse is faster than walking and jumps higher', () => {
  const afoot = stable(), a = rider(afoot); place(a, -20, 20);
  run(afoot, a, 1, { f: true });
  const walked = 20 - a.z;
  const game = stable(), p = rider(game);
  press(game, p); place(p, -20, 20);
  run(game, p, 1, { f: true });
  assert.ok(20 - p.z > walked * 1.5, `${20 - p.z} against ${walked}`);
  const top = (g, q) => { let best = 0; send(g, q, { keys: { f: false, b: false, l: false, r: false, j: true } }); for (let i = 0; i < 40; i++) { send(g, q, {}); best = Math.max(best, q.y); } return best; };
  assert.ok(top(game, p) > top(afoot, a) * 1.4);
});
test('too far away there is nothing to mount, and a taken horse carries one rider', () => {
  const game = stable(), p = rider(game), q = game.addPlayer('Bob').player;
  place(p, -20, -10); press(game, p);
  assert.equal(p.riding, false);
  place(p, -20, -19); press(game, p); place(q, p.x, p.z + 1); press(game, q);
  assert.equal(game.horses[0].by, p.id); assert.ok(!q.riding);
});
test('a rider sits higher: shots at the saddle hit, shots at the old feet miss; death frees the horse', () => {
  const game = stable(), p = rider(game);
  press(game, p);
  assert.equal(rayPlayer([p.x, 0.3, p.z + 5], [0, 0, -1], p), null);
  assert.ok(rayPlayer([p.x, HORSE_SEAT + 1.7, p.z + 5], [0, 0, -1], p).headshot);
  assert.equal(game.eye(p)[1], 1.6 + HORSE_SEAT);
  p.alive = false; game.tick();
  assert.equal(game.horses[0].by, null); assert.equal(p.riding, false);
});
test('a new round puts the horses back and nobody starts in the saddle', () => {
  const game = stable(), p = rider(game); game.addPlayer('Bob');
  press(game, p); run(game, p, 0.5, { f: true });
  game.startMatch(); advance(game, 0.3);
  assert.equal(p.riding, false);
  assert.deepEqual(game.horses.map(h => [h.x, h.z, h.by]), [[-20, -20, null]]);
});
test('every horse on every map stands in the open with room for a rider', () => {
  for (const map of Object.values(MAPS)) {
    assert.ok(map.horses.length >= 2, map.id);
    for (const h of map.horses) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      const a = playerAabb(h.x + dx, 0.01, h.z + dz, PLAYER_HEIGHT + HORSE_SEAT);
      assert.ok(!overlapsAny(a.min, a.max, map.boxes), `${map.id} ${h.x},${h.z}`);
    }
  }
});
test('Z next to a horse gives the cigarette to the horse; away from it the cowboy smokes himself', () => {
  const game = stable(), p = rider(game);
  game.events.length = 0; game.smoke(p.id);
  assert.deepEqual(game.events.filter(e => e.type === 'smoke'), [{ type: 'smoke', only: p.team, id: p.id, horse: 0 }]);
  advance(game, 6); place(p, 10, 10); game.events.length = 0; game.smoke(p.id);
  assert.deepEqual(game.events.filter(e => e.type === 'smoke'), [{ type: 'smoke', only: p.team, id: p.id }]);
});
test('bots fetch a horse for a long way, ride it, and still get the dynamite planted on foot', () => {
  const game = new Game({ config: { ...FAST, roundTime: 120, bombTime: 60, freezeTime: 0.1 }, map: MAPS.gulch, rng: () => 0.5 });
  for (let i = 0; i < 4; i++) game.addBot('outlaws');
  game.startMatch();
  let rode = false, far = 0;
  for (let i = 0; i < 60 * 30 && game.bomb.state !== 'planted'; i++) {
    game.tick();
    for (const p of game.players.values()) if (p.riding) { rode = true; far = Math.max(far, p.x); }
  }
  assert.ok(rode, 'a bot got into the saddle');
  assert.ok(far > -15, `and rode into town (${far})`);
  assert.equal(game.bomb.state, 'planted');
  assert.ok(!game.players.get(game.bomb.actor ?? -1)?.riding);
});

const liveStable = (extra = []) => {
  const game = new Game({ config: { ...FAST, roundTime: 120 }, map: { ...TEST_MAP, boxes: [...TEST_MAP.boxes, ...extra], horses: [{ x: -20, z: -20, yaw: 0 }] }, rng: () => 0.5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 0.2);
  place(c, 25, 25); place(d, -25, 25);
  return { game, a, b };
};
test('a standing horse stops a bullet, the rider\'s own horse does not', () => {
  const { game, a, b } = liveStable();
  place(a, -20, -14, 0, -0.05); place(b, -20, -26);     // the horse stands between them; aimed at the belt
  a.viewTime = undefined; game.tryFire(a);
  assert.equal(b.hp, 100, 'the horse took it');
  game.horses[0].x = 0; a.nextFireAt = 0; game.tryFire(a);
  assert.ok(b.hp < 100, 'nothing in the way now');
});
test('a standing horse stops a Gatling round too', () => {
  const { game, a, b } = liveStable();
  place(a, -20, -14, 0, -0.05); place(b, -20, -26);
  a.viewTime = undefined; game.fireGatling(a, { rounds: 10 });
  assert.equal(b.hp, 100, 'the horse took it');
  game.horses[0].x = 0; a.nextFireAt = 0; game.fireGatling(a, { rounds: 10 });
  assert.ok(b.hp < 100, 'nothing in the way now');
});
test('riding makes the shot looser, a cigarette makes it steadier (once in a while)', () => {
  const { game, a } = liveStable();
  place(a, 20, 20);
  game.smoke(a.id);
  assert.ok(game.snapshotFor(a.id).me.calm > 5);
  advance(game, 7); assert.equal(game.snapshotFor(a.id).me.calm, 0);
  game.smoke(a.id); assert.equal(game.snapshotFor(a.id).me.calm, 0, 'not again so soon');
});
test('galloping into an enemy hurts them, once', () => {
  const { game, a, b } = liveStable();
  place(a, -20, -19); press(game, a); place(a, 0, 20, 0); place(b, 0, 14);
  run(game, a, 1.2, { f: true });
  assert.equal(b.hp, 60);
});
test('a rider who pushes at a low beam gets off; at a wall they stay on', () => {
  const beam = { min: [-30, 2.1, -1], max: [30, 3, 0], color: '#888888', kind: 'wall' };
  const { game, a } = liveStable([beam]);
  place(a, -20, -19); press(game, a); place(a, -20, 5, 0);
  run(game, a, 1.5, { f: true });
  assert.equal(a.riding, false); assert.equal(game.horses[0].by, null);
  place(a, game.horses[0].x, game.horses[0].z + 0.5); press(game, a); assert.equal(a.riding, true);
  place(a, -20, 26, Math.PI); run(game, a, 1.5, { f: true });
  assert.equal(a.riding, true, 'the outer wall is no doorway');
});
test('the host sets how good the bots are', () => {
  const game = stable();
  assert.equal(game.setConfig({ botSkill: 'hard' }).ok, true); assert.equal(game.cfg.botSkill, 'hard');
  assert.equal(game.setConfig({ botSkill: 'godlike' }).ok, false);
});

test('bots do not all take the main street: some go round through a side alley', () => {
  for (const [pick, sign] of [[0.1, -1], [0.9, 1]]) {
    const game = new Game({ config: { ...FAST, roundTime: 120, bombTime: 60 }, map: MAPS.gulch, rng: () => pick });
    for (let i = 0; i < 3; i++) game.addBot('outlaws');
    game.startMatch();
    let widest = 0;
    for (let i = 0; i < 40 * 30 && game.bomb.state !== 'planted'; i++) { game.tick(); for (const p of game.players.values()) widest = sign * Math.max(sign * widest, sign * p.z); }
    assert.ok(sign * widest > 20, `went out to z=${widest}`);
    assert.equal(game.bomb.state, 'planted', 'and still got the job done');
  }
});
