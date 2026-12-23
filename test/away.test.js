import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { AWAY_GRACE } from '../shared/constants.js';
import { startServer } from '../server/index.js';
import { advance, cmd, liveGame, newGame, place } from './helpers.js';
import { waitFor } from './wait.js';

const TOKEN = 'token-of-a-phone';
// a live round with a (outlaws, has a token) and b, c, d
const live = () => { const s = liveGame({ freezeTime: 0.1, roundTime: 120, roundEndTime: 0.1, matchEndTime: 0.1, roundsToWin: 3 }); s.a.token = TOKEN; return s; };

test('a short drop: the cowboy stays in the round, and coming back is the same one, with place, health and guns', () => {
  const { game, a } = live(); game.applyDamage(null, a, 40, false, 'fire'); const at = [a.x, a.z], guns = a.weapons;
  game.dropPlayer(a.id); advance(game, 5);
  assert.equal(game.players.get(a.id), a, 'still standing there'); assert.equal(a.alive, true);
  const r = game.addPlayer('whoever', TOKEN, null, { touch: true });
  assert.equal(r.player, a); assert.deepEqual([a.alive, a.hp, a.x, a.z, a.touch], [true, 60, ...at, true]); assert.equal(a.weapons, guns);
  assert.equal([...game.players.values()].filter(p => p.token === TOKEN).length, 1);
  advance(game, AWAY_GRACE + 1); assert.equal(game.players.get(a.id), a, 'the clock stopped when he came back');
});
test('who stays away too long leaves the round, and comes back later with the score, dead', () => {
  const { game, a } = live(); a.kills = 3; game.dropPlayer(a.id);
  advance(game, AWAY_GRACE - 0.5); assert.ok(game.players.has(a.id));
  advance(game, 1); assert.equal(game.players.has(a.id), false);
  const back = game.addPlayer('A', TOKEN).player; assert.deepEqual([back.kills, back.alive], [3, false]);
});
test('an absent cowboy can be shot, does nothing by himself, and is marked on the scoreboard', () => {
  const { game, a, b } = live(); place(b, 0, -10, Math.PI);
  game.queueInput(a.id, cmd(5, { use: true, keys: { f: true } })); game.dropPlayer(a.id);
  const z = a.z; advance(game, 0.5); assert.ok(Math.abs(a.z - z) < 1e-6, 'the inputs that were still waiting are gone'); assert.equal(a.using, false);
  assert.equal(game.rosterList().find(p => p.id === a.id).away, true); assert.equal('away' in game.rosterList().find(p => p.id === b.id), false);
  game.applyDamage(b, a, 999, false, 'revolver'); assert.equal(a.alive, false); assert.equal(b.kills, 1);
});
test('the dynamite does not wait for an absent carrier: it drops, he does not pick it up again, a mate can', () => {
  const { game, a, c } = live(); game.bomb.state = 'carried'; game.bomb.carrier = a.id;
  game.dropPlayer(a.id); advance(game, 1); assert.equal(game.bomb.state, 'dropped');
  place(c, a.x, a.z); advance(game, 0.1); assert.equal(game.bomb.carrier, c.id);
});
test('nobody left but absent people: the round stands still, and goes on where it was', () => {
  const game = newGame({ freezeTime: 0.1, roundTime: 120, roundsToWin: 3 });
  const a = game.addPlayer('A', TOKEN).player; game.addBot('lawmen'); game.startMatch(); advance(game, 0.3);
  game.dropPlayer(a.id); const left = game.rounds.timeLeft; advance(game, 30);
  assert.equal(game.rounds.timeLeft, left); assert.equal(game.addPlayer('A', TOKEN).player, a); assert.equal(a.alive, true);
  advance(game, 1); assert.ok(game.rounds.timeLeft < left);
  game.dropPlayer(a.id); advance(game, 91); assert.equal(game.phase, 'lobby'); assert.equal(game.players.has(a.id), false, 'nobody is held over into the lobby');
});
test('in the lobby, when dead, and without a token there is nothing to hold; a kick is final', () => {
  const lobby = newGame(); const l = lobby.addPlayer('L', TOKEN).player; lobby.dropPlayer(l.id); assert.equal(lobby.players.size, 0);
  const { game, a, b, c } = live(); game.dropPlayer(b.id); assert.equal(game.players.has(b.id), false, 'no token: nobody could claim him');
  c.token = 'token-of-c'; game.applyDamage(null, c, 999, false, 'fire'); game.dropPlayer(c.id); assert.equal(game.players.has(c.id), false);
  game.dropPlayer(a.id); assert.equal(game.kickPlayer(a.id), true); assert.equal(game.addPlayer('A', TOKEN).reason, 'kicked');
});

const join = (srv, name, opts) => new Promise(resolve => {
  const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, opts), msgs = [];
  ws.on('message', d => { const m = JSON.parse(d.toString()); msgs.push(m); if (m.t === 'welcome') resolve({ ws, msgs, id: m.id }); });
  ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name, token: `token-of-${name}` }))); ws.on('error', () => {});
});
test('over the network: the socket dies in a live round, the next one gets the same cowboy; the host can kick an absent one', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', config: { freezeTime: 0.1, roundTime: 60 }, log: () => {} });
  try {
    const a = await join(srv, 'Alice'); await join(srv, 'Bobby'); srv.game.startMatch();
    await waitFor(() => srv.game.phase === 'live'); const hero = srv.game.players.get(a.id); hero.hp = 55;
    a.ws.terminate(); await waitFor(() => hero.away !== null, { what: 'the server to notice' });
    const again = await join(srv, 'Alice'); assert.equal(again.id, a.id); assert.deepEqual([hero.away, hero.hp, hero.alive], [null, 55, true]);
    await waitFor(() => again.msgs.some(m => m.t === 'snap'), { what: 'snapshots after coming back' });
    again.ws.terminate(); await waitFor(() => hero.away !== null); assert.equal(srv.net.kick(a.id), true); assert.equal(srv.game.players.has(a.id), false);
  } finally { await srv.close(); }
});
