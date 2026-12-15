import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cmd, place, advance, newGame, FAST } from './helpers.js';
import { TICK_DT } from '../shared/constants.js';

const CFG = { ...FAST, plantTime: 0.5, defuseTime: 1, bombTime: 3, roundEndTime: 2 };
let seq = 1000;
// Send one input per tick for `seconds`, so held keys stay held.
function hold(g, p, seconds, o = {}) { for (let i = 0; i < Math.round(seconds / TICK_DT); i++) { g.queueInput(p.id, cmd(++seq, o)); g.tick(); } }
const toPhase = (g, ph) => { for (let i = 0; i < 600 && g.phase !== ph; i++) g.tick(); assert.equal(g.phase, ph); };
// a/c outlaws, b/d lawmen. rng .5 → the second living outlaw would be picked; tests force the carrier to `a`.
function setup(config = CFG) {
  const g = newGame(config); const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => g.addPlayer(n).player);
  g.startMatch(); g.bomb.carrier = a.id; toPhase(g, 'live');
  place(a, 0, -2); place(b, 20, 20); place(c, -20, 20); place(d, 20, -20); g.drainEvents();
  return { g, a, b, c, d };
}
const plant = (g, a) => { hold(g, a, 0.7, { use: true }); assert.equal(g.bomb.state, 'planted'); };

test('freeze gives the bundle to a living outlaw; lawmen are not told who', () => {
  const g = newGame(CFG); const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  g.startMatch(); assert.equal(g.bomb.state, 'carried'); assert.equal(g.bomb.carrier, a.id);
  assert.equal(g.snapshotFor(a.id).bomb.carrier, a.id); assert.equal(g.snapshotFor(a.id).bomb.mine, true);
  assert.equal(g.snapshotFor(b.id).bomb.carrier, null); assert.equal(g.snapshotFor(b.id).bomb.mine, false);
});
test('carrier dies → bundle drops; an outlaw picks it up, a lawman cannot', () => {
  const { g, a, b, c } = setup();
  place(a, 3, -6); g.applyDamage(b, a, 999, false, 'revolver');
  assert.equal(g.bomb.state, 'dropped'); assert.deepEqual([g.bomb.x, g.bomb.z], [3, -6]);
  assert.equal(g.snapshotFor(b.id).bomb.x, undefined, 'lawmen do not see the dropped bundle');
  place(b, 3, -6); g.tick(); assert.equal(g.bomb.state, 'dropped');
  place(c, 3.5, -6); g.tick(); assert.equal(g.bomb.state, 'carried'); assert.equal(g.bomb.carrier, c.id);
});
test('carrier disconnects → bundle drops where they stood', () => {
  const { g, a } = setup(); place(a, 5, 5); g.removePlayer(a.id); assert.equal(g.bomb.state, 'dropped'); assert.equal(g.bomb.x, 5);
});
test('planting needs the site, standing still and holding use for plantTime', () => {
  const { g, a } = setup();
  place(a, 20, 0); hold(g, a, 1, { use: true }); assert.equal(g.bomb.state, 'carried', 'outside the site');
  place(a, 0, -2); hold(g, a, 0.3, { use: true }); assert.ok(g.bomb.progress > 0);
  assert.ok(g.snapshotFor(a.id).bomb.progress > 0.4);
  hold(g, a, 0.1, { use: true, keys: { f: true } }); assert.equal(g.bomb.progress, 0, 'moving resets');
  place(a, 0, -2); hold(g, a, 0.3, { use: true }); hold(g, a, 0.1, {}); assert.equal(g.bomb.progress, 0, 'releasing resets');
  const money = a.money; plant(g, a);
  assert.equal(a.money, money + 300); assert.ok(g.events.some(e => e.type === 'planted' && e.id === a.id));
  assert.equal(g.snapshotFor(a.id).bomb.timeLeft > 2, true);
});
test('a lawman cannot plant', () => { const { g, b } = setup(); place(b, 0, -3); hold(g, b, 1, { use: true }); assert.equal(g.bomb.state, 'carried'); });
test('planted bundle: no round timeout, then a big explosion wins it for the outlaws and hurts both teams nearby', () => {
  const { g, a, b, c, d } = setup({ ...CFG, roundTime: 2, bombTime: 3 });
  plant(g, a); place(b, 0, -5); place(c, 2, -2); place(d, 25, 25); advance(g, 2); assert.equal(g.phase, 'live', 'round timer is replaced by the fuse');
  advance(g, 1.2);
  assert.equal(g.bomb.state, 'exploded'); assert.equal(g.rounds.score.outlaws, 1);
  assert.ok(g.events.some(e => e.type === 'bombExplode')); assert.ok(g.events.some(e => e.type === 'roundWon' && e.reason === 'explosion'));
  assert.equal(a.alive, false, 'planter standing on it dies'); assert.equal(b.alive, false); assert.equal(c.alive, false); assert.equal(d.alive, true);
  assert.ok(g.events.some(e => e.type === 'kill' && e.victim === b.id && e.killer === null && e.weapon === 'bomb'));
});
test('a lawman defuses by holding use; releasing resets; lawmen win and are rewarded', () => {
  const { g, a, b } = setup(); plant(g, a); place(a, -20, 0); place(b, 0, -3);
  hold(g, b, 0.7, { use: true }); assert.ok(g.bomb.progress > 0.5); hold(g, b, 0.1, {}); assert.equal(g.bomb.progress, 0);
  const money = b.money; hold(g, b, 1.1, { use: true });
  assert.equal(g.bomb.state, 'defused'); assert.equal(g.rounds.score.lawmen, 1);
  assert.ok(b.money >= money + 300); assert.ok(g.events.some(e => e.type === 'roundWon' && e.reason === 'defused'));
});
test('outlaws all dead with a planted bundle: round goes on; lawmen all dead: outlaws win', () => {
  const x = setup({ ...CFG, bombTime: 30 }); plant(x.g, x.a);
  x.g.applyDamage(x.b, x.a, 999, false, 'revolver'); x.g.applyDamage(x.b, x.c, 999, false, 'revolver'); x.g.tick(); assert.equal(x.g.phase, 'live');
  const y = setup({ ...CFG, bombTime: 30 }); plant(y.g, y.a);
  y.g.applyDamage(y.a, y.b, 999, false, 'revolver'); y.g.applyDamage(y.a, y.d, 999, false, 'revolver'); y.g.tick();
  assert.equal(y.g.phase, 'roundEnd'); assert.equal(y.g.rounds.score.outlaws, 1);
});
test('next freeze hands out a fresh bundle', () => {
  const { g, a, b } = setup(); plant(g, a); place(b, 0, -3); place(a, -20, 0); hold(g, b, 1.1, { use: true }); toPhase(g, 'freeze');
  assert.equal(g.bomb.state, 'carried'); assert.equal(g.bomb.progress, 0);
});
test('quiet walk is slower and silent (moving=false)', () => {
  const { g, c } = setup(); const x = c.x;
  hold(g, c, 0.5, { keys: { r: true, walk: true } });
  assert.ok(c.x - x > 0.5 && c.x - x < 1.6, 'walked ' + (c.x - x));
  assert.equal(g.snapshotFor(c.id).players.find(p => p.id === c.id).moving, false);
});
test('roster counts plants and defuses for the match-end stats', () => {
  const { g, a, b } = setup(); plant(g, a); place(a, -20, 0); place(b, 0, -3); hold(g, b, 1.1, { use: true });
  const r = g.roster(); assert.equal(r.find(p => p.id === a.id).plants, 1); assert.equal(r.find(p => p.id === b.id).defuses, 1);
  assert.equal(typeof r[0].money, 'number');
});

// An absent player (walked off, tab in the background) must not take the objective out of the round.
function play(g, seconds, inputs) {                       // inputs: [[player, () => cmd options]]
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) { for (const [p, o] of inputs) g.queueInput(p.id, cmd(++seq, o(i))); g.tick(); }
}
const lookingAround = i => ({ yaw: (i % 20) * 0.05 });
const doingNothing = () => ({});
test('a carrier who does nothing hands the bundle to an active outlaw', () => {
  const { g, a, c } = setup(); play(g, 17, [[a, doingNothing], [c, lookingAround]]);
  assert.equal(g.bomb.state, 'carried'); assert.equal(g.bomb.carrier, c.id);
});
test('a carrier who is only looking around keeps the bundle', () => {
  const { g, a, c } = setup(); play(g, 17, [[a, lookingAround], [c, lookingAround]]);
  assert.equal(g.bomb.carrier, a.id);
});
test('freeze hands the bundle to an outlaw who has been active', () => {
  const g = newGame(CFG); const [a, , c] = ['A', 'B', 'C'].map(n => g.addPlayer(n).player);
  c.idle = 60; g.startMatch(); assert.equal(g.bomb.carrier, a.id);
});
test('a bundle still planted when the round is over explodes before the next round, without scoring twice', () => {
  const { g, a, b, d } = setup({ ...CFG, bombTime: 30 }); plant(g, a);
  g.applyDamage(a, b, 999, false, 'revolver'); g.applyDamage(a, d, 999, false, 'revolver'); g.tick(); assert.equal(g.phase, 'roundEnd');
  g.drainEvents(); toPhase(g, 'freeze');
  assert.ok(g.events.some(e => e.type === 'bombExplode'), 'the big explosion must happen'); assert.equal(g.rounds.score.outlaws, 1);
});

test('a carrier killed in mid-air drops the bundle on the floor under them, not in the air', () => {
  const { g, a } = setup();
  Object.assign(a, { y: 2.4, vy: 3, onGround: false });
  g.applyDamage(null, a, 999, false, 'keg');
  assert.equal(g.bomb.state, 'dropped');
  assert.equal(g.bomb.y, 0, 'the floor of the test map is at 0');
});
test('a carrier killed on a crate drops the bundle on top of the crate', () => {
  const { g, a } = setup();
  place(a, 0, 4.5); Object.assign(a, { y: 3, vy: 0, onGround: true });      // the test map's block is 3 m high there
  g.applyDamage(null, a, 999, false, 'keg');
  assert.equal(g.bomb.y, 3);
});
