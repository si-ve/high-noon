import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, verdict } from '../tools/soak-report.js';

const minute = o => ({ gaps: Array.from({ length: 1800 }, () => 33.3), bytes: 16 * 60 * 8000, rssMB: 90, cpu: 20, bots: 16, expected: 16, seconds: 60, ...o });

test('a minute is summed up: updates, traffic and how evenly they came', () => {
  const s = summarize(minute({ gaps: [...Array(98).fill(33), 90, 120] }));
  assert.equal(s.gapP50, 33); assert.equal(s.gapP99, 120); assert.equal(s.gapMax, 120);
  assert.equal(s.kBsPerPlayer, 8); assert.ok(Math.abs(s.mbit - 1.02) < 0.05, `${s.mbit} Mbit/s`);
});
test('an even run with all players and steady memory passes', () => {
  assert.deepEqual(verdict([summarize(minute()), summarize(minute({ rssMB: 120 }))]), []);
});
test('lost players, uneven updates and growing memory are each named', () => {
  const bad = verdict([summarize(minute()), summarize(minute({ bots: 15, gaps: Array(100).fill(80), rssMB: 260 }))]);
  assert.equal(bad.length, 3);
  assert.match(bad.join(' '), /player/); assert.match(bad.join(' '), /update/); assert.match(bad.join(' '), /memory/);
});
test('a run that measured nothing does not pass', () => {
  assert.ok(verdict([]).length > 0);
  assert.ok(verdict([summarize(minute({ gaps: [] }))]).length > 0);
});
