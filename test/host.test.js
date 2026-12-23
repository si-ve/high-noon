import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { newGame } from './helpers.js';
import { startServer } from '../server/index.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('setConfig validates everything before applying anything', () => {
  const g = newGame();
  assert.equal(g.setConfig({ roundTime: 90, freezeTime: 10, bombTime: 30, roundsToWin: 5 }).ok, true);
  assert.deepEqual([g.cfg.roundTime, g.cfg.freezeTime, g.cfg.bombTime, g.rounds.cfg.roundsToWin], [90, 10, 30, 5]);
  assert.deepEqual(g.setConfig({ roundTime: 100, bombTime: 5 }), { ok: false, reason: 'invalid' }); assert.equal(g.cfg.roundTime, 90);
  assert.equal(g.setConfig({ roundTime: 'x' }).ok, false); assert.equal(g.setConfig({}).ok, true);
});
test('moveToTeam: host may unbalance teams, only in the lobby', () => {
  const g = newGame(); const a = g.addPlayer('A').player, b = g.addPlayer('B').player;
  assert.equal(g.moveToTeam(b.id, 'outlaws').ok, true); assert.equal(b.team, 'outlaws'); assert.equal(g.snapshotFor(b.id).me.team, 'outlaws');
  assert.equal(g.moveToTeam(999, 'outlaws').reason, 'unknown-player'); assert.equal(g.moveToTeam(a.id, 'pirates').reason, 'invalid');
  g.startMatch(); assert.equal(g.moveToTeam(a.id, 'lawmen').reason, 'not-in-lobby');
});
test('shuffleTeams keeps teams balanced, only in the lobby', () => {
  const g = newGame(); for (let i = 0; i < 7; i++) g.addPlayer('P' + i);
  for (const p of g.players.values()) p.team = 'outlaws';
  assert.equal(g.shuffleTeams().ok, true);
  const c = g.teamCounts(); assert.equal(Math.abs(c.outlaws - c.lawmen), 1);
  g.startMatch(); assert.equal(g.shuffleTeams().reason, 'not-in-lobby');
});
test('one lost ping is no reason to throw anybody out: the connection must miss two in a row', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', heartbeatMs: 200, log: () => {} });
  try {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, { autoPong: false }); let n = 0, closed = false;
    ws.on('open', () => ws.send(JSON.stringify({ t: 'join', name: 'Flaky' }))); ws.on('close', () => { closed = true; }); ws.on('error', () => {});
    ws.on('ping', () => { if (++n % 2 === 0) ws.pong(); });                // every other ping is lost
    await sleep(1500); assert.ok(n >= 5, `pings seen: ${n}`); assert.equal(closed, false); assert.equal(srv.game.players.size, 1);
    ws.terminate();
  } finally { await srv.close(); }
});
test('heartbeat removes a silent dead connection; a live one stays; admin routes work', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', heartbeatMs: 150, log: () => {} });
  const join = (name, opts) => new Promise(r => { const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`, opts); ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', name })); r(ws); }); ws.on('error', () => {}); });
  const post = (p, body) => fetch(`http://127.0.0.1:${srv.port}/api/admin/${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  try {
    const ghost = await join('Ghost', { autoPong: false }), live = await join('Live');
    await sleep(700); for (let i = 0; i < 40 && srv.game.players.size > 1; i++) await sleep(50);      // longer on a busy machine
    assert.deepEqual([...srv.game.players.values()].map(p => p.name), ['Live']);
    assert.equal((await post('config', { bombTime: 45, roundTime: 100 })).ok, true);
    const id = [...srv.game.players.keys()][0];
    assert.equal((await post('team', { id, team: 'lawmen' })).ok, true);
    assert.equal((await post('shuffle', {})).ok, true);
    const st = await (await fetch(`http://127.0.0.1:${srv.port}/api/admin/state`)).json();
    assert.equal(st.config.bombTime, 45); assert.equal(st.config.roundTime, 100);
    live.close(); ghost.terminate();
  } finally { await srv.close(); }
});
