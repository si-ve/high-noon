import { test } from 'node:test'; import assert from 'node:assert/strict';
import { advance, liveGame, place } from './helpers.js';
import { summaryLines } from '../public/js/logic.js';

const kill = (game, by, victim, weapon = 'revolver') => { victim.alive = true; victim.hp = 1; game.applyDamage(by, victim, 50, false, weapon); };
const tale = (game, p) => game.drainEvents().find(e => e.type === 'matchWon').tales.find(t => t.id === p.id);
const LONG = { freezeTime: 0.1, roundTime: 30, roundEndTime: 0.1, matchEndTime: 5, roundsToWin: 1 };

test('at the end of a match everybody is told their best streak and their longest shot', () => {
  const { game, a, b, d } = liveGame(LONG);
  a.shots = 20; a.shotsHit = 5; place(b, 0, -24); kill(game, a, b); place(b, 0, -9); kill(game, a, b, 'rifle'); place(b, 0, -28); kill(game, a, b, 'keg'); kill(game, a, d); advance(game, 1);
  assert.deepEqual(tale(game, a), { id: a.id, kills: 4, deaths: 0, streak: 4, longest: 35, gun: 'revolver', hits: 25 }, 'the keg is no shot; the fourth was 35 m off');
});
test('a streak ends with a death, the best one is kept', () => {
  const { game, a, b, d } = liveGame(LONG);
  kill(game, a, b); kill(game, a, b); kill(game, b, a); a.alive = true; a.hp = 100; kill(game, a, b); kill(game, a, d); game.applyDamage(b, a, 200, false, 'knife'); advance(game, 1);
  assert.equal(a.bestStreak, 2);
});
test('the record of a match before does not count in the next', () => {
  const { game, a, b } = liveGame(LONG); kill(game, a, b); game.stopMatch(); game.startMatch(); assert.deepEqual([a.bestStreak, a.longest], [0, 0]);
});
test('who drops out for a moment keeps their record', () => {
  const { game, a, b } = liveGame(LONG); a.token = 't'; place(b, 0, -20); kill(game, a, b); game.removePlayer(a.id);
  const back = game.addPlayer('A', 't').player; assert.deepEqual([back.bestStreak, back.longest, back.longestGun], [1, 20, 'revolver']);
});
test('the summary leaves out what did not happen', () => {
  assert.deepEqual(summaryLines({ kills: 12, deaths: 7, streak: 4, longest: 48, gun: 'rifle', hits: 41 }), ['12 kills, 7 deaths', 'Best streak: 4 in one life', 'Longest shot: 48 m (Rifle)', '41% of your shots hit']);
  assert.deepEqual(summaryLines({ kills: 1, deaths: 1, streak: 1, longest: 0, gun: null, hits: null }), ['1 kill, 1 death']);
  assert.deepEqual(summaryLines(undefined), []);
});
