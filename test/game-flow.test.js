import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cmd, place, advance, liveGame, newGame, FAST } from './helpers.js';

const aimY = (dz, y) => Math.atan2(y - 1.6, dz);
const duel = () => {                       // a (outlaws) vs b (lawmen) only
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player; return { g, a, b };
};
const toPhase = (g, phase, max = 400) => { for (let i = 0; i < max && g.phase !== phase; i++) g.tick(); assert.equal(g.phase, phase); };
const arrange = (a, b) => { place(a, 0, 0); place(b, 0, -10); };
// a kills b with the revolver (4 body shots); a must be alive in a live round.
function killB(g, a, b) {
  for (let i = 0; i < 4; i++) { g.queueInput(a.id, cmd(++a.lastSeq + 100 + i, { fire: true, slot: 2, pitch: aimY(10, 1.0) })); g.tick(); if (!b.alive) break; advance(g, 0.4); }
}
const killRound = (g, a, b) => { toPhase(g, 'live'); arrange(a, b); killB(g, a, b); };

test('startMatch fails with no players, and outside lobby', () => {
  const g = newGame(); assert.deepEqual(g.startMatch(), { ok: false, reason: 'no-players' });
  g.addPlayer('A'); assert.equal(g.startMatch().ok, true); assert.deepEqual(g.startMatch(), { ok: false, reason: 'not-in-lobby' });
});
test('buy dynamite in freeze: money 500; buy in live: not-buy-time', () => {
  const { g, a } = duel(); g.startMatch();
  assert.equal(g.buy(a.id, 'dynamite').ok, true); assert.equal(a.money, 500);
  toPhase(g, 'live'); assert.deepEqual(g.buy(a.id, 'rifle'), { ok: false, reason: 'not-buy-time' });
  assert.deepEqual(g.buy(999, 'rifle'), { ok: false, reason: 'unknown-player' });
});
test('killing the only lawman wins the round and pays out', () => {
  const { g, a, b } = duel(); g.startMatch(); killRound(g, a, b);
  assert.equal(g.phase, 'roundEnd'); assert.equal(a.money, 4350); assert.equal(b.money, 2200);
  assert.deepEqual(g.rounds.score, { outlaws: 1, lawmen: 0 });
});
test('next freeze: survivor keeps dynamite, dead player loses purchases', () => {
  const { g, a, b } = duel(); g.startMatch(); g.buy(a.id, 'dynamite'); g.buy(b.id, 'dynamite');
  killRound(g, a, b); toPhase(g, 'freeze');
  assert.equal(a.weapons.dynamite?.count, 1); assert.equal(b.weapons.dynamite, undefined);
  assert.deepEqual(Object.keys(b.weapons).sort(), ['knife', 'revolver']); assert.equal(b.alive, true); assert.equal(b.hp, 100);
});
test('second round win → matchWon → lobby, everybody alive', () => {
  const { g, a, b } = duel(); g.startMatch();
  killRound(g, a, b); toPhase(g, 'freeze'); killRound(g, a, b);
  toPhase(g, 'matchEnd');
  assert.ok(g.events.some(e => e.type === 'matchWon' && e.team === 'outlaws'));
  toPhase(g, 'lobby'); assert.equal(a.alive && b.alive, true);
});
test('late joiner during live: dead, $800, balanced team; alive at next freeze', () => {
  const { game, a, b, c, d } = liveGame({ ...FAST, roundTime: 0.5 });
  const e = game.addPlayer('E').player;
  assert.equal(e.alive, false); assert.equal(e.money, 800); assert.equal(e.team, 'outlaws');
  toPhase(game, 'freeze'); assert.equal(e.alive, true);
});
test('disconnect of last alive lawman during live → outlaws win, no throw', () => {
  const { g, a, b } = duel(); g.startMatch(); toPhase(g, 'live');
  g.removePlayer(b.id); g.tick();
  assert.equal(g.phase, 'roundEnd'); assert.equal(g.rounds.score.outlaws, 1);
});
test('everyone leaves mid-match → back to lobby', () => {
  const { g, a, b } = duel(); g.startMatch(); toPhase(g, 'live'); g.removePlayer(a.id); g.removePlayer(b.id); g.tick();
  assert.equal(g.phase, 'lobby');
});
test('17th player rejected; duplicate names uniquified; empty → Cowboy', () => {
  const g = newGame();
  for (let i = 0; i < 16; i++) assert.equal(g.addPlayer('P' + i).ok, true);
  assert.deepEqual(g.addPlayer('X'), { ok: false, reason: 'server-full' });
  const h = newGame(); h.addPlayer('Doc'); assert.equal(h.addPlayer('Doc').player.name, 'Doc (2)'); assert.equal(h.addPlayer('').player.name, 'Cowboy');
});
test('switchTeam: lobby + balanced ok; unbalanced and in-match rejected', () => {
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player, c = g.addPlayer('C').player; // o,l,o
  assert.deepEqual(g.switchTeam(b.id, 'outlaws'), { ok: false, reason: 'unbalanced' });
  assert.equal(g.switchTeam(c.id, 'lawmen').ok, true); assert.equal(c.team, 'lawmen');
  g.startMatch(); assert.deepEqual(g.switchTeam(a.id, 'lawmen'), { ok: false, reason: 'not-in-lobby' });
});
test('setRoundsToWin validates', () => {
  const g = newGame(); assert.equal(g.setRoundsToWin(5).ok, true); assert.equal(g.rounds.cfg.roundsToWin, 5);
  assert.equal(g.setRoundsToWin(0).ok, false); assert.equal(g.setRoundsToWin(2.5).ok, false); assert.equal(g.setRoundsToWin(31).ok, false);
});
test('snapshotFor shape', () => {
  const { game, a } = liveGame(); game.queueInput(a.id, cmd(7)); game.tick();
  const s = game.snapshotFor(a.id);
  assert.equal(s.t, 'snap'); assert.equal(s.ack, 7); assert.equal(s.phase, 'live'); assert.equal(s.players.length, 4);
  assert.equal(s.me.id, a.id); assert.equal(s.me.money, 800); assert.equal(s.me.hp, 100); assert.equal(s.me.current, 'revolver');
  assert.deepEqual(s.me.weapons.revolver, { mag: 6, reserve: 36 }); assert.equal(s.me.reloading, false);
  assert.deepEqual(s.score, { outlaws: 0, lawmen: 0 }); assert.equal(typeof s.timeLeft, 'number');
  assert.equal(game.snapshotFor(9999), null);
});
test('drainEvents returns events once; roster() clears rosterDirty; kill sets it', () => {
  const { game, a, b } = liveGame(); game.roster(); assert.equal(game.rosterDirty, false);
  assert.ok(game.drainEvents().length > 0); assert.equal(game.drainEvents().length, 0);
  killB(game, a, b); assert.equal(game.rosterDirty, true);
  const r = game.roster(); assert.equal(game.rosterDirty, false);
  assert.deepEqual(r.find(p => p.id === a.id), { id: a.id, name: 'A', team: 'outlaws', kills: 1, deaths: 0, alive: true, money: a.money, plants: 0, defuses: 0 });
});
