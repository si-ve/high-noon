import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { parseClientMessage } from '../shared/protocol.js';
import { createRecoil } from '../public/js/recoil.js';
import { deathRecap } from '../public/js/logic.js';
import { MAP } from '../shared/map.js';
import { cmd, place, advance, newGame, liveGame, TEST_MAP, FAST } from './helpers.js';

let seq = 5000;
const send = (g, p, o = {}) => { g.queueInput(p.id, cmd(++seq, o)); g.tick(); };
// Every random number is 1: each shot misses by the whole spread, so the spread can be read off the bullet.
function wild(weapon, aim) {
  const g = new Game({ config: FAST, map: TEST_MAP, rng: () => 1 });
  const a = g.addPlayer('A').player; g.addPlayer('B'); place(a, 0, -20);
  a.weapons[weapon] = { mag: 2, reserve: 2 }; a.current = weapon; g.drainEvents();
  send(g, a, { yaw: 0, fire: true, aim });
  const end = g.drainEvents().find(e => e.type === 'shot').ends[0];
  return Math.abs(Math.atan2(end[0] - a.x, -(end[2] - a.z)));
}
test('aiming halves the spread of revolver and shotgun, not the rifle', () => {
  for (const w of ['revolver', 'shotgun']) assert.ok(Math.abs(wild(w, true) / wild(w, false) - 0.5) < 0.05, w);
  assert.ok(Math.abs(wild('rifle', true) - wild('rifle', false)) < 1e-9);
});
test('the aim flag comes through from the browser', () => {
  const msg = o => parseClientMessage(JSON.stringify({ t: 'input', seq: 1, yaw: 0, pitch: 0, ...o }));
  assert.equal(msg({ aim: true }).aim, true); assert.equal(msg({ aim: 'yes' }).aim, false);
});
test('a kill says how far it was and how much health the killer had left', () => {
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(a, 0, 0); place(b, 0, -23); a.hp = 40; g.drainEvents();
  g.applyDamage(a, b, 999, true, 'rifle');
  const kill = g.drainEvents().find(e => e.type === 'kill');
  assert.deepEqual([kill.dist, kill.killerHp], [23, 40]);
});
test('the death recap reads like a sentence', () => {
  const kill = { headshot: true, dist: 23, killerHp: 40, weapon: 'rifle' };
  assert.equal(deathRecap(kill, 'Bart', 'Lever-Action Rifle'), 'Killed by Bart with Lever-Action Rifle (headshot) · 23 m away · they had 40 health left');
  assert.equal(deathRecap({ headshot: false, weapon: 'keg' }, null, 'Powder keg'), 'Blown up by a powder keg');
  assert.equal(deathRecap({ weapon: 'bomb' }, null, ''), 'Blown up by the dynamite');
  assert.equal(deathRecap({ weapon: 'train' }, null, ''), 'Run over by the train');
});
const settle = (r, seconds, pull = 0) => { let sum = 0; for (let i = 0; i < seconds * 60; i++) sum += r.update(1 / 60, i === 0 ? pull : 0); return sum; };
test('a shot kicks the view up, and it settles back', () => {
  const r = createRecoil(); r.shot('revolver');
  const up = r.update(1 / 60, 0);
  assert.ok(up > 0.015, `kick ${up}`);
  assert.ok(Math.abs(up + settle(r, 1.5)) < 1e-3, 'back where it started');
});
test('bigger guns kick harder, aiming and fanning less', () => {
  const kick = (w, how) => { const r = createRecoil(); r.shot(w, how); return r.update(0, 0); };
  assert.ok(kick('shotgun') > kick('rifle') && kick('rifle') > kick('revolver'));
  assert.ok(kick('revolver', { aim: true }) < kick('revolver')); assert.ok(kick('revolver', { fan: true }) < kick('revolver'));
  assert.equal(kick('knife'), 0);
});
test('pulling the mouse down against the kick is not corrected a second time', () => {
  const r = createRecoil(); r.shot('rifle');
  const up = r.update(1 / 60, 0);
  assert.ok(Math.abs(settle(r, 1.5, -up)) < 1e-6);
});

// A wall 5 m in front of the shooter, thin or solid, and somebody 10 m away behind it.
function behind(thin, weapon = 'revolver', gap = 10) {
  const wall = { min: [-2, 0, -0.9], max: [2, 2.5, -0.7], ...(thin && { thin: true }) };
  const g = new Game({ config: FAST, map: { ...TEST_MAP, boxes: [...TEST_MAP.boxes, wall] }, rng: () => 0.5 });
  const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(a, 0, 0); place(b, 0, -gap); a.current = weapon; send(g, a, { yaw: 0, fire: true });
  return 100 - b.hp;
}
test('a shot goes through a thin fence with half the damage, not through a solid wall', () => {
  assert.equal(behind(true), 30); assert.equal(behind(false), 0);       // a level shot is a headshot: 60, halved
  assert.equal(behind(true, 'knife', 1.5), 0, 'a knife does not');
});
test('the fences and hitching rails of the town are thin', () => {
  const thin = MAP.boxes.filter(b => b.thin);
  assert.ok(thin.length >= 10, `${thin.length}`);
  for (const b of thin) assert.ok(Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) <= 0.5);
});

function fallen(weapon = 'rifle') {
  const { game, a, b, c } = liveGame();
  b.weapons = { knife: {}, revolver: { mag: 6, reserve: 36 }, [weapon]: { mag: 3, reserve: 7 } }; b.current = weapon;
  place(b, 0, -10); game.applyDamage(a, b, 999, false, 'revolver');
  return { game, a, b, c };
}
const drops = g => [...g.drops.values()];
test('a fallen rifle lies where its owner died', () => {
  const { game, b } = fallen();
  assert.deepEqual(drops(game).map(d => [d.weapon, d.x, d.z]), [['rifle', 0, -10]]);
  assert.equal(b.weapons.rifle, undefined);
  assert.equal(game.snapshotFor(b.id).drops.length, 1);
  assert.equal(drops(fallen('dynamite').game).length, 0, 'only long guns');
});
test('walking over it picks it up, with the rounds that were in it', () => {
  const { game, a } = fallen(); delete a.weapons.rifle; place(a, 0.5, -10); game.tick();
  assert.deepEqual(a.weapons.rifle, { mag: 3, reserve: 7 }); assert.equal(a.current, 'rifle'); assert.equal(drops(game).length, 0);
});
test('with a long gun already, E swaps', () => {
  const { game, a } = fallen(); a.weapons.shotgun = { mag: 2, reserve: 4 }; a.current = 'shotgun'; place(a, 0.5, -10); game.tick();
  assert.equal(drops(game)[0].weapon, 'rifle', 'not without asking');
  send(game, a, { use: true });
  assert.ok(a.weapons.rifle && !a.weapons.shotgun);
  assert.deepEqual(drops(game).map(d => d.weapon), ['shotgun']);
  send(game, a, { use: true }); assert.ok(a.weapons.rifle, 'holding E swaps only once');
});
test('dropped guns are gone at the next round, and after 20 s in the warm-up', () => {
  const { game } = fallen(); game.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]); assert.equal(drops(game).length, 0);
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player; place(a, 0, 20); place(b, 0, -20);
  b.weapons.shotgun = { mag: 2, reserve: 4 }; g.applyDamage(a, b, 999, false, 'revolver');
  advance(g, 19); assert.equal(drops(g).length, 1); advance(g, 1.5); assert.equal(drops(g).length, 0);
});
