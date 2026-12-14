import test from 'node:test';
import assert from 'node:assert/strict';
import { FAST, TEST_MAP, advance, liveGame, newGame, place } from './helpers.js';
import { Game } from '../server/game.js';
import { visibleTo } from '../server/net.js';

const light = (game, p) => { p.nextSmokeAt = 0; game.smoke(p.id); };
const popups = (game, p) => game.events.filter(e => e.type === 'combo' && e.onlyId === p.id).map(e => e.combo);

// liveGame on a map of its own (kegs, water, horses).
function onMap(extra) {
  const game = new Game({ config: FAST, map: { ...TEST_MAP, ...extra }, rng: () => 0.5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 0.2);
  place(c, -25, 25); place(d, 25, 25); place(a, 0, 0); place(b, 0, -10);
  return { game, a, b, c, d };
}

// ---- the rules ----
test('last one standing: flash and a long steady hand, once a match', () => {
  const { game, a, c } = liveGame(); c.alive = false;
  light(game, a);
  assert.deepEqual(popups(game, a), ['lastSmoke']);
  assert.equal(Math.round(a.calmUntil - game.time), 12);
  assert.ok(game.events.some(e => e.type === 'flash' && e.onlyId === a.id && e.seconds === 2));
  game.events.length = 0; light(game, a);
  assert.deepEqual(popups(game, a), []);
});

test('third cigarette of a round coughs for everyone', () => {
  const { game, a } = liveGame();
  light(game, a); light(game, a); assert.deepEqual(popups(game, a), []);
  light(game, a);
  assert.deepEqual(popups(game, a), ['smokersCough']);
  const cough = game.events.find(e => e.type === 'cough');
  assert.equal(cough.id, a.id); assert.equal(cough.only, undefined);
});

test('enemies get puffs, not the line', () => {
  const { game, a, b } = liveGame(); light(game, a);
  const heard = p => visibleTo(game.events, p.id, p.team).filter(e => e.type === 'smoke' || e.type === 'puff').map(e => e.type);
  assert.deepEqual(heard(b), ['puff']);
  assert.deepEqual(heard(a), ['smoke']);
});

test('a pop-up reaches its player alone, not even the big screen', () => {
  const { game, a, c } = liveGame(); c.alive = false; light(game, a);
  const combos = (id, team) => visibleTo(game.events, id, team).filter(e => e.type === 'combo').length;
  assert.equal(combos(a.id, a.team), 1);
  assert.equal(combos(c.id, c.team), 0);
  assert.equal(combos(undefined, undefined), 0);
});

test('nothing in the warm-up or during buy time', () => {
  const game = newGame(); const a = game.addPlayer('A').player; game.addPlayer('B');
  for (let i = 0; i < 3; i++) light(game, a);
  assert.equal(game.phase, 'lobby'); assert.deepEqual(popups(game, a), []);
  game.startMatch(); assert.equal(game.phase, 'freeze');
  for (let i = 0; i < 3; i++) light(game, a);
  assert.deepEqual(popups(game, a), []);
});

test('used combos: kept over a rejoin, gone with the next match', () => {
  const game = newGame(); const a = game.addPlayer('A', 't').player; game.addPlayer('B');
  game.startMatch(); a.used.add('soggy'); game.removePlayer(a.id);
  const again = game.addPlayer('A', 't').player;
  assert.equal(again.used.has('soggy'), true);
  game.stopMatch(); game.startMatch();
  assert.equal(again.used.has('soggy'), false);
});

test('wet tobacco: no steady hand, and the next one fizzles', () => {
  const boxes = Object.assign([...TEST_MAP.boxes], { water: [[-3, 3, -3, 3]] });
  const { game, a } = onMap({ boxes });
  light(game, a);
  assert.deepEqual(popups(game, a), ['soggy']);
  assert.equal(a.calmUntil, 0);
  place(a, 8, 8); game.events.length = 0; light(game, a);
  assert.deepEqual(popups(game, a), ['soggy']);
  assert.equal(game.events.some(e => e.type === 'smoke'), false);
  assert.equal(a.calmUntil, 0);
  game.events.length = 0; light(game, a);
  assert.equal(game.events.some(e => e.type === 'smoke'), true);
  assert.ok(a.calmUntil > game.time);
});
