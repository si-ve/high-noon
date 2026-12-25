import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { sightOf } from '../server/bots.js';
import { isDark, NIGHT_SIGHT, timeOfDay } from '../shared/hours.js';
import { advance, FAST, newGame, TEST_MAP } from './helpers.js';

test('every fourth round is fought in the dark, unless the host leaves the light on or another game is played', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 8].map(timeOfDay), ['noon', 'morning', 'noon', 'sunset', 'dusk', 'morning', 'dusk']);
  const at = o => isDark({ round: 4, phase: 'live', mode: 'dynamite', nightRounds: true, ...o });
  assert.ok(at({})); assert.ok(at({ phase: 'freeze' })); assert.ok(at({ phase: 'roundEnd' })); for (const o of [{ round: 3 }, { phase: 'lobby' }, { nightRounds: false }, { mode: 'gungame' }]) assert.ok(!at(o), JSON.stringify(o));
});
test('everybody is told that it is dark, and the host can switch it off', () => {
  const g = newGame(); const a = g.addPlayer('A').player; g.addPlayer('B'); g.startMatch(); assert.equal(g.snapshotFor(a.id).dark, false); g.rounds.round = 4; assert.equal(g.snapshotFor(a.id).dark, true); assert.equal(g.spectatorSnapshot().dark, true);
  assert.equal(g.setConfig({ nightRounds: 'no' }).ok, false); assert.equal(g.setConfig({ nightRounds: false }).ok, true); assert.equal(g.snapshotFor(a.id).dark, false);
});
test('a bot sees half as far in the dark, but a muzzle flash from anywhere', () => {
  const g = new Game({ config: FAST, map: TEST_MAP, rng: () => 0.5 }); const a = g.addPlayer('A').player; g.addPlayer('B'); g.startMatch(); advance(g, 0.2); assert.equal(g.phase, 'live');
  const day = sightOf(g, a); g.rounds.round = 4; const night = sightOf(g, a); assert.ok(night > 15 && night <= day * 0.6, `${night} of ${day}`); assert.equal(night, NIGHT_SIGHT, 'the help on a phone reaches just as far');
  a.flashedAt = g.time; assert.equal(sightOf(g, a), day); a.flashedAt = g.time - 3; assert.equal(sightOf(g, a), night);
});
