// The computer players and the newer weapons.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { WEAPONS } from '../shared/weapons.js';
import { advance, newGame, place, FAST } from './helpers.js';

const LONG = { ...FAST, roundTime: 120, bombTime: 60 };
function duel() {                                     // one bot, one standing target, the match running
  const game = newGame(LONG), target = game.addPlayer('Target').player, bot = game.addBot('lawmen').player;
  game.startMatch(); advance(game, 0.2);
  return { game, target, bot };
}
const give = (p, id) => {
  const w = WEAPONS[id];
  for (const o of Object.keys(p.weapons)) if (WEAPONS[o].slot === w.slot) delete p.weapons[o];
  p.weapons[id] = w.kind === 'hitscan' ? { mag: w.mag, reserve: w.reserve } : { count: 1 };
};
function shopping(money) {
  const game = newGame({ ...FAST, freezeTime: 1 });
  game.addPlayer('Ann'); const bot = game.addBot().player;
  game.startMatch(); bot.money = money; advance(game, 0.5);
  return Object.keys(bot.weapons);
}
const open = (game, kind, x, z, r) => game.clouds.push({ id: 900, kind, x, y: 0, z, r, until: game.time + 30, nextBurnAt: game.time, owner: 0, team: 'outlaws' });
const run = (game, seconds, each) => { for (let i = 0; i < seconds * 10; i++) { each?.(); advance(game, 0.1); } };

test('a bot that cannot afford the rifle takes a cheaper long gun', () => {
  assert.ok(shopping(1600).includes('carbine'));
});
test('a bot with little money buys a better sidearm', () => {
  const guns = shopping(850);
  assert.ok(guns.some(id => WEAPONS[id].slot === 2 && WEAPONS[id].price > 0), guns.join());
});
test('a bot takes its best loaded gun in hand, whichever it is', () => {
  const { game, bot } = duel();
  give(bot, 'evans'); advance(game, 0.2); assert.equal(bot.current, 'evans');
  delete bot.weapons.evans; give(bot, 'walker'); advance(game, 0.2); assert.equal(bot.current, 'walker');
});
test('a bot cannot see through smoke', () => {
  const { game, target, bot } = duel();
  const hold = () => { place(target, -15, 0); bot.x = 0; bot.z = 0; };
  place(bot, 0, 0, Math.PI / 2); open(game, 'smoke', -7, 0, 4.5); game.drainEvents();
  run(game, 2, hold);
  assert.equal(game.drainEvents().filter(e => e.type === 'shot' && e.id === bot.id).length, 0);
  game.clouds.length = 0; run(game, 3, hold);
  assert.ok(target.hp < 100, 'shoots once it has cleared');
});
test('a bot does not stand and shoot from inside the flames', () => {
  const { game, target, bot } = duel();
  place(bot, 0, 0, Math.PI / 2); open(game, 'fire', 0, 0, 3.5);
  run(game, 1.5, () => { place(target, -15, 0); target.hp = 100; });
  assert.ok(Math.hypot(bot.x, bot.z) > 3.5, `still at ${bot.x.toFixed(1)},${bot.z.toFixed(1)}`);
});
test('a bot holds its sights up with the buffalo rifle', () => {
  const { game, target, bot } = duel();
  give(bot, 'buffalo'); place(bot, 0, 0, Math.PI / 2);
  let sighted = false;
  run(game, 2, () => { place(target, -15, 0); target.hp = 100; sighted ||= bot.aimedSince !== null; });
  assert.ok(sighted);
});
test('a bot lobs a fire bottle like dynamite', () => {
  const { game, target, bot } = duel();
  give(bot, 'firebottle'); place(bot, 0, 0, Math.PI / 2);
  run(game, 3, () => { place(target, -13, 0); target.hp = 100; });
  assert.ok(!bot.weapons.firebottle, 'still in the pocket');
});
test('a lawman on guard sets his trap', () => {
  const { game, target, bot } = duel();
  place(target, 24, 22); give(bot, 'beartrap'); place(bot, 3, -6);
  run(game, 0.5);                                           // before the round can end
  assert.equal(game.traps.length, 1);
});
