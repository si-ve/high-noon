// The log for the host tells what was played, for how long, by how many (H1), and how smoothly it ran on every device (F2).
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createMatchLog } from '../server/matchlog.js';
import { createFrameReport } from '../public/js/framerate.js';
import { parseClientMessage } from '../shared/protocol.js';
import { framesText } from '../public/js/logic.js';
import { FAST, newGame } from './helpers.js';

function played(config = {}) {
  let clock = 0; const lines = [], game = newGame({ ...FAST, ...config });
  const log = createMatchLog(game, (event, fields) => lines.push([event, fields]), { now: () => clock }); game.onMatchEnd = (_, winner) => log.won(winner);
  const [a, b] = ['A', 'B'].map((n, i) => game.addPlayer(n, undefined, undefined, { touch: i === 0 }).player); game.addBot();
  const run = seconds => { for (let i = 0; i < seconds * 30; i++) { game.tick(1 / 30); log.tick(); clock += 1000 / 30; } };
  return { game, a, b, lines, run };
}
test('a match is written down when it begins, with map, mode, goal and who is there', () => {
  const { game, lines, run } = played(); run(1); assert.deepEqual(lines, [], 'nothing in the warm-up');
  game.startMatch(); run(0.2);
  assert.deepEqual(lines, [['match-start', { map: undefined, mode: 'dynamite', goal: 2, phones: 1, computers: 1, bots: 1 }]]);
});
test('and when it ends, with the winner, the score, the rounds and how long it took', () => {
  const { game, lines, run } = played(); game.startMatch();
  for (let i = 0; i < 2; i++) { while (game.phase !== 'live') run(0.1); for (const p of game.players.values()) if (p.team === 'lawmen') game.applyDamage(null, p, 999, false, 'fire'); run(0.3); }
  const [event, end] = lines.at(-1); assert.equal(event, 'match-end'); assert.equal(end.winner, 'outlaws'); assert.equal(end.score, '2:0'); assert.equal(end.rounds, 2); assert.match(end.after, /^\d+s$/); assert.equal(end.phones, 1);
  run(1); assert.equal(lines.length, 2, 'one line for each');
});
test('a match the host stops, or everybody leaves, has no winner', () => {
  const { game, lines, run } = played({ roundsToWin: 30 }); game.startMatch(); run(5); game.stopMatch(); run(0.1);
  assert.deepEqual([lines[1][0], lines[1][1].winner, lines[1][1].after], ['match-end', 'nobody', '5s']);
});
test('people who are asleep or gone are not counted as playing', () => {
  const { game, a, lines, run } = played(); game.fallAsleep(a.id); game.startMatch(); run(0.1); assert.equal(lines[0][1].phones, 0); assert.equal(lines[0][1].computers, 1);
});

// ---- F2 ----
const feed = (report, ms, seconds, from = 0) => { let out = null, t = from; while (t < from + seconds * 1000) { t += ms; out = report.frame(ms, t) ?? out; } return [out, t]; };
test('every ten seconds a page says how many frames it drew, and how slow its slow ones were', () => {
  const report = createFrameReport(); const [steady, t] = feed(report, 1000 / 60, 10.1); assert.deepEqual(steady, { fps: 60, low: 60 });
  let out = null, at = t; for (let i = 0; i < 700 && !out; i++) { const ms = i % 10 ? 1000 / 60 : 100; at += ms; out = report.frame(ms, at); }
  assert.ok(out.fps > 35 && out.fps < 50, `${out.fps}`); assert.equal(out.low, 10, 'one frame in ten took a tenth of a second');
});
test('a while in another app is not a slow picture', () => {
  const report = createFrameReport(); feed(report, 20, 5); assert.equal(report.frame(40000, 45000), null); assert.deepEqual(feed(report, 20, 10.1, 45000)[0], { fps: 50, low: 50 });
});
test('the host sees at a glance which device struggles', () => {
  assert.equal(framesText(null), '–'); assert.equal(framesText({ fps: 58, low: 31, quality: 'high' }), '58 / 31'); assert.equal(framesText({ fps: 22, low: 12, quality: 'low' }), '⚠ 22 / 12 (low graphics)'); assert.equal(framesText({ fps: 30, low: 29, quality: 'medium' }), '30 / 29', 'a limit of 30 is no trouble');
});
test('only sensible numbers are taken from a page', () => {
  const read = m => parseClientMessage(JSON.stringify({ t: 'fps', ...m })); assert.deepEqual(read({ fps: 58, low: 31, quality: 'low', name: 'x' }), { t: 'fps', fps: 58, low: 31, quality: 'low' });
  for (const bad of [{}, { fps: -1, low: 1, quality: 'low' }, { fps: 60, low: 9999, quality: 'low' }, { fps: 60, low: 30, quality: 'ultra' }, { fps: 5.5, low: 3, quality: 'low' }]) assert.equal(read(bad), null);
});
