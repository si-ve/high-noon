import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cmd, place, advance, newGame, liveGame, FAST } from './helpers.js';
import { TICK_DT, WARMUP_RESPAWN } from '../shared/constants.js';
import { parseClientMessage } from '../shared/protocol.js';

let seq = 900;
const send = (g, p, o = {}) => { g.queueInput(p.id, cmd(++seq, o)); g.tick(); };

function lobby() {
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  place(a, 0, 0); place(b, 0, -10); g.drainEvents(); return { g, a, b };
}
test('warm-up: you can shoot in the lobby, the dead return after a moment, and nothing counts', () => {
  const { g, a, b } = lobby();
  send(g, a, { fire: true }); assert.ok(b.hp < 100);
  g.applyDamage(a, b, 999, false, 'revolver'); assert.equal(b.alive, false); advance(g, WARMUP_RESPAWN + 0.2); assert.equal(b.alive, true); assert.equal(b.hp, 100);
  for (let i = 0; i < 4; i++) { g.applyDamage(a, b, 999, false, 'revolver'); advance(g, WARMUP_RESPAWN + 0.2); }
  assert.equal(a.wanted, false, 'no bounties in warm-up');
  g.startMatch(); assert.equal(a.kills, 0); assert.equal(a.money, 800); assert.equal(b.deaths, 0);
});
test('warm-up: guns are free and can be swapped', () => {
  const { g, a } = lobby(); a.money = 0;
  assert.equal(g.buy(a.id, 'rifle').ok, true); assert.equal(g.buy(a.id, 'shotgun').ok, true);
  assert.ok(a.weapons.shotgun && !a.weapons.rifle); assert.equal(a.money, 0);
});
test('rejoining during a match gives back team, money and score', () => {
  const g = newGame(); const a = g.addPlayer('A', 'token-aaaaaaaa').player; g.addPlayer('B'); g.addPlayer('C');
  g.startMatch(); advance(g, 0.3); Object.assign(a, { money: 4200, kills: 3, deaths: 1 }); const team = a.team;
  g.removePlayer(a.id); g.addPlayer('D');
  const back = g.addPlayer('somebody else', 'token-aaaaaaaa').player;
  assert.deepEqual([back.name, back.team, back.money, back.kills, back.deaths, back.alive], ['A', team, 4200, 3, 1, false]);
  assert.equal(g.addPlayer('E', 'token-aaaaaaaa').player.money, 800, 'only once');
});
test('a survivor who drops out and rejoins keeps the guns for the next round; a lobby rejoin starts fresh', () => {
  const g = newGame(); const a = g.addPlayer('A', 'token-bbbbbbbb').player; g.addPlayer('B'); g.startMatch(); a.money = 5000; g.buy(a.id, 'rifle'); advance(g, 0.3);
  g.removePlayer(a.id); const back = g.addPlayer('A', 'token-bbbbbbbb').player;
  g.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]); assert.ok(back.weapons.rifle); assert.equal(back.alive, true);
  g.stopMatch(); g.removePlayer(back.id); assert.equal(g.addPlayer('A', 'token-bbbbbbbb').player.money, 800);
});
test('the join message carries a token only if it looks like one', () => {
  assert.equal(parseClientMessage(JSON.stringify({ t: 'join', name: 'x', token: 'abc-123-def' })).token, 'abc-123-def');
  for (const token of [42, 'short', 'x'.repeat(80), 'has spaces here']) assert.equal('token' in parseClientMessage(JSON.stringify({ t: 'join', name: 'x', token })), false);
});
test('pause freezes clock and players; resume carries on', () => {
  const { game: g, a } = liveGame(); const before = { time: g.time, left: g.rounds.timeLeft, x: a.x, z: a.z };
  assert.equal(g.setPaused(true).ok, true);
  for (let i = 0; i < 30; i++) send(g, a, { keys: { f: true }, fire: true });
  assert.deepEqual({ time: g.time, left: g.rounds.timeLeft, x: a.x, z: a.z }, before);
  assert.equal(g.snapshotFor(a.id).paused, true); assert.equal(a.lastSeq, seq, 'inputs are acknowledged, not replayed later');
  g.setPaused(false); send(g, a, { keys: { f: true } }); assert.ok(a.z < before.z);
  g.setPaused(true); g.stopMatch(); assert.equal(g.snapshotFor(a.id).paused, false);
});
test('the host decides whether the dead may fly around', () => {
  const { game: g, a } = liveGame(); assert.equal(g.snapshotFor(a.id).deadCam, true);
  assert.equal(g.setConfig({ deadCam: false }).ok, true); assert.equal(g.snapshotFor(a.id).deadCam, false);
  assert.equal(g.setConfig({ deadCam: 'yes' }).ok, false);
});
