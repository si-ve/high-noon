import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from './helpers.js';
import { createLeaderboard } from '../server/leaderboard.js';

const sum = (g, team) => [...g.players.values()].filter(p => p.team === team).reduce((s, p) => s + g.skillOf(p), 0);
test('the hall of fame knows how good somebody is, and thinks nothing special of a stranger or of one lucky match', () => {
  const b = createLeaderboard(); b.record([{ name: 'Ace', token: 'a', team: 'outlaws', kills: 90, deaths: 30 }, { name: 'New', token: 'n', team: 'outlaws', kills: 2, deaths: 0 }], 'outlaws');
  assert.ok(b.skill('a') > 2.3); assert.equal(b.skill('nobody'), 1); assert.equal(b.skill(undefined), 1); assert.ok(b.skill('n') < 1.5);
});
test('balanced teams: as many on each side, the good ones apart, whatever side they were on', () => {
  const g = newGame(), skills = { A: 3, B: 2.8, C: 1, D: 1, E: 0.5, F: 0.4 };
  for (const n of Object.keys(skills)) g.addPlayer(n);
  g.skillOf = p => skills[p.name] ?? 1; for (const p of g.players.values()) p.team = 'outlaws';
  assert.equal(g.balanceTeams().ok, true); const c = g.teamCounts(); assert.deepEqual([c.outlaws, c.lawmen], [3, 3]);
  const at = n => [...g.players.values()].find(p => p.name === n).team; assert.notEqual(at('A'), at('B'));
  assert.ok(Math.abs(sum(g, 'outlaws') - sum(g, 'lawmen')) <= 0.5, `${sum(g, 'outlaws')} against ${sum(g, 'lawmen')}`);
});
test('balanced teams split the phones and the bots too, and only in the lobby', () => {
  const g = newGame(); for (let i = 0; i < 4; i++) g.addPlayer('Phone' + i, undefined, undefined, { touch: true }); g.addPlayer('X'); g.addPlayer('Y'); g.addBot(); g.addBot();
  g.balanceTeams(); for (const only of [p => p.touch, p => !p.touch && !p.bot, p => p.bot]) { const c = g.teamCounts(only); assert.equal(c.outlaws, c.lawmen); }
  g.startMatch(); assert.equal(g.balanceTeams().reason, 'not-in-lobby');
});
