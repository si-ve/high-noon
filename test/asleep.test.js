// A page that is open but sends nothing (a locked phone, another tab in front) still answers pings, so its cowboy used to stand in
// the match as a living target. After half a minute he falls asleep: out of the round, still on the scoreboard, back at the first sign of life.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { QUIET_LIMIT } from '../shared/constants.js';
import { createHost } from '../server/host.js';
import { startServer } from '../server/index.js';
import { scoreName, wakeText } from '../public/js/logic.js';
import { advance, cmd, liveGame, newGame, place } from './helpers.js';
import { waitFor } from './wait.js';

const LONG = { freezeTime: 0.1, roundTime: 120, roundEndTime: 0.1, matchEndTime: 0.1, roundsToWin: 3 };
const row = (game, p) => game.rosterList().find(r => r.id === p.id);

test('half a minute is the limit', () => { assert.equal(QUIET_LIMIT, 30); });
test('who falls asleep is no longer in the round, but keeps his place, side and score', () => {
  const { game, a, b } = liveGame(LONG); a.kills = 3; const side = a.team;
  game.fallAsleep(a.id);
  assert.equal(a.alive, false); assert.equal(b.kills, 0, 'nobody gets a kill for it'); assert.equal(a.deaths, 0);
  assert.equal(game.players.get(a.id), a); assert.deepEqual([a.kills, a.team], [3, side]);
  assert.equal(row(game, a).asleep, true); assert.equal('asleep' in row(game, b), false);
});
test('the round does not wait for sleepers: the other side wins when only they are left', () => {
  const { game, a, c } = liveGame(LONG); game.applyDamage(null, c, 999, false, 'fire'); game.fallAsleep(a.id); game.tick();
  assert.equal(game.phase, 'roundEnd'); assert.equal(game.rounds.score.lawmen, 1);
});
test('the dynamite of a sleeper is on the ground for the others', () => {
  const { game, a, c } = liveGame(LONG); game.bomb.state = 'carried'; game.bomb.carrier = a.id; game.fallAsleep(a.id);
  assert.equal(game.bomb.state, 'dropped'); place(c, a.x, a.z); advance(game, 0.1); assert.equal(game.bomb.carrier, c.id);
});
test('he sleeps through the rounds and gets no part in them, and wakes up in buy time with the guns he had', () => {
  const { game, a, b, d } = liveGame({ ...LONG }); game.cfg.freezeTime = 5; a.weapons.rifle = { ammo: 3, reserve: 9 }; const played = a.rounds;
  game.fallAsleep(a.id); for (const p of [b, d]) game.applyDamage(null, p, 999, false, 'fire');
  advance(game, 0.3); assert.equal(game.phase, 'freeze'); assert.equal(a.alive, false, 'not put on his feet while he sleeps'); assert.equal(a.rounds, played);
  game.wakeUp(a.id); assert.equal(a.alive, true); assert.ok(a.weapons.rifle, 'he still has it'); assert.equal('asleep' in row(game, a), false);
});
test('who wakes up in the middle of a round watches it to the end, like everybody who comes late', () => {
  const { game, a, b, d } = liveGame(LONG); game.fallAsleep(a.id); advance(game, 1); game.wakeUp(a.id); assert.equal(a.alive, false);
  for (const p of [b, d]) game.applyDamage(null, p, 999, false, 'fire'); advance(game, 0.3); assert.equal(a.alive, true, 'the next round has him again');
});
test('in a fight where the dead come back, a sleeper does not, until he wakes up', () => {
  const { game, a } = liveGame({ ...LONG, mode: 'deathmatch', matchTime: 300, killsToWin: 40 }); game.fallAsleep(a.id); advance(game, 10); assert.equal(a.alive, false);
  game.wakeUp(a.id); advance(game, 4); assert.equal(a.alive, true);
});
test('in the warm-up he is only out of the way: no place lost, not stood up again, and nobody starts a match for him', () => {
  const game = newGame(), host = createHost(game), [a, b] = ['A', 'B'].map(n => game.addPlayer(n).player); host.set({ autoStart: 2 });
  game.fallAsleep(a.id); for (let i = 0; i < 40 * 30; i++) { game.tick(1 / 30); host.tick(1 / 30); }
  assert.equal(game.phase, 'lobby', 'one of the two is asleep'); assert.equal(a.alive, false); assert.equal(b.alive, true); assert.equal(game.players.has(a.id), true);
  game.moveToTeam(a.id, 'lawmen'); assert.equal(a.alive, false, 'the host may still put him on a side');
  game.wakeUp(a.id); assert.equal(a.alive, true);
});
test('bots take the seats of sleepers, and leave again when they wake up', () => {
  const game = newGame(), host = createHost(game), [a] = ['A', 'B'].map(n => game.addPlayer(n).player); host.set({ botFill: 2 });
  const run = () => { for (let i = 0; i < 6 * 30; i++) { game.tick(1 / 30); host.tick(1 / 30); } return [...game.players.values()].filter(p => p.bot).length; };
  assert.equal(run(), 2); game.fallAsleep(a.id); assert.equal(run(), 3); game.wakeUp(a.id); assert.equal(run(), 2);
});
test('everybody asleep: the match stands still for a while and goes on when one of them is back', () => {
  const game = newGame(LONG), a = game.addPlayer('A').player; game.addBot('lawmen'); game.startMatch(); advance(game, 0.3);
  game.fallAsleep(a.id); const left = game.rounds.timeLeft; advance(game, 30); assert.equal(game.rounds.timeLeft, left);
  game.wakeUp(a.id); advance(game, 0.2); assert.notEqual(game.rounds.timeLeft, left);
  game.fallAsleep(a.id); advance(game, 91); assert.equal(game.phase, 'lobby');
});
test('a match started for people who are all asleep waits for the first of them', () => {
  const game = newGame({ ...LONG, freezeTime: 3 }), a = game.addPlayer('A').player; game.addBot('lawmen'); game.fallAsleep(a.id); game.startMatch(); advance(game, 10);
  assert.equal(game.phase, 'freeze'); game.wakeUp(a.id); assert.equal(a.alive, true, 'the host was only on the admin page');
});
test('his connection goes too: what he had is kept for him', () => {
  const { game, a } = liveGame(LONG); a.token = 'token-of-a-phone'; a.weapons.rifle = { ammo: 3, reserve: 9 }; a.kills = 2; game.fallAsleep(a.id); game.dropPlayer(a.id);
  const back = game.addPlayer('A', 'token-of-a-phone').player; assert.equal(back.kills, 2); assert.ok(back.weapons.rifle); assert.equal('asleep' in row(game, back), false);
});

const join = (srv, name) => new Promise(resolve => {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), msgs = [];
  ws.on('message', d => { const m = JSON.parse(d.toString()); msgs.push(m); if (m.t === 'welcome') resolve({ ws, msgs, id: m.id, say: () => ws.send(JSON.stringify({ t: 'input', ...cmd(1) })) }); });
  ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name, token: `token-of-${name}` }))); ws.on('error', () => {});
});
test('over the network: only a page that says nothing falls asleep, it stays connected, and its first word wakes it', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', quietMs: 400, config: { freezeTime: 0.1, roundTime: 60 }, log: () => {} });
  let talk;
  try {
    const quiet = await join(srv, 'Quiet'), busy = await join(srv, 'Busy'); talk = setInterval(busy.say, 50);
    const who = id => srv.game.players.get(id);
    await waitFor(() => who(quiet.id).asleep, { what: 'the quiet one to fall asleep' });
    assert.equal(who(busy.id).asleep, false); assert.equal(quiet.ws.readyState, 1);
    quiet.say(); await waitFor(() => !who(quiet.id).asleep, { what: 'it to wake up' }); assert.equal(who(quiet.id).alive, true);
    await waitFor(() => quiet.msgs.some(m => m.t === 'snap' && m.ev?.some(e => e.type === 'awake')), { what: 'the page to be told' });
    assert.equal(busy.msgs.some(m => m.ev?.some(e => e.type === 'awake')), false, 'nobody else is');
  } finally { clearInterval(talk); await srv.close(); }
});
test('people read who sleeps, who has lost the connection and who is dead', () => {
  const p = { name: 'Ann', alive: false };
  assert.equal(scoreName({ ...p, asleep: true, touch: true }), '💤 📱 Ann (asleep)'); assert.equal(scoreName({ ...p, away: true }), '☠ Ann (reconnecting…)');
  assert.equal(scoreName(p), '☠ Ann'); assert.equal(scoreName({ ...p, alive: true }), 'Ann');
  assert.equal(wakeText({ playing: true }), 'Welcome back!'); assert.match(wakeText({ playing: false }), /next round/); assert.match(wakeText({ playing: false, comesBack: true }), /in a moment/);
});
