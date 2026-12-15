export function createRoundState(cfg) {
  return { phase: 'lobby', timeLeft: 0, round: 0, score: { outlaws: 0, lawmen: 0 }, lossStreak: { outlaws: 0, lawmen: 0 }, contested: false, lastWinner: null, cfg };
}
// Half-time: the sides trade places, and so do the scores and the losing streaks, which belong to the people, not to the name of the side.
export const SWAP_MIN_ROUNDS = 4;                 // a very short match has no half-time
function swapSides(s) {
  const flip = o => ({ outlaws: o.lawmen, lawmen: o.outlaws });
  s.score = flip(s.score); s.lossStreak = flip(s.lossStreak); s.lastWinner = null;
  return { type: 'sidesSwapped' };
}
const phaseEv = s => ({ type: 'phase', phase: s.phase, round: s.round });
function enter(s, phase, time) { s.phase = phase; s.timeLeft = time; }

export function startMatch(s) {
  s.score = { outlaws: 0, lawmen: 0 }; s.lossStreak = { outlaws: 0, lawmen: 0 }; s.round = 1; s.lastWinner = null;
  enter(s, 'freeze', s.cfg.freezeTime);
  return [{ type: 'matchStart' }, phaseEv(s)];
}
export function stopMatch(s) {
  s.round = 0; enter(s, 'lobby', 0); return [phaseEv(s)];
}
function win(s, team, reason) {
  const other = team === 'outlaws' ? 'lawmen' : 'outlaws';
  s.score[team]++; s.lossStreak[team] = 0; s.lossStreak[other]++; s.lastWinner = team;
  enter(s, 'roundEnd', s.cfg.roundEndTime);
  return [{ type: 'roundWon', team, reason }, phaseEv(s)];
}
export function tickRound(s, dt, alive, objective = 'none') {
  if (s.phase === 'lobby') return [];
  s.timeLeft -= dt;
  switch (s.phase) {
    case 'freeze':
      if (s.timeLeft > 0) return [];
      s.contested = alive.outlaws > 0 && alive.lawmen > 0;
      enter(s, 'live', s.cfg.roundTime); return [phaseEv(s)];
    case 'live':
      if (objective === 'exploded') return win(s, 'outlaws', 'explosion');
      if (objective === 'defused') return win(s, 'lawmen', 'defused');
      if (objective === 'planted') return s.contested && alive.lawmen === 0 ? win(s, 'outlaws', 'elimination') : [];
      if (s.contested) {
        if (alive.lawmen === 0) return win(s, alive.outlaws > 0 ? 'outlaws' : 'lawmen', 'elimination');
        if (alive.outlaws === 0) return win(s, 'lawmen', 'elimination');
      }
      if (s.timeLeft <= 0) return win(s, 'lawmen', 'timeout');
      return [];
    case 'roundEnd':
      if (s.timeLeft > 0) return [];
      if (s.score[s.lastWinner] >= s.cfg.roundsToWin) {
        enter(s, 'matchEnd', s.cfg.matchEndTime); return [{ type: 'matchWon', team: s.lastWinner }, phaseEv(s)];
      }
      s.round++; enter(s, 'freeze', s.cfg.freezeTime);
      if (s.cfg.roundsToWin >= SWAP_MIN_ROUNDS && s.round - 1 === s.cfg.roundsToWin - 1) return [swapSides(s), phaseEv(s)];
      return [phaseEv(s)];
    case 'matchEnd':
      if (s.timeLeft > 0) return [];
      s.round = 0; enter(s, 'lobby', 0); return [phaseEv(s)];
  }
  return [];
}
