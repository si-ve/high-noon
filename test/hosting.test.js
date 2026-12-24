// The evening runs by itself: maps in turn, a start when enough people are there, bots for the empty seats, settings that
// survive a restart, and a way to the smaller side between rounds.
import { test, after } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { AUTO_START_DELAY, createHost } from '../server/host.js';
import { startServer } from '../server/index.js';
import { TICK_DT } from '../shared/constants.js';
import { mayChangeSides } from '../public/js/logic.js';
import { advance, newGame } from './helpers.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'highnoon-host-')); after(() => fs.rmSync(dir, { recursive: true, force: true }));
const run = (game, host, seconds) => { for (let i = 0; i < Math.round(seconds / TICK_DT); i++) { game.tick(TICK_DT); host.tick(TICK_DT); } };
const town = (settings = {}, options) => { const game = newGame({ freezeTime: 0.2, roundTime: 30, roundEndTime: 0.1, matchEndTime: 0.1, roundsToWin: 3 }), host = createHost(game, options); if (Object.keys(settings).length) assert.equal(host.set(settings).ok, true); return { game, host }; };
const sides = game => game.teamCounts(), bots = game => [...game.players.values()].filter(p => p.bot).length;

test('nothing happens by itself until the host asks for it', () => {
  const { game, host } = town(); game.addPlayer('A'); game.addPlayer('B'); const map = game.map; run(game, host, 20);
  assert.equal(game.phase, 'lobby'); game.startMatch(); game.stopMatch(); run(game, host, 1); assert.equal(game.map, map); assert.equal(game.players.size, 2);
});
test('auto-start: when enough people are there, after a countdown everybody sees; bots do not count, and leaving stops it', () => {
  const { game, host } = town({ autoStart: 2 }); game.addPlayer('A'); game.addBot(); run(game, host, AUTO_START_DELAY + 2); assert.equal(game.phase, 'lobby');
  const b = game.addPlayer('B').player; game.drainEvents(); run(game, host, 2); const seen = game.drainEvents().filter(e => e.type === 'autostart').map(e => e.seconds);
  assert.ok(seen.includes(AUTO_START_DELAY) && seen.includes(AUTO_START_DELAY - 1), `countdown: ${seen}`);
  game.removePlayer(b.id); run(game, host, AUTO_START_DELAY + 2); assert.equal(game.phase, 'lobby', 'called off');
  game.addPlayer('C'); run(game, host, AUTO_START_DELAY - 0.5); assert.equal(game.phase, 'lobby', 'the countdown begins again'); run(game, host, 1); assert.notEqual(game.phase, 'lobby');
});
test('the maps in order, each with its own number of rounds, one after every match', () => {
  const { game, host } = town({ rotation: 'order', playlist: ['mine', 'creek', 'gulch'], rounds: { creek: 4 } }); game.addPlayer('A'); game.addPlayer('B');
  const seen = []; for (let i = 0; i < 4; i++) { game.startMatch(); run(game, host, 0.1); game.stopMatch(); run(game, host, 0.1); seen.push([game.map.id, game.cfg.roundsToWin]); }
  assert.deepEqual(seen, [['mine', 3], ['creek', 4], ['gulch', 3], ['mine', 3]]);
});
test('random maps: only from the list, and never the one just played', () => {
  let n = 0; const { game, host } = town({ rotation: 'random', playlist: ['gulch', 'mine', 'creek'] }, { rng: () => (n = (n + 0.37) % 1) }); game.addPlayer('A');
  let last = null; for (let i = 0; i < 12; i++) { game.startMatch(); run(game, host, 0.1); game.stopMatch(); run(game, host, 0.1); assert.notEqual(game.map.id, last); assert.ok(['gulch', 'mine', 'creek'].includes(game.map.id)); last = game.map.id; }
});
test('settings are checked before any is taken', () => {
  const { host } = town();
  for (const bad of [{ rotation: 'sometimes' }, { playlist: [] }, { playlist: ['atlantis'] }, { playlist: 'gulch' }, { autoStart: 17 }, { autoStart: 1.5 }, { botFill: 9 }, { rounds: { gulch: 0 } }, { rounds: { atlantis: 3 } }, { rounds: [3] }, null])
    assert.deepEqual(host.set(bad), { ok: false, reason: 'invalid' }, JSON.stringify(bad));
  assert.equal(host.set({ autoStart: 3, rotation: 'sometimes' }).ok, false); assert.equal(host.settings.autoStart, 0);
});
test('bots fill the seats and make room: people first, both sides the same size', () => {
  const { game, host } = town({ botFill: 3 }); run(game, host, 5); assert.equal(game.players.size, 0, 'an empty town stays empty');
  const people = [game.addPlayer('A').player]; run(game, host, 8); assert.deepEqual(sides(game), { outlaws: 3, lawmen: 3 }); assert.equal(bots(game), 5);
  for (const n of ['B', 'C', 'D']) { people.push(game.addPlayer(n).player); run(game, host, 3); }
  assert.deepEqual(sides(game), { outlaws: 3, lawmen: 3 }); assert.equal(bots(game), 2); assert.deepEqual(game.teamCounts(p => !p.bot), { outlaws: 2, lawmen: 2 }, 'the people are spread too');
  for (const n of ['E', 'F', 'G']) { game.addPlayer(n); run(game, host, 3); } assert.deepEqual(sides(game), { outlaws: 4, lawmen: 4 }, 'seven people: one bot evens it out');
});
test('in a running round the bots neither come nor go; they do in the next buy time', () => {
  const { game, host } = town({ botFill: 2 }); const a = game.addPlayer('A').player; game.addPlayer('B'); run(game, host, 5); game.cfg.freezeTime = 5; game.startMatch(); run(game, host, 6); assert.equal(game.phase, 'live');
  game.removePlayer(a.id); run(game, host, 3); assert.equal(game.players.size, 3); game.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]); game.rounds.phase = 'freeze'; game.rounds.timeLeft = 5; run(game, host, 2); assert.deepEqual(sides(game), { outlaws: 2, lawmen: 2 });
});
test('settings survive a restart, the map and the rounds too; a damaged file is put aside', async () => {
  const file = path.join(dir, 'data', 'settings.json'), start = () => startServer({ port: 0, host: '127.0.0.1', settingsFile: file, log: () => {} });
  const post = (srv, route, body) => fetch(`http://127.0.0.1:${srv.port}/api/admin/${route}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  let srv = await start(); assert.equal((await post(srv, 'config', { map: 'mine', roundsToWin: 6, bombTime: 33, botSkill: 'hard' })).ok, true); assert.equal((await post(srv, 'host', { rotation: 'random', autoStart: 4, playlist: ['mine', 'creek'], rounds: { creek: 5 } })).ok, true);
  assert.equal((await post(srv, 'host', { autoStart: 99 })).ok, false); await srv.close();
  srv = await start(); const st = await (await fetch(`http://127.0.0.1:${srv.port}/api/admin/state`)).json();
  assert.deepEqual([st.config.map, st.config.roundsToWin, st.config.bombTime, st.config.botSkill], ['mine', 6, 33, 'hard']); assert.deepEqual(st.host, { rotation: 'random', autoStart: 4, playlist: ['mine', 'creek'], rounds: { creek: 5 }, botFill: 0, voteMode: false, voteTime: 15, evenTeams: false, night: false, voting: false }); await srv.close();
  fs.writeFileSync(file, '{ half'); const said = console.error; console.error = () => {}; try { srv = await start(); } finally { console.error = said; } assert.equal(srv.game.map.id, 'gulch'); assert.ok(fs.existsSync(file + '.bak')); await srv.close();
});

function uneven() {       // buy time of a match, four outlaws against two lawmen
  const game = newGame({ freezeTime: 5, roundTime: 30, roundsToWin: 3 }); const all = ['A', 'B', 'C', 'D', 'E', 'F'].map(n => game.addPlayer(n).player);
  all.forEach((p, i) => { p.team = i < 4 ? 'outlaws' : 'lawmen'; p.chose = true; }); game.startMatch(); return { game, all };
}
test('in buy time you may go to the smaller side, with your money and guns; not to the larger one, and not in a round', () => {
  const { game, all: [a, b, , , e] } = uneven(); a.money = 3000; game.buy(a.id, 'rifle'); const money = a.money;
  game.bomb.carrier = a.id; assert.equal(game.switchTeam(e.id, 'outlaws').reason, 'unbalanced');
  assert.equal(game.switchTeam(a.id, 'lawmen').ok, true); assert.equal(a.team, 'lawmen'); assert.equal(a.money, money); assert.ok(a.weapons.rifle); assert.ok(a.x > 0, 'at the spawn of the new side');
  assert.equal(game.players.get(game.bomb.carrier).team, 'outlaws', 'the dynamite stays with the outlaws'); assert.equal(game.switchTeam(b.id, 'lawmen').reason, 'unbalanced', 'three against three is even');
  advance(game, 5.2); assert.equal(game.phase, 'live'); assert.equal(game.switchTeam(b.id, 'lawmen').reason, 'not-now');
});
test('in buy time a bot trades places with you', () => {
  const game = newGame({ freezeTime: 5, roundTime: 30, roundsToWin: 3 }); const a = game.addPlayer('A').player, bot = game.addBot('lawmen').player; game.startMatch();
  assert.equal(game.switchTeam(a.id, 'lawmen').ok, true); assert.deepEqual([a.team, bot.team], ['lawmen', 'outlaws']); assert.equal(game.bomb.carrier, bot.id);
});
test('uneven sides: the bots even them out by themselves at the next buy time, people are never moved', () => {
  const game = newGame({ freezeTime: 5, roundTime: 30, roundsToWin: 3 }); for (const n of ['A', 'B']) game.addPlayer(n); for (let i = 0; i < 4; i++) game.addBot(); game.startMatch();
  for (const p of [...game.players.values()].filter(p => p.team === 'lawmen' && p.bot)) game.removePlayer(p.id); assert.deepEqual(sides(game), { outlaws: 3, lawmen: 1 });
  const people = [...game.players.values()].filter(p => !p.bot).map(p => [p.id, p.team]); game.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]); assert.deepEqual(sides(game), { outlaws: 2, lawmen: 2 });
  assert.deepEqual([...game.players.values()].filter(p => !p.bot).map(p => [p.id, p.team]), people);
  const { game: all } = uneven(); all.applyRoundEvents([{ type: 'phase', phase: 'freeze' }]); assert.deepEqual(sides(all), { outlaws: 4, lawmen: 2 });
});
test('a bot the host put on a side stays there: two friends against four bots is a choice, not an accident', () => {
  const game = newGame({ freezeTime: 5, roundTime: 30, roundsToWin: 3 }); game.addPlayer('A'); for (let i = 0; i < 3; i++) game.addBot('lawmen'); const moved = game.addBot().player; game.moveToTeam(moved.id, 'lawmen');
  game.startMatch(); assert.deepEqual(sides(game), { outlaws: 1, lawmen: 4 });
});
test('the button to change sides shows when it would work', () => {
  const r = (...teams) => teams.map((t, i) => ({ id: i + 1, team: t.replace('*', ''), ...(t.endsWith('*') && { bot: true }) })), O = 'outlaws', L = 'lawmen';
  assert.equal(mayChangeSides(r(O, L), 1, 'lobby'), true); assert.equal(mayChangeSides(r(O, O, O, L), 1, 'freeze'), true); assert.equal(mayChangeSides(r(O, O, L), 1, 'freeze'), false);
  assert.equal(mayChangeSides(r(O, L + '*'), 1, 'freeze'), true); assert.equal(mayChangeSides(r(O, O, O, L), 4, 'freeze'), false); assert.equal(mayChangeSides(r(O, O, O, L), 1, 'live'), false); assert.equal(mayChangeSides([], 1, 'freeze'), false);
});
