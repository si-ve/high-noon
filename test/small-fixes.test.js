// Small things that went wrong at the edges of a round.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { drinkPressed, lightNow } from '../server/cigarette.js';
import { QUIT_EVERY } from '../server/habit.js';
import { MAPS } from '../shared/maps.js';
import { overlapsAny, playerAabb } from '../shared/physics.js';
import { FAST, TEST_MAP, advance, liveGame, newGame, place } from './helpers.js';

const closest = list => Math.min(...list.flatMap((p, i) => list.slice(i + 1).map(q => Math.hypot(p.x - q.x, p.z - q.z))));
const side = (game, team) => [...game.players.values()].filter(p => p.team === team);

test('the habit goes on wearing off after buy time, without another cigarette', () => {
  const { game, a } = liveGame({ ...FAST, roundTime: 120 }); a.habitN = 6;
  game.rounds.phase = 'roundEnd'; game.rounds.timeLeft = 0; advance(game, 0.1);
  assert.equal(game.phase, 'freeze'); assert.equal(a.habitN, 4, 'a new round is two less');
  advance(game, QUIT_EVERY + 0.5); assert.equal(a.habitN, 3);
});

for (const map of Object.values(MAPS)) test(`${map.id}: sixteen on one side each stand on a spot of their own, clear of everything`, () => {
  const game = new Game({ config: FAST, map, rng: () => 0.5 });
  for (let i = 0; i < 16; i++) game.addPlayer(`P${i}`);
  for (const team of ['outlaws', 'lawmen']) {
    for (const p of game.players.values()) p.team = team;
    for (const p of game.players.values()) p.alive = false;
    for (const p of game.players.values()) game.spawn(p);
    const list = side(game, team); assert.equal(list.length, 16);
    assert.ok(closest(list) >= 0.8, `${team}: ${closest(list)} m apart`);
    for (const p of list) { const a = playerAabb(p.x, p.y + 0.01, p.z); assert.ok(!overlapsAny(a.min, a.max, game.boxes), `${team} at ${p.x}, ${p.z} is inside something`); }
  }
});
test('somebody who joins in buy time after another has left does not land on a comrade', () => {
  const game = newGame({ ...FAST, freezeTime: 30 }), ids = ['A', 'B', 'C', 'D', 'E', 'F'].map(n => game.addPlayer(n).player.id);
  game.startMatch(); advance(game, 0.1); game.removePlayer(ids[0]); game.removePlayer(ids[1]);
  for (const n of ['G', 'H']) game.addPlayer(n);
  for (const team of ['outlaws', 'lawmen']) assert.ok(closest(side(game, team)) >= 0.8, team);
});

const holding = (game, p) => { p.whiskey = 1; lightNow(game, p); assert.equal(drinkPressed(game, p), true); assert.equal(p.whiskey, 0); };
test('a burning bottle still in hand when buy time begins is whiskey again, but not in a new match', () => {
  const { game, a } = liveGame({ ...FAST, roundEndTime: 1 });
  game.rounds.phase = 'roundEnd'; game.rounds.timeLeft = 0.2; holding(game, a); advance(game, 0.25);
  assert.equal(game.phase, 'freeze'); assert.equal(a.whiskey, 1); assert.equal(a.molotovUntil, 0);
  const warm = newGame(), p = warm.addPlayer('W').player; warm.addPlayer('X'); holding(warm, p); warm.startMatch();
  assert.equal(p.whiskey, 0, 'the warm-up gives nothing away');
});
test('no bottle bursts in the hand once a showdown has begun: not by its own time, not by a blast', () => {
  for (const how of ['time', 'blast']) {
    const { game, a, b, c } = liveGame(); game.applyDamage(null, [...game.players.values()].find(p => p.name === 'D'), 999, false, 'fire', [0, 0, 0]);
    holding(game, a); game.applyDamage(b, c, 999, false, 'rifle');       // one against one now
    if (how === 'time') a.molotovUntil = game.time;                       // due in the very tick that begins the showdown
    else { game.tick(); assert.ok(game.showdown.active); Object.assign(a, { molotovUntil: game.time + 1, whiskey: 0 }); game.applyDamage(b, a, 40, false, 'dynamite'); }
    game.tick(); game.tick();
    assert.ok(game.showdown.active, 'the showdown is on'); assert.ok(!(a.burnUntil > game.time), `${how}: not alight`);
    assert.equal(game.clouds.length, 0); assert.equal(a.whiskey, 1, `${how}: corked again`);
  }
});
test('no bot drinks in a showdown countdown, so that nobody is tipsy at the draw', () => {
  const game = new Game({ config: { ...FAST, roundTime: 60 }, map: TEST_MAP, rng: () => 0.5 });
  const man = game.addPlayer('Man').player; man.team = 'outlaws';
  const bots = ['heavy', 'defensive'].map(s => { const b = game.addBot('lawmen').player; b.brain.smoker = s; return b; });
  game.startMatch(); advance(game, 0.2);
  for (const bot of bots) {
    for (const q of bots) Object.assign(q, { alive: q === bot, hp: 45, tipsyUntil: 0, drinkUntil: 0, whiskey: 1 });
    Object.assign(game.showdown, { active: true, done: true, until: game.time + 3, ids: [man.id, bot.id] });
    for (let t = 0; t < 2.8; t += 1 / 30) {
      man.hp = 100; place(man, 0, -10); place(bot, 0, 0); bot.smokeUntil = bot.brain.smoker === 'heavy' ? game.time + 5 : 0; game.tick(1 / 30);
      assert.equal(bot.drinkUntil, 0, `${bot.brain.smoker} at ${t.toFixed(1)} s`);
    }
  }
});
