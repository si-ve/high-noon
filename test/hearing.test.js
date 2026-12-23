// What bots hear: shots, blasts, running boots and a hissing stick of dynamite.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { thinkBot } from '../server/bots.js';
import { TICK_DT } from '../shared/constants.js';
import { FAST, TEST_MAP, advance, place } from './helpers.js';

// A Lawman bot looking away (yaw 0 = towards -z) from a person who is behind it, on an open field.
function field(z = 12) {
  const game = new Game({ config: { ...FAST, roundTime: 60 }, map: { ...TEST_MAP, boxes: TEST_MAP.boxes.slice(0, 4) }, rng: () => 0.5 });
  const ann = game.addPlayer('Ann').player, bot = game.addBot('lawmen').player;
  game.startMatch(); advance(game, 0.2);
  place(bot, 10, -20, 0); place(ann, 10, -20 + z, 0); bot.brain.memory = null; bot.brain.heard = null; bot.brain.lookAt = 0;
  const think = () => { place(bot, 10, -20, 0); return thinkBot(game, bot, TICK_DT); };
  return { game, ann, bot, think };
}
const near = (m, p, r) => !!m && Math.hypot(m.x - p.x, m.z - p.z) <= r;

test('a shot close by: the bot goes to see, roughly there', () => {
  const { game, ann, bot, think } = field(14);
  think(); assert.equal(bot.brain.memory, null, 'it has not seen anybody');
  ann.weapons.revolver.mag = 6; game.tryFire(ann); think();
  assert.ok(near(bot.brain.memory, ann, 4), JSON.stringify(bot.brain.memory));
});
test('a bow is silent, a comrade is no alarm, and the warm-up is just noise', () => {
  const bow = field(14); Object.assign(bow.ann, { current: 'bow', weapons: { bow: { mag: 1, reserve: 5 } } });
  bow.game.tryFire(bow.ann); bow.think(); assert.equal(bow.bot.brain.memory, null);
  const mate = field(14), pal = mate.game.addPlayer('Pal').player; Object.assign(pal, { team: 'lawmen', alive: true, hp: 100 }); place(pal, 10, -14); place(mate.ann, -28, 28);
  mate.game.tryFire(pal); mate.think(); assert.equal(mate.bot.brain.memory, null);
  const warm = field(14); warm.game.stopMatch(); advance(warm.game, 0.1); place(warm.ann, 10, -6); warm.bot.brain.memory = null;
  warm.game.tryFire(warm.ann); warm.think(); assert.equal(warm.bot.brain.memory, null);
});
test('a shot far off only turns the head of a bot that stands still', () => {
  const { game, ann, bot } = field(40); game.boxes.push(TEST_MAP.boxes[4]);                        // a wall between them
  place(bot, 0, -6, 0); place(ann, 0, 28); Object.assign(bot.brain, { wander: [0, -6], wanderAt: game.time + 99, lookAt: 0 });
  assert.equal(thinkBot(game, bot, TICK_DT).yaw, 0, 'nothing to look round for'); ann.weapons.revolver.mag = 6; game.tryFire(ann);
  for (let i = 0; i < 30; i++) { const cmd = thinkBot(game, bot, TICK_DT); assert.equal(cmd.keys.f, false); bot.yaw = cmd.yaw; }
  assert.equal(bot.brain.memory, null, 'too far to go and see');
  assert.ok(Math.cos(bot.yaw) < -0.95, `looks that way: ${bot.yaw}`);
});
test('running boots are heard behind the back, sneaking ones are not', () => {
  const run = field(8); Object.assign(run.ann, { vx: 5, sneaking: false }); run.think(); assert.ok(near(run.bot.brain.memory, run.ann, 4));
  const sneak = field(8); Object.assign(sneak.ann, { vx: 2, sneaking: true }); sneak.think(); assert.equal(sneak.bot.brain.memory, null);
  const far = field(15); Object.assign(far.ann, { vx: 5, sneaking: false }); far.think(); assert.equal(far.bot.brain.memory, null);
  const horse = field(15); Object.assign(horse.ann, { vx: 8, riding: {}, sneaking: false }); horse.think(); assert.ok(horse.bot.brain.memory, 'hoofs carry farther');
});
test('a hissing stick at the feet: step away from it, but not from a comrade’s, which does no harm', () => {
  const { game, ann, think } = field(30);
  const stick = team => game.dynamites.set(1, { id: 1, kind: 'dynamite', owner: ann.id, team, x: 10, y: 0.1, z: -18, vx: 0, vy: 0, vz: 0, explodeAt: game.time + 1.5 });
  const before = think().yaw; stick('lawmen'); assert.equal(think().yaw, before);
  stick('outlaws'); const cmd = think();
  assert.equal(cmd.keys.f, true); assert.ok(Math.cos(cmd.yaw) > 0.9, `away from it, towards -z: ${cmd.yaw}`);
});
