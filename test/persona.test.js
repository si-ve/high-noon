import { test } from 'node:test'; import assert from 'node:assert/strict';
import { advance, newGame, place } from './helpers.js';
import { PERSONAS, choosePersona } from '../server/persona.js';
import { thinkBot } from '../server/bots.js';

const LONG = { freezeTime: 0.1, roundTime: 60, roundEndTime: 0.1, matchEndTime: 0.1, roundsToWin: 9 };
// One bot of a kind against somebody who stands there; what it does over some ticks without the game moving it.
function watch(kind, distance, { gun = 'rifle', ticks = 40, setup = () => {} } = {}) {
  const g = newGame(LONG), ann = g.addPlayer('Ann').player, bot = g.addBot('lawmen').player; bot.persona = kind; g.startMatch(); advance(g, 0.2);
  place(ann, 0, -distance / 2); place(bot, 0, distance / 2 - 12, 0); g.map = { ...g.map, boxes: g.map.boxes.slice(0, 4) }; place(bot, 0, distance / 2);
  bot.weapons = { knife: {}, revolver: { mag: 6, reserve: 36 }, [gun]: { mag: 8, reserve: 30 } }; bot.current = gun; setup(g, bot, ann);
  const cmds = []; for (let i = 0; i < ticks; i++) { g.time += 1 / 30; cmds.push(thinkBot(g, bot, 1 / 30)); bot.yaw = cmds.at(-1).yaw; } return { g, bot, cmds, share: key => cmds.filter(c => c.keys[key]).length / cmds.length };
}
test('the bots of a side are of different kinds', () => {
  const g = newGame(LONG); for (let i = 0; i < 8; i++) g.addBot('lawmen'); const kinds = [...g.players.values()].map(p => p.persona);
  assert.equal(new Set(kinds.slice(0, 5)).size, Object.keys(PERSONAS).length);
  g.addBot('lawmen'); g.addBot('lawmen'); g.removeBot([...g.players.values()].find(p => p.persona === 'sneak').id); assert.equal(choosePersona(g, 'lawmen'), 'sneak', 'the next one fills the gap');
});
test('a rusher goes at you while shooting, a careful one keeps the distance', () => {
  assert.ok(watch('rusher', 14).share('f') > 0.6); assert.equal(watch('careful', 14).share('f'), 0); assert.ok(watch('careful', 6).share('b') > 0.6); assert.equal(watch('rusher', 6).share('b'), 0);
});
test('a sneaking one takes the boots off the boards when somebody is near, and runs when nobody is', () => {
  const near = watch('sneak', 14, { gun: 'sawedoff', setup: (g, bot, ann) => { bot.brain.memory = { x: ann.x, z: ann.z, until: g.time + 9 }; bot.yaw = Math.PI; ann.alive = false; g.players.get(ann.id).alive = false; } });
  assert.ok(near.share('walk') > 0.6, String(near.share('walk')));
  const alone = watch('sneak', 14, { setup: (g, bot, ann) => { ann.alive = false; } }); assert.equal(alone.share('walk'), 0);
});
test('a bot without a kind behaves as before', () => { const w = watch(undefined, 14); assert.equal(w.share('f') + w.share('b') + w.share('walk'), 0); assert.equal(newGame().addBot().player.persona, 'gunhand', 'and the first of a side is one of those'); });
