import test from 'node:test';
import assert from 'node:assert/strict';
import { FAST, TEST_MAP, advance, liveGame, place } from './helpers.js';
import { Game } from '../server/game.js';
import { breath, drinkPressed, lightNow, press, throwPressed } from '../server/cigarette.js';
import { calmReady, price, restHabit, shake, steady, takeCalmShot } from '../server/habit.js';
import { CAP, SPREAD_ODDS, ember, ignite, setAlight, spotFor, windFactor } from '../server/blaze.js';
import { HABIT_NAMES, habitLevel } from '../shared/constants.js';
import { smokerOf } from '../server/bots.js';
import { cloudsView } from '../server/hazards.js';
import { fireRadius } from '../shared/fire.js';
import { habitNote, smokeLabel, swayOf, windDrift } from '../public/js/logic.js';

// A wooden deck east of the middle (planks burn), a pond to the west, a keg on the deck.
const DECK = { min: [2, -0.1, -3], max: [20, 0, 3], color: '#888888', kind: 'cover' };
const KEG = { min: [6.7, 0, -0.3], max: [7.3, 0.9, 0.3], color: '#884422', kind: 'keg' };
function onDeck(extra = []) {
  const boxes = Object.assign([...TEST_MAP.boxes, DECK, ...extra], { water: [[-8, -4, -2, 2]] });
  const game = new Game({ config: FAST, map: { ...TEST_MAP, boxes }, rng: () => 0.5 });
  const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => game.addPlayer(n).player);
  game.startMatch(); advance(game, 0.2);
  place(c, -25, 25); place(d, 25, 25); place(a, 0, 0); place(b, 0, -10);
  return { game, a, b, c, d };
}
const fires = game => game.clouds.filter(c => c.kind === 'fire');
const lit = (game, p) => { p.lightUntil = 0; p.smokeUntil = 0; game.smoke(p.id); lightNow(game, p); };

test('a smoker near death says so: the smoke event is marked low under 25 health, after the price', () => {
  const { game, a } = onDeck();
  const smokeEvent = () => game.drainEvents().find(e => e.type === 'smoke');
  a.hp = 100; game.drainEvents(); lit(game, a); assert.ok(!smokeEvent().low, 'healthy: the usual sayings');
  Object.assign(a, { hp: 24, smokeUntil: 0 }); lit(game, a); assert.equal(smokeEvent().low, true, 'below 25: one about dying');
  Object.assign(a, { hp: 30, smokeUntil: 0, habitN: 6 }); lit(game, a);
  assert.equal(a.hp, 20, 'the price took 10'); assert.equal(smokeEvent().low, true, 'the price counts: 30 before, 20 after');
});

// ---- the habit ----
test('the first cigarettes are free, then 5, 10 and 15 health', () => {
  assert.deepEqual([0, 2, 3, 4, 5, 6, 7, 12].map(n => price({ habitN: n })), [0, 0, 5, 5, 10, 10, 15, 15]);
  assert.deepEqual([0, 3, 5, 7].map(n => HABIT_NAMES[habitLevel(n)]), ['Casual', 'Smoker', 'Hooked', 'Chain smoker']);
  assert.deepEqual([0, 3, 5, 7].map(n => steady({ habitN: n })), [0.7, 0.6, 0.5, 0.4]);
  const { game, a } = liveGame();
  for (let i = 0; i < 4; i++) lit(game, a);
  assert.deepEqual([a.hp, a.habitN], [95, 4]);                                 // the fourth cost 5
});

test('lighting up takes 0.8 s, and the cigarette burns 10 s', () => {
  const { game, a } = liveGame();
  game.smoke(a.id);
  assert.ok(a.lightUntil > 0); assert.equal(game.snapshotFor(a.id).me.lighting, true);
  advance(game, 0.7); assert.equal(a.smokeUntil, 0);
  advance(game, 0.15); assert.ok(a.smokeUntil > game.time); assert.equal(a.habitN, 1);
  advance(game, 10); assert.ok(a.smokeUntil <= game.time);
});

test('a hit while lighting up drops it: no price, no habit', () => {
  const { game, a, b } = liveGame(); a.habitN = 3;
  game.smoke(a.id); game.applyDamage(b, a, 5, false, 'revolver');
  advance(game, 1);
  assert.deepEqual([a.lightUntil, a.smokeUntil, a.habitN, a.hp], [0, 0, 3, 95]);
});

test('the price can kill, and an enemy who hurt you just before gets the kill', () => {
  const { game, a, b } = liveGame(); Object.assign(a, { habitN: 7, hp: 10 });
  game.applyDamage(b, a, 1, false, 'revolver'); advance(game, 2);
  lit(game, a);
  assert.deepEqual([a.alive, b.kills], [false, 1]);
  const late = liveGame(); Object.assign(late.a, { habitN: 7, hp: 10 });
  late.game.applyDamage(late.b, late.a, 1, false, 'revolver'); advance(late.game, 5.5);
  lit(late.game, late.a);
  assert.deepEqual([late.a.alive, late.b.kills], [false, 0]);
});

test('withdrawal: the hand shakes once hooked, not while smoking', () => {
  const { game, a } = liveGame();
  assert.deepEqual([0, 3, 5, 7].map(n => shake(game, { habitN: n, smokeUntil: 0 })), [1, 1.2, 1.4, 1.7]);
  a.habitN = 5; lit(game, a);
  assert.equal(shake(game, a), 1);
});

test('20 s without one is one less, a new round two less', () => {
  const { game, a } = liveGame({ ...FAST, roundTime: 120 }); a.habitN = 4; lit(game, a);   // 5 now
  advance(game, 10.1); assert.equal(a.habitN, 5);
  advance(game, 20); assert.equal(a.habitN, 4);
  restHabit(game); assert.equal(a.habitN, 2);
});

test('a hooked smoker coughs for everyone now and then', () => {
  const { game, a } = liveGame(); a.habitN = 5;
  advance(game, 16);
  assert.ok(game.events.some(e => e.type === 'cough' && e.id === a.id && !e.only));
});

// ---- the cigarette ----
test('Dead Calm: one shot after 3 s, stronger with the habit', () => {
  const { game, a } = liveGame(); a.habitN = 3;
  lit(game, a);
  advance(game, 2.9); assert.equal(calmReady(game, a), false);
  advance(game, 0.15); assert.equal(calmReady(game, a), true);
  assert.equal(takeCalmShot(game, a), 1.1);
  assert.equal(takeCalmShot(game, a), 0);
});

test('a hard hit knocks the cigarette out, still burning', () => {
  const { game, a, b } = onDeck(); place(a, 10, 0);
  lit(game, a); game.applyDamage(b, a, 19, false, 'revolver');
  assert.ok(a.smokeUntil > game.time);
  game.applyDamage(b, a, 20, false, 'revolver');
  assert.equal(a.smokeUntil, 0);
  assert.equal(fires(game).length, 1);                                         // it fell on the deck
});

test('Z again flicks the butt: wood catches, sand does not', () => {
  const { game, a } = onDeck(); place(a, 10, 0, 0, -1.2);
  lit(game, a); game.smoke(a.id);
  assert.equal(a.smokeUntil, 0);
  advance(game, 1);
  assert.equal(fires(game).length, 1);
  const sand = onDeck(); place(sand.a, -20, -20, 0, -1.2);
  lit(sand.game, sand.a); sand.game.smoke(sand.a.id); advance(sand.game, 1);
  assert.equal(fires(sand.game).length, 0);
  assert.ok(sand.game.events.some(e => e.type === 'fizzle'));
});

test('no cigarette in the water', () => {
  const { game, a } = onDeck(); place(a, -6, 0);
  game.smoke(a.id);
  assert.deepEqual([a.lightUntil, a.habitN], [0, 0]);
  assert.ok(game.events.some(e => e.type === 'fizzle'));
});

test('lighting up burns through the lasso, fuses a keg close by and shortens the dynamite', () => {
  const { game, a, b } = onDeck([KEG]); place(a, 6, 0);
  a.roped = { by: b.id, until: game.time + 1 };
  Object.assign(a, { weapons: { ...a.weapons, dynamite: { count: 1 } }, current: 'dynamite' });
  lit(game, a);
  assert.equal(a.roped, null); assert.equal(a.shortFuse, true);
  assert.ok(game.events.some(e => e.type === 'hiss'));
  advance(game, 3.1); assert.equal(game.blownKegs.has(0), true);
});

// ---- whiskey and fire ----
test('smoke, then whiskey: a burning bottle that bursts in the hand after 3 s', () => {
  const { game, a } = onDeck(); place(a, 10, 0); a.whiskey = 1;
  lit(game, a);
  assert.equal(drinkPressed(game, a), true);
  assert.deepEqual([a.whiskey, a.drinkUntil > 0], [0, false]);
  advance(game, 2.9); assert.equal(fires(game).length, 0);
  advance(game, 0.2);
  assert.ok(fires(game).length >= 1); assert.ok(a.burnUntil > game.time);
});

test('the burning bottle can be thrown, or shot in the hand', () => {
  const { game, a } = onDeck(); a.whiskey = 2;
  lit(game, a); drinkPressed(game, a);
  assert.equal(throwPressed(game, a), true);
  assert.deepEqual([a.molotovUntil, [...game.dynamites.values()][0].kind], [0, 'firebottle']);
  game.tryFire(a);                                                             // no bottle left: the throw is spent
  const shot = onDeck(); shot.a.whiskey = 1; place(shot.a, 10, 0);
  lit(shot.game, shot.a); drinkPressed(shot.game, shot.a);
  shot.game.applyDamage(shot.b, shot.a, 25, false, 'revolver');
  assert.equal(shot.a.molotovUntil, 0); assert.ok(shot.a.burnUntil > shot.game.time);
});

test('whiskey, then smoke: fire breath in front, and sometimes the smoker catches', () => {
  const { game, a, b } = liveGame(); place(b, 0, -2); game.breathSelfOdds = 0;
  a.tipsyUntil = game.time + 5; lit(game, a);
  assert.equal(b.hp, 75); assert.ok(b.burnUntil > game.time); assert.equal(a.burnUntil ?? 0, 0);
  const own = liveGame(); own.game.breathSelfOdds = 1; own.a.tipsyUntil = own.game.time + 5;
  breath(own.game, own.a);
  assert.ok(own.a.burnUntil > own.game.time);
});

// ---- the fire ----
test('fire on wood grows and spreads with the wind, never upwind', () => {
  const { game, a } = onDeck();
  game.blaze.wind = 0;                                                         // blowing east, along the deck
  const seq = [0, 0, 0.5]; let i = 0; game.rng = () => seq[i++ % seq.length];  // east, sure to jump, 2.5 m
  const first = ignite(game, [6, 0, 0], a);
  advance(game, 1.05);
  assert.ok(first.r > first.r0);
  assert.ok(fires(game).some(c => c.x > 8 && c.owner === a.id));
  const up = onDeck(); up.game.blaze.wind = 0; up.game.rng = () => (i++ % 3 === 0 ? 0.5 : 0);  // jumps west: against the wind
  ignite(up.game, [10, 0, 0], up.a); advance(up.game, 3);
  assert.equal(fires(up.game).length, 1);
});

test('whichever way the wind blows, the spots fire jumps to lie on that side, where the smoke goes too', () => {
  const floor = { min: [-20, -0.1, -20], max: [20, 0, 20], color: '#888888', kind: 'cover' };
  const game = { boxes: [floor], map: { boxes: [floor] }, blaze: { wind: 0 } };           // open planks all round, no wall in the way
  for (const wind of [0, 1, Math.PI / 2, 2.5, -2]) {
    game.blaze.wind = wind; let x = 0, z = 0;
    for (let i = 0; i < 360; i++) {
      const angle = i * Math.PI / 180, spot = spotFor(game, [0, 0, 0], angle, 2.5), odds = SPREAD_ODDS * windFactor(game, angle);
      assert.ok(spot, `planks everywhere, ${i} degrees`); x += spot[0] * odds; z += spot[2] * odds;
    }
    const [sx, sz] = windDrift(wind, 1, 1), far = Math.hypot(x, z);
    assert.ok(far > 1 && Math.abs(x / far - sx) < 0.01 && Math.abs(z / far - sz) < 0.01, `wind ${wind}: fire goes ${x / far}, ${z / far}, smoke ${sx}, ${sz}`);
  }
});

test('charred wood does not burn twice, and at most 24 patches burn', () => {
  const { game, a } = onDeck();
  assert.ok(ignite(game, [10, 0, 0], a));
  game.clouds = [];
  assert.equal(ignite(game, [10.2, 0, 0.2], a), null);
  for (let x = 2.5; x < 20; x += 0.8) for (const z of [-2.5, -1, 0.6, 2.2]) ignite(game, [x, 0, z], a);
  assert.equal(fires(game).length, CAP);
});

test('nothing catches in buy time; off the wood only a bottle burns', () => {
  const game = new Game({ config: { ...FAST, freezeTime: 5 }, map: { ...TEST_MAP, boxes: [...TEST_MAP.boxes, DECK] }, rng: () => 0.5 });
  game.addPlayer('A'); game.addPlayer('B'); game.startMatch();
  assert.equal(game.phase, 'freeze');
  assert.equal(ignite(game, [10, 0, 0], null), null);
  const { game: live } = onDeck();
  assert.equal(ignite(live, [-20, 0, -20], null), null);
  assert.ok(ignite(live, [-20, 0, -20], null, 3.5, { duration: 6 }));
});

test('burning hurts everyone, teammates too, and water puts it out', () => {
  const { game, a, c } = onDeck(); place(c, -20, -20);
  setAlight(game, a, c); advance(game, 1.05);
  assert.equal(a.hp, 90); assert.equal(c.kills, 0);
  place(a, -6, 0); advance(game, 0.1);
  assert.equal(a.burnUntil, 0);
  assert.ok(game.events.some(e => e.type === 'steam'));
});

test('a Smoke Pot smothers fire and burning people', () => {
  const { game, a } = onDeck(); place(a, 10, 0);
  ignite(game, [10, 0, 1], a); setAlight(game, a, a);
  game.clouds.push({ id: 999, kind: 'smoke', x: 10, y: 0, z: 0, r: 4.5, until: game.time + 12 });
  advance(game, 0.1);
  assert.equal(fires(game).length, 0); assert.equal(a.burnUntil, 0);
  assert.equal(ignite(game, [11, 0, 0], a), null);
});

test('a burning man carries the fire onto wood', () => {
  const { game, a } = onDeck(); place(a, 14, 0); a.hp = 100;
  setAlight(game, a, a); advance(game, 0.1);
  assert.equal(fires(game).length, 1);
});

test('a dropped cigarette by a keg sets it hissing', () => {
  const { game, a } = onDeck([KEG]);
  ember(game, [7, 0.5, 0.8], a);
  assert.ok(game.events.some(e => e.type === 'hiss'));
});

// ---- the bots smoke too ----
const hut = [[-28, -28, -22, -27], [-28, -23, -22, -22], [-28, -28, -27, -22], [-23, -28, -22, -22]].map(([x0, z0, x1, z1]) => ({ min: [x0, 0, z0], max: [x1, 6, z1], color: '#777777', kind: 'rock' }));
function withBots(...styles) {
  const game = new Game({ config: { ...FAST, roundTime: 200, bombTime: 100 }, map: { ...TEST_MAP, boxes: [...TEST_MAP.boxes, ...hut] }, rng: () => 0.5 });
  const human = game.addPlayer('Hidden', 'outlaws').player;
  const bots = styles.map(s => { const b = game.addBot('lawmen').player; b.brain.smoker = s; return b; });
  game.startMatch(); advance(game, 0.2); place(human, -25, -25);
  return { game, human, bots };
}
const watch = (game, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { each?.(); advance(game, 0.1); } };

test('bots are heavy smokers or defensive ones, alternately', () => {
  const game = new Game({ config: FAST, map: TEST_MAP, rng: () => 0.5 });
  const styles = [1, 2, 3, 4].map(() => smokerOf(game.addBot().player));
  assert.deepEqual(styles, ['heavy', 'defensive', 'heavy', 'defensive']);
});

test('a heavy smoker keeps paying; a defensive one stops at the free cigarettes', () => {
  const { game, bots: [heavy, careful] } = withBots('heavy', 'defensive');
  let most = [0, 0];
  watch(game, 75, () => { most = [Math.max(most[0], heavy.habitN), Math.max(most[1], careful.habitN)]; });
  assert.ok(most[0] >= 4, `heavy reached ${most[0]}`); assert.ok(heavy.hp < 100);
  assert.ok(most[1] >= 1 && most[1] <= 3, `defensive reached ${most[1]}`); assert.equal(careful.hp, 100);
});

test('a heavy smoker with whiskey lobs a burning bottle at an enemy 6-14 m off', () => {
  const { game, human, bots: [heavy] } = withBots('heavy');
  place(heavy, 0, 0, 0); place(human, 0, -10); heavy.whiskey = 1; lightNow(game, heavy);
  let made = false, thrown = false;
  watch(game, 4, () => { place(human, 0, -10); made ||= heavy.molotovUntil > 0; thrown ||= [...game.dynamites.values()].some(d => d.kind === 'firebottle'); });
  assert.ok(made && thrown, JSON.stringify({ made, thrown }));
});

test('no bot takes a drink while smoking', () => {
  const { game, bots: [heavy] } = withBots('heavy');
  Object.assign(heavy, { hp: 40, whiskey: 1 }); lightNow(game, heavy);
  watch(game, 2);
  assert.deepEqual([heavy.whiskey, heavy.molotovUntil], [1, 0]);
});

test('a defensive smoker smothers a fire close by with its Smoke Pot', () => {
  const { game, bots: [careful] } = withBots('defensive');
  careful.weapons.smokepot = { count: 1 }; place(careful, 10, 10);
  game.clouds.push({ id: 900, kind: 'fire', x: 14, y: 0, z: 10, r: 2, until: game.time + 30, nextBurnAt: game.time, owner: null, team: null });
  watch(game, 4);
  assert.equal(careful.weapons.smokepot, undefined);
  assert.ok(game.clouds.some(c => c.kind === 'smoke'));
});

// ---- what the player sees ----
test('the HUD line and the 🚬 button tell the habit', () => {
  const me = o => ({ alive: true, habit: 0, smoke: 0, calm: 0, tipsy: 0, ...o });
  assert.equal(habitNote(me({})), '');
  assert.equal(habitNote(me({ lighting: true })), '🚬 Lighting up…');
  assert.equal(habitNote(me({ smoke: 6.2, deadCalm: true })), '🚬 7s · DEAD CALM');
  assert.equal(habitNote(me({ habit: 5 })), 'Hooked: shaky hands · next smoke −10 health');
  assert.equal(habitNote(me({ bottle: 2.1, smoke: 5 })), '🔥 Burning bottle 3s: throw it!');
  assert.ok(habitNote(me({ burning: true })).startsWith('🔥 You are on fire'));
  assert.deepEqual([me({}), me({ habit: 3 }), me({ habit: 7, smoke: 2 })].map(smokeLabel), ['🚬', '🚬−5', '🚬↗']);
  assert.equal(swayOf(me({ habit: 0 })), 0);
  assert.ok(swayOf(me({ habit: 7 })) > swayOf(me({ habit: 3 })));
  assert.equal(swayOf(me({ habit: 7, smoke: 3 })), 0);
});

// ---- fire only while guns may fire ----
const armShowdownNow = (game, ...ps) => Object.assign(game.showdown, { active: true, until: game.time + 3, ids: ps.map(p => p.id) });
function noFireChecks(game, a, b, label) {
  place(b, 0, 1.5); a.yaw = Math.atan2(b.z - a.z, b.x - a.x); b.burnUntil = 0;
  Object.assign(a, { tipsyUntil: game.time + 5, hp: 100, burnUntil: 0 }); const hpB = b.hp;
  game.drainEvents(); lit(game, a);
  assert.ok(!game.drainEvents().some(e => e.type === 'flame'), `${label}: no fire breath`);
  assert.equal(b.hp, hpB, `${label}: nobody hurt`); assert.ok(!(b.burnUntil > game.time) && !(a.burnUntil > game.time), `${label}: nobody alight`);
  a.whiskey = 1; assert.equal(drinkPressed(game, a), false, `${label}: whiskey is just whiskey`); assert.equal(a.whiskey, 1);
}
test('no fire in buy time: no breath, nobody hurt or alight, no burning bottle', () => {
  const { game, a, b } = onDeck(); game.rounds.phase = 'freeze';
  noFireChecks(game, a, b, 'buy time');
});
test('no fire in a showdown countdown either', () => {
  const { game, a, b } = onDeck(); armShowdownNow(game, a, b);
  noFireChecks(game, a, b, 'countdown');
});
test('a burning bottle held when the guns stop is corked again, not burst in the hand', () => {
  const { game, a } = onDeck();
  a.whiskey = 1; lit(game, a); assert.equal(drinkPressed(game, a), true); assert.ok(a.molotovUntil > 0);
  armShowdownNow(game, a); advance(game, 0.1);
  assert.equal(a.molotovUntil, 0, 'no bottle in hand'); assert.equal(a.whiskey, 1, 'the whiskey is back');
  assert.ok(!(a.burnUntil > game.time), 'not alight'); assert.equal(fires(game).length, 0);
});
test('a keg next to somebody lighting up in buy time does not fuse', () => {
  const { game, a } = onDeck([KEG]); game.rounds.phase = 'freeze'; place(a, 6, 0);
  lit(game, a); assert.equal(game.kegFuses.length, 0, "no keg fuse"); assert.ok(!game.drainEvents().some(e => e.type === "hiss"));
});

test('a burn tick does not cancel lighting up; a real hit does', () => {
  const { game, a, b } = onDeck();
  press(game, a); assert.ok(a.lightUntil > 0, 'lighting');
  game.applyDamage(null, a, 4, false, 'fire', [a.x, a.y, a.z]);
  game.applyDamage(b, a, 4, false, 'firebottle', [a.x, a.y, a.z]);
  assert.ok(a.lightUntil > 0, 'still lighting after burn ticks');
  game.applyDamage(b, a, 30, false, 'revolver');
  assert.equal(a.lightUntil, 0, 'a gunshot drops it');
});

test('a heavy smoker keeps 60 health: no cigarette whose price would take it below', () => {
  const { game, bots: [heavy] } = withBots('heavy');
  Object.assign(heavy, { habitN: 6, hp: 65 }); let lit65 = false;
  watch(game, 3, () => { lit65 ||= heavy.lightUntil > 0 || heavy.smokeUntil > game.time; });
  assert.equal(lit65, false, 'at 65 a 10-health cigarette would leave 55');
  heavy.hp = 80; let lit80 = false;
  watch(game, 3, () => { lit80 ||= heavy.lightUntil > 0 || heavy.smokeUntil > game.time; });
  assert.equal(lit80, true, 'at 80 it lights up');
});
test('a heavy smoker below its 60 drinks before anything else', () => {
  const { game, bots: [heavy] } = withBots('heavy');
  Object.assign(heavy, { habitN: 6, hp: 58, whiskey: 1 });
  watch(game, 3);
  assert.equal(heavy.whiskey, 0, 'it drank');
});
for (const walled of [false, true]) test(`a bot with a man 2 m ahead${walled ? ' and a wall right behind' : ''} gets its burning bottle away from both of them`, () => {
  const wall = { min: [-6, 0, 0.6], max: [6, 3, 1.2], color: '#777777', kind: 'rock' };
  const game = new Game({ config: { ...FAST, roundTime: 200, bombTime: 100 }, map: { ...TEST_MAP, boxes: [...TEST_MAP.boxes, ...hut, ...(walled ? [wall] : [])] }, rng: () => 0.5 });
  const human = game.addPlayer('Hidden', 'outlaws').player, heavy = game.addBot('lawmen').player; heavy.brain.smoker = 'heavy';
  game.startMatch(); advance(game, 0.2);
  for (const yaw of [0, Math.atan2(-2, 0), 1]) {                 // whichever way it was turned when the bottle was lit
    Object.assign(heavy, { yaw, burnUntil: 0 }); Object.assign(human, { burnUntil: 0 }); game.clouds.length = 0;
    place(heavy, 0, 0); place(human, 0, -2);
    lightNow(game, heavy); heavy.whiskey = 1; assert.equal(drinkPressed(game, heavy), true);
    const near = q => fires(game).some(c => Math.hypot(c.x - q.x, c.z - q.z) <= c.r);
    let hurt = null;
    watch(game, 4, () => { place(human, 0, -2); if (heavy.molotovUntil > 0) place(heavy, 0, 0); hurt ??= near(heavy) || heavy.burnUntil > 0 ? 'the bot' : near(human) || human.burnUntil > 0 ? 'the man' : null; });
    assert.equal(heavy.molotovUntil, 0, `yaw ${yaw}: the bottle has left the hand`);
    assert.equal(hurt, null, `yaw ${yaw}: ${hurt} in the fire`);
    heavy.smokeUntil = 0;
  }
});
test('fire does not hurt in a showdown countdown either: not the man alight, not the man in a patch', () => {
  const { game, a, b } = onDeck();
  setAlight(game, a, null);
  game.clouds.push({ id: 901, kind: 'fire', x: b.x, y: 0, z: b.z, r: 2, until: game.time + 30, nextBurnAt: game.time, owner: null, team: null });
  armShowdownNow(game, a, b); const hp = [a.hp, b.hp];
  advance(game, 1.5);
  assert.ok(game.showdown.active && game.time < game.showdown.until, 'still counting down');
  assert.deepEqual([a.hp, b.hp], hp);
});
test('a growing fire is told once: nothing about it changes in the snapshot while it grows', () => {
  const { game, a } = onDeck();
  const patch = ignite(game, [10, 0, 0], a); assert.ok(patch?.wood, 'on wood');
  const told = () => JSON.stringify(cloudsView(game).find(c => c.id === patch.id)), first = told(), small = patch.r;
  advance(game, 0.9); assert.ok(patch.r > small, 'it grows on the server'); assert.equal(told(), first);
  assert.ok(Math.abs(fireRadius(JSON.parse(first), game.time) - patch.r) < 0.05, 'and the browser arrives at the same size');
});
