import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';
import { createHttpHandler } from '../server/http.js';
import { computeAwards } from '../server/awards.js';
import { createLeaderboard } from '../server/leaderboard.js';
import { awardText } from '../public/js/logic.js';
import { liveGame, advance, place } from './helpers.js';
import { createDecoder } from '../shared/wire.js';

const stats = (name, o = {}) => ({ id: name, name, team: 'outlaws', kills: 0, deaths: 0, headshots: 0, shots: 0, shotsHit: 0, plants: 0, defuses: 0, kegKills: 0, ...o });
const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-')), 'data', 'leaderboard.json');

test('awards go to the best in each discipline, and only if someone did it', () => {
  const awards = computeAwards([stats('Ann', { kills: 5, headshots: 1, plants: 1 }), stats('Ben', { kills: 5, headshots: 3, defuses: 2, deaths: 4 })]);
  const by = Object.fromEntries(awards.map(a => [a.title, a]));
  assert.equal(by.Deadeye.name, 'Ben'); assert.equal(by.Deadeye.value, 3);
  assert.equal(by.Gunslinger.name, 'Ann', 'on a tie the first one keeps it');
  assert.equal(by['Demolition expert'].name, 'Ben');
  assert.equal(by['Boot Hill regular'].name, 'Ben');
  assert.equal(by['Powder monkey'], undefined, 'nobody used a keg');
});
test('the Sharpshooter is who hits with the largest share of his shots, not who fires most; a handful of shots is no proof', () => {
  const lucky = stats('Lucky', { shots: 3, shotsHit: 3 }), sprayer = stats('Sprayer', { shots: 200, shotsHit: 40, headshots: 9 }), careful = stats('Careful', { shots: 20, shotsHit: 13 });
  const best = computeAwards([lucky, sprayer, careful]).find(a => a.title === 'Sharpshooter');
  assert.deepEqual([best.name, best.value, best.unit], ['Careful', 65, '%']);
  assert.equal(awardText(best), 'Sharpshooter: Careful — 65% of shots hit');
  assert.equal(computeAwards([lucky]).some(a => a.title === 'Sharpshooter'), false);
});
test('a shot counts once, however many pellets fly, and as a hit only on an enemy', () => {
  const { game, a, b, c } = liveGame(); const shoot = () => { a.nextFireAt = 0; game.tryFire(a); };
  a.weapons.shotgun = { mag: 2, reserve: 0 }; a.current = 'shotgun'; b.hp = 5000; place(b, 0, -4);
  shoot(); assert.deepEqual([a.shots, a.shotsHit], [1, 1], 'all the pellets are one shot');
  place(b, 20, -4); shoot(); assert.deepEqual([a.shots, a.shotsHit], [2, 1], 'a miss');
  a.current = 'revolver'; c.hp = 5000; place(c, 0, -4); shoot(); assert.deepEqual([a.shots, a.shotsHit], [3, 1], 'a comrade is no hit');
  a.current = 'knife'; shoot(); assert.equal(a.shots, 3, 'a blade is not a shot');
  a.current = 'revolver'; game.stopMatch(); shoot(); assert.equal(a.shots, 3, 'the warm-up does not count');
  game.startMatch(); assert.deepEqual([a.shots, a.shotsHit], [0, 0], 'a new match, a clean sheet');
});
test('a win in the hall of fame counts by the rounds somebody was there for', () => {
  const board = createLeaderboard();
  board.record([stats('All', { rounds: 10 }), stats('Late', { rounds: 1 }), stats('Lost', { rounds: 10, team: 'lawmen' })], 'outlaws', 10);
  assert.deepEqual(board.top().map(e => [e.name, e.wins]), [['All', 1], ['Late', 0.1], ['Lost', 0]]);
  for (let i = 0; i < 2; i++) board.record([stats('Late', { rounds: 1 })], 'outlaws', 3);
  assert.equal(board.top().find(e => e.name === 'Late').wins, 0.8, 'shown to one decimal: 0.1 + 0.33 + 0.33');
});
test('the game counts the rounds everybody played, also for who has left', () => {
  const { game, a, d } = liveGame(); let report = null;
  game.onMatchEnd = (players, winner, rounds) => { report = { rounds, by: Object.fromEntries(players.map(p => [p.name, p.rounds])) }; };
  const win = () => { for (const p of game.players.values()) if (p.team === 'lawmen') game.applyDamage(a, p, 999, false, 'revolver'); advance(game, 0.05); };
  win(); d.token = 'token-of-d'; game.removePlayer(d.id); game.players.delete(d.id);
  for (let i = 0; i < 60 && game.phase !== 'live'; i++) advance(game, 0.05);
  game.addPlayer('Late'); win(); advance(game, 0.2);
  assert.equal(report.rounds, 2); assert.equal(report.by.A, 2); assert.equal(report.by.D, 1, 'left after one');
});
test('headshots and keg kills count against enemies, inside a match', () => {
  const { game, a, b, c, d } = liveGame();
  game.applyDamage(a, b, 999, true, 'revolver');
  game.applyDamage(a, c, 999, true, 'keg');                 // a teammate
  game.applyDamage(a, d, 999, false, 'keg');
  assert.equal(a.headshots, 1); assert.equal(a.kegKills, 1);
  game.stopMatch(); game.applyDamage(a, a, 999, true, 'revolver');
  game.startMatch(); assert.equal(a.headshots, 0); assert.equal(a.kegKills, 0);
});
test('a finished match carries awards and reports everyone who played, also those who left', () => {
  const { game, a, b, d } = liveGame();
  const reports = []; game.onMatchEnd = (players, winner) => reports.push({ names: players.map(p => p.name).sort(), winner });
  d.token = 'token-of-d'; game.removePlayer(d.id);
  const seen = [];
  for (let round = 0; round < 4 && !reports.length; round++) {
    game.applyDamage(a, b, 999, true, 'revolver');
    for (let i = 0; i < 40; i++) { advance(game, 0.05); seen.push(...game.drainEvents().filter(e => e.type === 'matchWon')); if (game.phase === 'live' && b.alive) break; }
  }
  assert.equal(seen.length, 1); assert.ok(seen[0].awards.some(x => x.title === 'Deadeye' && x.name === 'A'));
  assert.deepEqual(reports, [{ names: ['A', 'B', 'C', 'D'], winner: 'outlaws' }]);
});
test('the leaderboard adds up matches, survives a restart and can be reset', () => {
  const file = tmpFile(), board = createLeaderboard(file);
  board.record([stats('Ann', { kills: 3, deaths: 1, headshots: 2 }), stats('Ben', { team: 'lawmen', kills: 9 })], 'outlaws');
  board.record([stats('ann', { kills: 1 }), stats('__proto__', { team: 'lawmen' })], 'outlaws');
  const again = createLeaderboard(file);
  assert.deepEqual(again.top()[0], { name: 'ann', matches: 2, wins: 2, kills: 4, deaths: 1, headshots: 2 });
  assert.deepEqual(again.top().map(e => e.name), ['ann', 'Ben', '__proto__'], 'wins first, then kills');
  again.reset(); assert.deepEqual(createLeaderboard(file).top(), []);
});
test('two people with the same name stay apart, one person who renames stays one, and no token is shown', () => {
  const file = tmpFile(), board = createLeaderboard(file);
  board.record([{ ...stats('Ann', { kills: 5 }), token: 'tok-1' }, { ...stats('ann', { team: 'lawmen', kills: 2 }), token: 'tok-2' }], 'outlaws');
  board.record([{ ...stats('Annie', { kills: 1 }), token: 'tok-1' }], 'outlaws');
  const top = createLeaderboard(file).top();
  assert.deepEqual(top.map(e => [e.name, e.matches, e.kills]), [['Annie', 2, 6], ['ann', 1, 2]]);
  assert.ok(!JSON.stringify(top).includes('tok-') && top.every(e => !('id' in e)));
  board.record([{ ...stats('Zed'), token: 'tok-9' }], 'outlaws');
  assert.ok(!fs.readFileSync(file, 'utf8').includes('tok-'), 'only a hash reaches the file');
});
test('an old name-only entry is taken over by the first token with that name', () => {
  const file = tmpFile(); fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify([{ name: 'Old', matches: 3, wins: 1, kills: 9, deaths: 2, headshots: 0 }]));
  const board = createLeaderboard(file);
  board.record([{ ...stats('old', { kills: 1 }), token: 'tok-5' }], 'outlaws');
  assert.deepEqual(board.top().map(e => [e.name, e.matches, e.kills]), [['old', 4, 10]]);
});
test('a damaged leaderboard file is set aside, not overwritten', () => {
  const file = tmpFile(); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, '{not json');
  assert.deepEqual(createLeaderboard(file).top(), []);
  assert.equal(fs.readFileSync(file + '.bak', 'utf8'), '{not json');
});
test('the big screen watches without playing and never learns who carries the dynamite', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {}, config: { freezeTime: 3 } });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const open = first => new Promise(resolve => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`), msgs = [];
    const decode = createDecoder(); ws.on('message', d => msgs.push(decode(JSON.parse(d.toString()))));
    ws.on('open', () => { ws.send(JSON.stringify(first)); resolve({ ws, msgs, snaps: () => msgs.filter(m => m.t === 'snap') }); });
  });
  try {
    const screen = await open({ t: 'watch' }), player = await open({ t: 'join', name: 'Solo' });
    await sleep(200);
    assert.equal(srv.game.players.size, 1, 'the screen is not a player');
    srv.game.startMatch(); await sleep(200);
    const [solo] = srv.game.players.values();
    srv.game.events.push({ type: 'smoke', only: solo.team, id: solo.id }); await sleep(200);
    assert.ok(player.snaps().some(s => s.ev.some(e => e.type === 'smoke')), 'the team hears it');
    const snap = screen.snaps().at(-1);
    assert.equal(snap.phase, 'freeze'); assert.equal(snap.me, undefined); assert.equal(snap.players.length, 1);
    assert.equal(snap.bomb.carrier, null); assert.equal(snap.bomb.x, undefined);
    assert.ok(screen.msgs.some(m => m.t === 'roster' && m.players.some(p => p.name === 'Solo')));
    assert.ok(!screen.snaps().some(s => s.ev.some(e => e.type === 'smoke')), 'what is for one team stays with it');
    const late = await open({ t: 'watch' }); await sleep(100);
    assert.ok(late.msgs.some(m => m.t === 'roster' && m.players.length === 1), 'a screen opened later knows the names');
  } finally { await srv.close(); }
});
test('screen page and leaderboard are for the host machine only', () => {
  const h = createHttpHandler({ game: {}, net: {}, board: createLeaderboard(null), rootDir: process.cwd() });
  for (const [url, method] of [['/screen', 'GET'], ['/api/admin/leaderboard', 'GET'], ['/api/admin/leaderboard-reset', 'POST']]) {
    let status = 0; const res = { writeHead: s => { status = s; }, end() {}, setHeader() {} };
    h({ url, method, socket: { remoteAddress: '192.168.1.5' }, headers: {}, on() {}, destroy() {} }, res); assert.equal(status, 403, url);
  }
});
