// Regressions for the findings of the branch review.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { createInterpolator } from '../public/js/interpolation.js';
import { advance, cmd, liveGame, newGame, FAST } from './helpers.js';
import { createDecoder } from '../shared/wire.js';

const at = x => [{ id: 1, x, y: 0, z: 0, yaw: 0, pitch: 0 }];

test('a long pause does not pile up snapshots, and movement carries on after it', () => {
  const interp = createInterpolator();
  for (let i = 0; i < 30; i++) interp.push(i * 33, at(1), 1000 + i * 33);
  let now = 2000;
  for (let i = 0; i < 20000; i++, now += 33) interp.push(957, at(1), now);           // paused: the server time stands still
  assert.ok(interp.size <= 64, 'buffered ' + interp.size);
  for (let i = 1; i <= 10; i++) interp.push(957 + i * 33, at(1 + i), now + i * 33);
  assert.ok(interp.sample(now + 330).get(1).x > 7, 'still showing the past: ' + interp.sample(now + 330).get(1).x);
});
test('a restarted server (its clock starts again) replaces the old picture', () => {
  const interp = createInterpolator();
  for (let i = 0; i < 30; i++) interp.push(3600000 + i * 33, at(1), 1000 + i * 33);
  for (let i = 0; i < 30; i++) interp.push(i * 33, at(5), 5000 + i * 33);
  assert.equal(interp.sample(5000 + 29 * 33).get(1).x, 5);
  assert.ok(interp.size <= 32, 'buffered ' + interp.size);
});

test('if everybody drops at once the match waits for them', () => {
  const { game, a, b, c, d } = liveGame({ ...FAST, roundTime: 200 });
  a.token = 'token-of-a'; a.money = 4000; a.kills = 3;
  for (const p of [b, c, d, a]) game.removePlayer(p.id);
  assert.notEqual(game.phase, 'lobby', 'ended at once');
  const left = game.rounds.timeLeft; advance(game, 20);
  assert.equal(game.rounds.timeLeft, left, 'the clock ran with nobody there');
  const back = game.addPlayer('A', 'token-of-a').player;
  assert.equal(back.money, 4000); assert.equal(back.kills, 3);
  advance(game, 0.1); assert.ok(game.rounds.timeLeft < left || game.phase !== 'live', 'stayed frozen');
});
test('…but not for ever', () => {
  const { game, a, b, c, d } = liveGame();
  a.token = 'token-of-a';
  for (const p of [b, c, d, a]) game.removePlayer(p.id);
  advance(game, 91);
  assert.equal(game.phase, 'lobby');
});

test('the wanted star is gone once the match is over', () => {
  const { game, a } = liveGame();
  a.wanted = true; game.stopMatch();
  assert.equal(a.wanted, false);
});
test('a right-click while the guns are blocked does not fire later by itself', () => {
  const { game, a } = liveGame({ ...FAST, roundTime: 200 });
  const mag = () => a.weapons.revolver.mag;
  a.whiskey = 1; a.hp = 40;
  game.queueInput(a.id, cmd(1, { drink: true })); game.tick();
  game.queueInput(a.id, cmd(2, { alt: true })); advance(game, 3);
  assert.equal(mag(), 6, 'fanned after drinking');
  Object.assign(game.showdown, { active: true, called: false, until: game.time + 1, ids: [a.id, a.id] });
  game.queueInput(a.id, cmd(3, {})); game.tick();
  game.queueInput(a.id, cmd(4, { alt: true })); advance(game, 3);
  assert.equal(mag(), 6, 'fanned at DRAW');
});
test('rejoining in buy time does not protect the guns from the next death', () => {
  const game = newGame({ ...FAST, freezeTime: 1, roundsToWin: 5 });
  const [a, b] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n, 'token-of-' + n + '123').player);
  game.startMatch(); a.weapons.rifle = { mag: 8, reserve: 32 };
  game.removePlayer(a.id);
  const back = game.addPlayer('A', 'token-of-A123').player;
  assert.ok(back.weapons.rifle, 'rifle is back');
  advance(game, 1.2); assert.equal(game.phase, 'live');
  game.applyDamage(b, back, 999, false, 'revolver');
  const round = game.rounds.round;
  for (let i = 0; i < 2000 && !(game.rounds.round > round); i++) { game.tick(); if (game.phase === 'live') game.rounds.timeLeft = 0; }
  assert.equal(back.weapons.rifle, undefined);
});
test('watching quietly while dead does not hand the dynamite to a bot', () => {
  const game = newGame({ ...FAST, roundTime: 200 });
  const person = game.addPlayer('Ann').player;
  game.addPlayer('Ben'); game.addBot('outlaws');
  game.startMatch(); advance(game, 0.2);
  person.alive = false; advance(game, 2);                 // short: the round must not end under us
  person.alive = true;
  assert.ok(person.idle < 1, 'counted as away for ' + person.idle.toFixed(0) + ' s');
});
test('shuffling shares out the people, then the bots', () => {
  let n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const game = newGame(); let x = seed; game.rng = () => (x = (x * 16807) % 2147483647) / 2147483647;
    const people = ['A', 'B', 'C', 'D'].map(name => game.addPlayer(name).player);
    for (let i = 0; i < 4; i++) game.addBot();
    game.shuffleTeams();
    if (people.filter(p => p.team === 'outlaws').length !== 2) n++;
    assert.equal(game.teamCounts().outlaws, 4);
  }
  assert.equal(n, 0, n + ' of 40 shuffles were lopsided');
});
test('a person can join the other side by swapping places with a bot', () => {
  const game = newGame();
  const ann = game.addPlayer('Ann').player, bot = game.addBot().player;
  const [from, to] = [ann.team, bot.team];
  assert.equal(game.switchTeam(ann.id, to).ok, true);
  assert.equal(ann.team, to); assert.equal(bot.team, from);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function withServer(fn) {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  const open = () => new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), msgs = [];
    ws.on('error', () => {}); const decode = createDecoder(); ws.on('message', d => msgs.push(decode(JSON.parse(d.toString()))));
    ws.on('open', () => { ws.send(JSON.stringify({ t: 'join', name: 'Tom', token: 'token-of-tom' })); resolve({ ws, msgs }); });
  });
  try { await fn(srv, open); } finally { await srv.close(); }
}
test('rejoining takes over the seat of a connection that stopped answering', () => withServer(async (srv, open) => {
  const first = await open(); await sleep(150);
  first.ws.pause();                                                   // the Wi-Fi is gone: nothing gets through
  const second = await open(); await sleep(1600);
  assert.deepEqual([...srv.game.players.values()].map(p => p.name), ['Tom']);
  assert.ok(second.msgs.some(m => m.t === 'welcome'));
  first.ws.terminate();
}));
test('a second window of the same browser is its own player', () => withServer(async (srv, open) => {
  await open(); await sleep(150);
  const second = await open(); await sleep(600);
  assert.equal(srv.game.players.size, 2);
  assert.ok(second.msgs.some(m => m.t === 'welcome'));
}));
