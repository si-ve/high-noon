import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { parseClientMessage } from '../shared/protocol.js';
import { createRecoil } from '../public/js/recoil.js';
import { deathRecap } from '../public/js/logic.js';
import { cmd, place, newGame, TEST_MAP, FAST } from './helpers.js';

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
