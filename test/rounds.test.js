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

test('half-time: after roundsToWin - 1 rounds the sides, the scores and the losing streaks trade places', async () => {
  const { SWAP_MIN_ROUNDS } = await import('../server/rounds.js');
  const s = createRoundState({ ...cfg, roundsToWin: 5 }); startMatch(s); tickRound(s, 1.01, both);
  let swapped = 0;
  for (let round = 1; round <= 4; round++) {
    const ev = tickRound(s, 0.1, { outlaws: 1, lawmen: 0 });                        // outlaws win each round
    assert.equal(ev[0].type, 'roundWon');
    const next = tickRound(s, 1.01, both);                                           // round end over → the next freeze
    swapped += next.filter(e => e.type === 'sidesSwapped').length;
    if (round < 4) assert.equal(next.some(e => e.type === 'sidesSwapped'), false, `no swap after round ${round}`);
    else assert.equal(next[0].type, 'sidesSwapped', 'the swap comes before the new phase');
    tickRound(s, 1.01, both);                                                         // freeze → live
  }
  assert.equal(swapped, 1);
  assert.deepEqual(s.score, { outlaws: 0, lawmen: 4 }, 'the four wins go with the people who won them');
  assert.ok(SWAP_MIN_ROUNDS >= 3);
});
test('a short match (first to 2) has no half-time', () => {
  const s = createRoundState(cfg); startMatch(s); tickRound(s, 1.01, both);
  tickRound(s, 0.1, { outlaws: 1, lawmen: 0 });
  assert.equal(tickRound(s, 1.01, both).some(e => e.type === 'sidesSwapped'), false);
});
// Outlaws win every round until the match is over; `change(s, round)` may alter the settings after a round. Returns the rounds after which the sides swapped.
function playThrough(roundsToWin, change = () => {}) {
  const s = createRoundState({ ...cfg, roundsToWin }), swaps = []; startMatch(s); let winner = 'outlaws';
  for (let round = 1; round < 60; round++) {
    tickRound(s, 1.01, both); tickRound(s, 0.1, { outlaws: winner === 'outlaws' ? 1 : 0, lawmen: winner === 'lawmen' ? 1 : 0 });
    winner = winner === 'outlaws' ? 'lawmen' : 'outlaws'; change(s, round);
    const ev = tickRound(s, 1.01, both); if (ev.some(e => e.type === 'sidesSwapped')) swaps.push(round);
    if (ev.some(e => e.type === 'matchWon')) return { swaps, s };
  }
  throw new Error('the match never ended');
}
test('changing the rounds to win in the middle of a match: the sides still swap exactly once', () => {
  assert.deepEqual(playThrough(8).swaps, [7]);
  assert.deepEqual(playThrough(8, (s, round) => { if (round === 6) s.cfg.roundsToWin = 5; }).swaps, [6], 'past the new half-time already: at the next chance');
  assert.deepEqual(playThrough(5, (s, round) => { if (round === 6) s.cfg.roundsToWin = 8; }).swaps, [4], 'not a second time');
});
test('a target lowered below a team\'s score ends the match for the team that is ahead', () => {
  const s = createRoundState({ ...cfg, roundsToWin: 3 }); startMatch(s); s.score = { outlaws: 2, lawmen: 0 }; s.cfg.roundsToWin = 2;
  tickRound(s, 1.01, both); tickRound(s, 0.1, { outlaws: 0, lawmen: 1 });
  assert.deepEqual(tickRound(s, 1.01, both)[0], { type: 'matchWon', team: 'outlaws' });
});
test('the lobby starts from nil: no score left over from the last match', () => {
  const s = live(); tickRound(s, 0.1, { outlaws: 1, lawmen: 0 }); stopMatch(s); assert.deepEqual(s.score, { outlaws: 0, lawmen: 0 });
  assert.deepEqual(playThrough(2).s.phase, 'matchEnd'); const { s: done } = playThrough(2); assert.ok(done.score.outlaws + done.score.lawmen > 0, 'the end screen still shows it');
  tickRound(done, 2.01, both); assert.equal(done.phase, 'lobby'); assert.deepEqual(done.score, { outlaws: 0, lawmen: 0 });
});
