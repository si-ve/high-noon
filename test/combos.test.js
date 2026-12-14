import test from 'node:test';
import assert from 'node:assert/strict';
import { FAST, TEST_MAP, advance, liveGame, newGame, place } from './helpers.js';
import { Game } from '../server/game.js';
import { visibleTo } from '../server/net.js';
import { finishDrink } from '../server/whiskey.js';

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

// ---- two and three smokers ----
test('two teammates share a light', () => {
  const { game, a, c } = liveGame(); place(c, 2, 0); a.hp = c.hp = 50;
  light(game, a); light(game, c);
  assert.deepEqual([a.hp, c.hp], [65, 65]);
  assert.deepEqual([popups(game, a), popups(game, c)], [['gotALight'], ['gotALight']]);
  light(game, a); light(game, c);
  assert.deepEqual([a.hp, c.hp], [65, 65]);
});

test('a partner who already used it can still be the light', () => {
  const { game, a, c } = liveGame(); place(c, 2, 0); a.hp = c.hp = 50; c.used.add('gotALight');
  light(game, c); light(game, a);
  assert.deepEqual([a.hp, c.hp], [65, 50]);
});

test('a dead or distant smoker gives no light', () => {
  const far = liveGame(); place(far.c, 3, 0); light(far.game, far.c); light(far.game, far.a);
  assert.equal(popups(far.game, far.a).includes('gotALight'), false);
  const dead = liveGame(); place(dead.c, 2, 0); light(dead.game, dead.c); dead.c.alive = false; light(dead.game, dead.a);
  assert.equal(popups(dead.game, dead.a).includes('gotALight'), false);
});

test('peace pipe: facing enemies cannot hurt each other for 6 s', () => {
  const { game, a, b, c } = liveGame(); place(b, 0, -3, Math.PI);
  light(game, a); light(game, b);
  assert.deepEqual([popups(game, a), popups(game, b)], [['peacePipe'], ['peacePipe']]);
  game.applyDamage(a, b, 30, false, 'revolver'); game.applyDamage(b, a, 30, false, 'revolver');
  assert.deepEqual([a.hp, b.hp], [100, 100]);
  game.applyDamage(c, b, 30, false, 'revolver'); assert.equal(b.hp, 70);      // only the two are protected
  advance(game, 6.1);
  game.applyDamage(a, b, 30, false, 'revolver'); assert.equal(b.hp, 40);
});

test('no pact with a back turned, or with someone who had theirs', () => {
  const back = liveGame(); place(back.b, 0, -3, 0);
  light(back.game, back.a); light(back.game, back.b);
  assert.deepEqual(popups(back.game, back.b), []);
  const used = liveGame(); place(used.b, 0, -3, Math.PI); used.a.used.add('peacePipe');
  light(used.game, used.a); light(used.game, used.b);
  assert.deepEqual(popups(used.game, used.b), []);
});

test('a partner who left mid-pact breaks nothing', () => {
  const { game, a, b } = liveGame(); place(b, 0, -3, Math.PI);
  light(game, a); light(game, b); game.removePlayer(b.id); advance(game, 1);
  assert.equal(a.alive, true);
});

const thirdOutlaw = game => { const e = game.addPlayer('E').player; e.team = 'outlaws'; game.spawn(e); place(e, -20, 20); return e; };
test('third on a match is shown to the enemy', () => {
  const { game, a, c } = liveGame(); const e = thirdOutlaw(game);
  light(game, a); light(game, c); light(game, e);
  assert.deepEqual(popups(game, e), ['threeOnAMatch']);
  assert.deepEqual(popups(game, a), []);
  const reveal = game.events.find(x => x.type === 'reveal');
  assert.deepEqual(reveal, { type: 'reveal', id: e.id, seconds: 3, only: 'lawmen' });
});

test('three on a match needs three in a hurry', () => {
  const { game, a, c } = liveGame(); const e = thirdOutlaw(game);
  light(game, a); light(game, c); advance(game, 5.1); light(game, e);
  assert.deepEqual(popups(game, e), []);
});

// ---- lasso, whiskey, bounty, showdown ----
test('a cigarette burns through the lasso', () => {
  const { game, a, b } = liveGame(); a.roped = { by: b.id, until: game.time + 1 };
  light(game, a);
  assert.equal(a.roped, null); assert.deepEqual(popups(game, a), ['ropeBurn']);
});

test('a swallowed whiskey leaves booze on the breath', () => {
  const { game, a } = liveGame(); Object.assign(a, { whiskey: 1, hp: 50, drinkUntil: game.time });
  finishDrink(game, a);
  assert.ok(a.boozeUntil > game.time);
});

test('firewater: the flame hits the enemy in front, not behind, and never kills', () => {
  const { game, a, b, d } = liveGame(); a.boozeUntil = game.time + 4; place(b, 0, -2); place(d, 0, 2);
  light(game, a);
  assert.deepEqual([a.hp, b.hp, d.hp], [100, 70, 100]);
  assert.deepEqual(popups(game, b), ['firewater']);
  assert.ok(game.events.some(e => e.type === 'flame' && e.id === a.id));
  const weak = liveGame(); weak.a.boozeUntil = weak.game.time + 4; place(weak.b, 0, -2); weak.b.hp = 10;
  light(weak.game, weak.a);
  assert.deepEqual([weak.b.hp, weak.b.alive], [1, true]);
});

test('firewater does not go through walls', () => {
  const { game, a, b } = liveGame(); a.boozeUntil = game.time + 4; place(a, 0, 3, Math.PI); place(b, 0, 5.6);
  light(game, a);
  assert.equal(b.hp, 100);
});

test('firewater: sometimes it singes the smoker', () => {
  const { game, a } = liveGame(); game.rng = () => 0.9; a.boozeUntil = game.time + 4;
  light(game, a);
  assert.equal(a.hp, 85);
});

test('playing it cool: 800 for the hunter', () => {
  const { game, a, b } = liveGame(); a.wanted = true;
  light(game, a); game.applyDamage(b, a, 200, false, 'revolver');
  assert.equal(game.events.find(e => e.type === 'bounty').amount, 800);
  assert.equal(a.bountyBonus, 0);
});

test('playing it cool: 200 extra for surviving the round', () => {
  const { game, a, b, c, d } = liveGame(); a.wanted = true; light(game, a);
  b.alive = false; d.alive = false; advance(game, 0.05);
  assert.equal(game.phase, 'roundEnd');
  assert.equal(a.money - c.money, 200);
  assert.equal(a.bountyBonus, 0);
});

const showdown = (game, a, b) => Object.assign(game.showdown, { active: true, done: true, ids: [a.id, b.id], until: game.time + 3 });
test('stare-down: the rival sways from DRAW on', () => {
  const { game, a, b } = liveGame(); showdown(game, a, b); game.rng = () => 0.1;
  light(game, a);
  assert.equal(b.tipsyUntil, 0);
  assert.deepEqual([popups(game, a), popups(game, b)], [['stareDown'], ['stareDown']]);
  advance(game, 3.1);
  assert.ok(b.tipsyUntil - game.time > 3); assert.equal(a.tipsyUntil, 0);
});

test('stare-down can backfire, and only during the countdown', () => {
  const own = liveGame(); showdown(own.game, own.a, own.b); own.game.rng = () => 0.9;
  light(own.game, own.a); advance(own.game, 3.1);
  assert.ok(own.a.tipsyUntil > own.game.time); assert.equal(own.b.tipsyUntil, 0);
  assert.deepEqual(popups(own.game, own.b), []);
  const late = liveGame(); showdown(late.game, late.a, late.b); late.game.showdown.until = late.game.time - 1;
  light(late.game, late.a);
  assert.equal(popups(late.game, late.a).includes('stareDown'), false);
});

test('stare-down with a rival who left', () => {
  const { game, a, b } = liveGame(); showdown(game, a, b); game.rng = () => 0.1;
  light(game, a); game.removePlayer(b.id); advance(game, 3.1);
  assert.equal(a.alive, true);
});
