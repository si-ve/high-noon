import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { place, advance, TEST_MAP, FAST } from './helpers.js';
import { trainSignal } from '../server/train.js';

const LINE = { z: 0, halfWidth: 1.1, height: 3, length: 16, timetable: { first: 25, every: 30, lamp: 8, warn: 4 } };
const TOWN = { ...TEST_MAP, train: LINE };
const CFG = { ...FAST, freezeTime: 1, roundTime: 300, roundEndTime: 5 };
const of = (events, type) => events.filter(e => e.type === type);
function liveGame() {
  const game = new Game({ config: CFG, map: TOWN, rng: () => 0.5 });
  const [a, b] = ['A', 'B'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 1.2);
  assert.equal(game.phase, 'live'); place(a, 0, -20); place(b, 0, 20); game.drainEvents();
  return { game, a, b, start: game.time };
}

test('the first train comes 25 s after the round goes live, the whistle 4 s before it', () => {
  const { game } = liveGame();
  advance(game, 20.5); assert.equal(game.train.x, null); assert.equal(of(game.events, 'trainWhistle').length, 0);
  advance(game, 1); assert.equal(of(game.events, 'trainWhistle').length, 1, 'whistle at 21 s');
  advance(game, 3); assert.equal(game.train.x, null, 'not yet at 24.5 s');
  advance(game, 1.5); assert.notEqual(game.train.x, null, 'on its way after 25 s');
});
test('the next train comes 30 s after the first set out, from the other side', () => {
  const { game } = liveGame();
  advance(game, 25.2); const first = game.train.dir; assert.notEqual(game.train.x, null);
  advance(game, 8); assert.equal(game.train.x, null, 'gone again');
  advance(game, 20); assert.equal(game.train.x, null, 'at 53 s nothing yet');
  advance(game, 3); assert.notEqual(game.train.x, null, 'at 56 s the second one is out');
  assert.equal(game.train.dir, -first);
});
test('the signal lamp is red for the 8 s before a train and while it is in town, green otherwise', () => {
  const { game } = liveGame();
  assert.equal(trainSignal(game).lamp, 'green');
  advance(game, 16.5); assert.equal(trainSignal(game).lamp, 'green', 'at 16.5 s');
  advance(game, 1.5); assert.equal(trainSignal(game).lamp, 'red', 'at 18 s');
  assert.equal(trainSignal(game).dir, game.train.dir);
  advance(game, 16); assert.equal(trainSignal(game).lamp, 'green', 'after the pass');
  assert.equal(game.snapshotFor([...game.players.keys()][0]).signal.lamp, 'green');
});
test('a new round starts the clock again, and no train sets out in buy time', () => {
  const { game, a, b } = liveGame();
  advance(game, 10); game.applyDamage(b, a, 9999, false, 'revolver');
  advance(game, 1); assert.equal(game.phase, 'roundEnd');
  advance(game, 3); assert.equal(game.train.x, null, 'no train while the round is over');
  for (let i = 0; i < 600 && game.phase !== 'live'; i++) game.tick();
  assert.equal(game.phase, 'live'); const t0 = game.time; game.drainEvents();
  advance(game, 20); assert.equal(game.train.x, null, 'only 20 s into the new round');
  advance(game, 6); assert.notEqual(game.train.x, null); assert.ok(game.time - t0 > 24.9);
});
test('whoever stands on the rails when the train comes dies, a few metres off lives', () => {
  const { game, a, b } = liveGame(); place(a, -20, 0); place(b, -20, 3);
  advance(game, 28);
  const kills = of(game.events, 'kill');
  assert.deepEqual(kills.map(k => [k.victim, k.weapon]), [[a.id, 'train']], 'only the one on the rails is run over');
});
test('a map without a timetable keeps the old rhythm', () => {
  const game = new Game({ config: CFG, map: { ...TEST_MAP, train: { z: 0, halfWidth: 1.1, height: 3, length: 16 } }, rng: () => 0.5 });
  game.addPlayer('A'); advance(game, 17); assert.equal(of(game.events, 'trainWhistle').length, 0);
  advance(game, 1); assert.equal(of(game.events, 'trainWhistle').length, 1, 'in the lobby at 17 s: the old 20 s start');
});
