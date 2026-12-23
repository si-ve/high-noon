import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { createNav } from '../server/navmap.js';
import { startServer } from '../server/index.js';
import { MAP } from '../shared/map.js';
import { EYE_HEIGHT, MAX_PLAYERS, TICK_DT } from '../shared/constants.js';
import { guardPost, thinkBot } from '../server/bots.js';
import { advance, newGame, place, FAST, TEST_MAP } from './helpers.js';

const LONG = { ...FAST, roundTime: 120, bombTime: 60 };
const town = () => new Game({ config: LONG, map: MAP, rng: () => 0.5 });
const until = (game, seconds, done) => { for (let i = 0; i < seconds / TICK_DT; i++) { game.tick(TICK_DT); if (done()) return true; } return false; };

test('there is a way from every spawn to the plant site and between the sides', () => {
  const nav = createNav(MAP);
  for (const team of ['outlaws', 'lawmen']) for (const [x, , z] of MAP.spawns[team]) {
    for (const goal of [[0, -4], [0, 4], [-20, -17], [20, 17]]) {
      const path = nav.path([x, z], goal);
      assert.ok(path, `no path from ${x},${z} to ${goal}`);
      let from = [x, z];
      for (const step of path) { assert.ok(nav.clear(from, step), `path cuts through something ${from} -> ${step}`); from = step; }
      assert.ok(Math.hypot(from[0] - goal[0], from[1] - goal[1]) < 1, 'ends at the goal');
    }
  }
});
test('the host can add bots: they balance the teams and give up their place to people', () => {
  const game = newGame();
  const human = game.addPlayer('Ann').player;
  const bot = game.addBot().player;
  assert.notEqual(bot.team, human.team); assert.match(bot.name, /\(bot\)$/);
  assert.equal(game.roster().find(p => p.id === bot.id).bot, true);
  while (game.players.size < MAX_PLAYERS) assert.equal(game.addBot().ok, true);
  assert.equal(game.addBot().ok, false, 'full is full');
  const late = game.addPlayer('Late');
  assert.equal(late.ok, true, 'a person takes a bot’s place'); assert.equal(game.players.size, MAX_PLAYERS);
  assert.equal([...game.players.values()].filter(p => p.bot).length, MAX_PLAYERS - 2);
});
test('an outlaw bot carries the dynamite to the middle and plants it', () => {
  const game = town();
  const sheriff = game.addPlayer('Sheriff').player;              // lawman? the first player is an outlaw
  game.moveToTeam(sheriff.id, 'lawmen');
  const bot = game.addBot('outlaws').player;
  game.startMatch(); advance(game, 0.2);
  place(sheriff, 24, 22);                                        // hiding indoors
  assert.equal(game.bomb.carrier, bot.id);
  assert.ok(until(game, 40, () => game.bomb.state === 'planted'), `not planted: bot at ${bot.x.toFixed(1)},${bot.z.toFixed(1)}`);
});
test('a lawman bot walks over and defuses', () => {
  const game = town();
  const robber = game.addPlayer('Robber').player;
  const bot = game.addBot('lawmen').player;
  game.startMatch(); advance(game, 0.2);
  place(robber, -24, 22);
  Object.assign(game.bomb, { state: 'planted', carrier: null, x: 0, y: 0, z: -3, explodeAt: game.time + 60 });
  assert.ok(until(game, 45, () => game.bomb.state === 'defused'), `not defused: bot at ${bot.x.toFixed(1)},${bot.z.toFixed(1)}`);
});
test('with no dynamite down the Lawmen split up: one at each site, one in the Crossing', () => {
  const game = town();
  const robber = game.addPlayer('Robber').player;
  const bots = [1, 2, 3].map(() => game.addBot('lawmen').player);
  game.startMatch(); advance(game, 0.2);
  place(robber, 0, -26);
  until(game, 25, () => false);
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) <= r;
  assert.ok(bots.some(p => near(p, -19, 0, 11)), 'somebody at the Bank');
  assert.ok(bots.some(p => near(p, 19, 0, 12)), 'somebody at the Depot');
  assert.ok(bots.some(p => near(p, 0, 6, 9)), 'somebody in the Crossing');
});
test('a bot standing on the rails when the train is due steps off to the nearer side', () => {
  const game = town(), bot = game.addBot('lawmen').player;
  game.addPlayer('Robber');
  game.startMatch(); advance(game, 0.2);
  Object.assign(game.train, { warned: true });
  place(bot, 0, -0.6); until(game, 1.5, () => false);
  assert.ok(bot.z < -1.1, `still on the rails at z ${bot.z.toFixed(2)}`);
  place(bot, 0, 0.6); until(game, 1.5, () => false);
  assert.ok(bot.z > 1.1, `still on the rails at z ${bot.z.toFixed(2)}`);
});
test('bots shoot what they can see, after a moment, and never through walls', () => {
  const game = newGame(LONG);
  const target = game.addPlayer('Target').player;
  const bot = game.addBot('lawmen').player;
  const shots = () => game.drainEvents().filter(e => e.type === 'shot' && e.id === bot.id).length;
  game.startMatch(); advance(game, 0.2);
  place(target, 0, 8); place(bot, 0, 0, Math.PI); shots();        // the block at z=4..5 is between them
  advance(game, 0.3); assert.equal(shots(), 0, 'saw through a wall');
  // West is where this bot heads for its guard post, so the target is in front of it.
  place(target, -15, 0); place(bot, 0, 0, Math.PI / 2);
  advance(game, 0.3); assert.equal(shots(), 0, 'no reaction time');
  let hit = false;
  until(game, 3, () => { place(target, -15, 0); return (hit = target.hp < 100); });
  assert.ok(hit, 'never hit a standing target in front of it');
});
test('bots keep the peace during the warm-up', () => {
  const game = newGame();
  const target = game.addPlayer('Target').player;
  game.addBot('lawmen');
  place(target, -10, 0);
  advance(game, 4);
  assert.equal(game.drainEvents().filter(e => e.type === 'shot').length, 0);
});
test('bots buy a rifle when they can afford one', () => {
  const game = newGame({ ...FAST, freezeTime: 1 });
  game.addPlayer('Ann'); const bot = game.addBot().player;
  game.startMatch(); bot.money = 5000; advance(game, 0.5);
  assert.ok(bot.weapons.rifle, 'no rifle bought');
});
test('the match ends when the last person leaves; bots are not on the leaderboard', () => {
  const game = newGame();
  const ann = game.addPlayer('Ann').player; const bot = game.addBot().player;
  const reports = []; game.onMatchEnd = players => reports.push(players.map(p => p.name));
  game.startMatch(); advance(game, 0.2);
  game.rounds.score.outlaws = 5; game.rounds.lastWinner = 'outlaws'; game.rounds.phase = 'roundEnd'; game.rounds.timeLeft = 0;
  advance(game, TICK_DT);
  assert.deepEqual(reports, [['Ann']]);
  game.stopMatch(); game.startMatch();
  game.removePlayer(ann.id);
  assert.equal(game.phase, 'lobby'); assert.ok(game.players.has(bot.id), 'bots stay for the next guest');
});
test('admin: add, remove and kick bots', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  const base = `http://127.0.0.1:${srv.port}/api/admin/`;
  const post = (route, body = {}) => fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  try {
    const first = await post('bot-add'); await post('bot-add');
    const listed = (await (await fetch(base + 'state')).json()).players;
    assert.equal(listed.filter(p => p.bot).length, 2);
    assert.equal((await post('kick', { id: first.id })).ok, true);
    assert.equal((await post('bot-remove')).ok, true);
    assert.equal(srv.game.players.size, 0);
    assert.equal((await post('bot-remove')).ok, false);
  } finally { await srv.close(); }
});

test('a bot that carries the dynamite does not stand on the rails holding E: it walks to ground where planting works', () => {
  const g = town(); const bot = g.addBot('outlaws').player; g.addPlayer('Ann');
  g.startMatch(); advance(g, 0.5);
  g.bomb.carrier = bot.id; g.bomb.state = 'carried';
  advance(g, 0.3);
  const site = g.map.sites[1];                             // with rng 0.5 the bots pick the Depot
  assert.ok(bot.brain.goal && Math.abs(bot.brain.goal[0] - site.x) < 1, 'the bot heads for the Depot: ' + JSON.stringify(bot.brain.goal));
  place(bot, site.x, g.map.train.z); bot.brain.path = null;      // right in the middle of that ring, which is on the rails
  const move = until(g, 3, () => Math.abs(bot.z - g.map.train.z) > g.map.train.halfWidth + 0.35);
  assert.ok(move, `still at z ${bot.z.toFixed(2)} on the rails after 3 s`);
});
test('bots shop again in round 1 of a match that follows a stopped one', () => {
  const g = newGame(); const bot = g.addBot().player; g.addPlayer('Ann');
  g.startMatch(); advance(g, 0.05);
  assert.equal(bot.brain.boughtRound, 1);
  g.stopMatch(); g.startMatch();
  assert.equal(bot.brain.boughtRound, null, 'the new match starts with a clean list');
});

// ---- Gulch V2: the guards of a team that is not a multiple of the posts take turns at the extra post ----
test('four Lawmen guard three posts (the Bank, the Depot, the Crossing): the second man at a post moves on every round, so no site is always the harder one', () => {
  const game = town(); for (let i = 0; i < 4; i++) game.addBot('lawmen');
  const lawmen = [...game.players.values()].filter(p => p.team === 'lawmen'), doubled = [];
  for (const round of [1, 2, 3, 4]) {
    game.rounds.round = round;
    const posts = lawmen.map(p => guardPost(game, p).id ?? 'Crossing'), count = id => posts.filter(q => q === id).length;
    assert.deepEqual(['A', 'B', 'Crossing'].map(count).sort(), [1, 1, 2], `round ${round}: ${posts}`);
    doubled.push(['A', 'B', 'Crossing'].find(id => count(id) === 2));
  }
  assert.deepEqual(new Set(doubled), new Set(['A', 'B', 'Crossing']), `the post with two men: ${doubled}`);
});
test('a hard bot goes for the head at close range, an easy one never does', () => {
  let seed = 11;
  const heads = (botSkill, far) => {
    const game = new Game({ config: { ...LONG, botSkill }, map: TEST_MAP, rng: () => (seed = (seed * 16807) % 2147483647) / 2147483647 }), human = game.addPlayer('Ann').player, bot = game.addBot('lawmen').player;
    game.startMatch(); advance(game, 0.2);
    let high = 0; const n = 200;
    for (let i = 0; i < n; i++) {
      place(human, 8, 28); place(bot, 8, 28 - far); human.hp = bot.hp = 100; Object.assign(bot, { yaw: Math.PI, current: 'rifle', weapons: { rifle: { mag: 9, reserve: 9 } } });
      Object.assign(bot.brain, { errAt: 0, seen: human.id, lookAt: game.time + 1, target: human.id });
      const cmd = thinkBot(game, bot, TICK_DT);
      if (EYE_HEIGHT + Math.tan(cmd.pitch) * far > 1.4) high++;
    }
    return high / n;
  };
  const near = heads('hard', 12);
  assert.ok(near > 0.4 && near < 0.8, `${near} of the shots at the head`);
  assert.equal(heads('easy', 5), 0); assert.ok(heads('hard', 35) < near / 2, 'not from far off');
});
