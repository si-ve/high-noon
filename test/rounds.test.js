import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createRoundState, startMatch, stopMatch, tickRound } from '../server/rounds.js';
const cfg = { roundsToWin: 2, freezeTime: 1, roundTime: 10, roundEndTime: 1, matchEndTime: 2 };
const both = { outlaws: 2, lawmen: 2 };
const live = () => { const s = createRoundState(cfg); startMatch(s); tickRound(s, 1.01, both); return s; };
test('startMatch → freeze round 1; after 1 s → live', () => {
  const s = createRoundState(cfg); assert.equal(s.phase, 'lobby');
  const ev = startMatch(s);
  assert.deepEqual(ev, [{ type: 'matchStart' }, { type: 'phase', phase: 'freeze', round: 1 }]);
  assert.deepEqual(tickRound(s, 0.5, both), []);
  assert.deepEqual(tickRound(s, 0.6, both), [{ type: 'phase', phase: 'live', round: 1 }]); assert.equal(s.phase, 'live');
});
test('elimination: lawmen alive 0 → outlaws win, streaks', () => {
  const s = live(); const ev = tickRound(s, 0.1, { outlaws: 1, lawmen: 0 });
  assert.deepEqual(ev[0], { type: 'roundWon', team: 'outlaws', reason: 'elimination' });
  assert.equal(s.score.outlaws, 1); assert.deepEqual(s.lossStreak, { outlaws: 0, lawmen: 1 }); assert.equal(s.phase, 'roundEnd');
});
test('simultaneous wipe → lawmen win', () => {
  const s = live(); const ev = tickRound(s, 0.1, { outlaws: 0, lawmen: 0 });
  assert.equal(ev[0].team, 'lawmen');
});
test('timeout → lawmen win reason timeout', () => {
  const s = live(); const ev = tickRound(s, 10.1, both);
  assert.deepEqual(ev[0], { type: 'roundWon', team: 'lawmen', reason: 'timeout' });
});
test('uncontested round never ends by elimination, only timeout', () => {
  const s = createRoundState(cfg); startMatch(s); tickRound(s, 1.01, { outlaws: 2, lawmen: 0 });
  assert.equal(s.contested, false);
  assert.deepEqual(tickRound(s, 0.1, { outlaws: 2, lawmen: 0 }), []);
  assert.equal(tickRound(s, 10, { outlaws: 2, lawmen: 0 })[0].reason, 'timeout');
});
test('roundEnd → freeze round 2; second win → matchWon then lobby', () => {
  const s = live(); tickRound(s, 0.1, { outlaws: 1, lawmen: 0 });
  assert.deepEqual(tickRound(s, 1.01, both), [{ type: 'phase', phase: 'freeze', round: 2 }]);
  tickRound(s, 1.01, both); tickRound(s, 0.1, { outlaws: 1, lawmen: 0 });
  const ev = tickRound(s, 1.01, both);
  assert.deepEqual(ev, [{ type: 'matchWon', team: 'outlaws' }, { type: 'phase', phase: 'matchEnd', round: 2 }]);
  assert.deepEqual(tickRound(s, 2.01, both), [{ type: 'phase', phase: 'lobby', round: 0 }]);
});
test('stopMatch from live returns to lobby; tick in lobby emits nothing', () => {
  const s = live(); assert.deepEqual(stopMatch(s), [{ type: 'phase', phase: 'lobby', round: 0 }]);
  assert.deepEqual(tickRound(s, 5, both), []);
});
test('objective: explosion → outlaws, defused → lawmen', () => {
  const x = live(); assert.deepEqual(tickRound(x, 0.1, both, 'exploded')[0], { type: 'roundWon', team: 'outlaws', reason: 'explosion' });
  const y = live(); assert.deepEqual(tickRound(y, 0.1, both, 'defused')[0], { type: 'roundWon', team: 'lawmen', reason: 'defused' });
});
test('objective planted: no timeout, outlaw wipe ignored, lawman wipe wins', () => {
  const x = live(); assert.deepEqual(tickRound(x, 100, { outlaws: 0, lawmen: 1 }, 'planted'), []);
  assert.equal(tickRound(x, 0.1, { outlaws: 0, lawmen: 0 }, 'planted')[0].team, 'outlaws');
});
