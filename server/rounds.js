import { LADDER, isArena } from '../shared/modes.js';

export function createRoundState(cfg) {
  return { phase: 'lobby', timeLeft: 0, round: 0, score: { outlaws: 0, lawmen: 0 }, lossStreak: { outlaws: 0, lawmen: 0 }, contested: false, lastWinner: null, swapped: false, cfg };
}
// Half-time: the sides trade places, and so do the scores and the losing streaks, which belong to the people, not to the name of the side.
export const SWAP_MIN_ROUNDS = 4;                 // a very short match has no half-time
function swapSides(s) {
  const flip = o => ({ outlaws: o.lawmen, lawmen: o.outlaws });
  s.swapped = true; s.score = flip(s.score); s.lossStreak = flip(s.lossStreak); s.lastWinner = null;
  return { type: 'sidesSwapped' };
}
const phaseEv = s => ({ type: 'phase', phase: s.phase, round: s.round });
function enter(s, phase, time) { s.phase = phase; s.timeLeft = time; }

const SHORT_FREEZE = 5, OVERTIME = 120;           // nobody shops before a Gun Game; a tie nobody breaks goes to the Lawmen, who hold the town
// One long fight (server/modes.js): the first side at the target has it, or whoever is ahead when the time is up.
function tickArena(s, target) {
  const { outlaws, lawmen } = s.score, ahead = outlaws === lawmen ? null : outlaws > lawmen ? 'outlaws' : 'lawmen';
  if (!(ahead && Math.max(outlaws, lawmen) >= target) && !(s.timeLeft <= 0 && (ahead || s.timeLeft <= -OVERTIME))) return [];
  enter(s, 'matchEnd', s.cfg.matchEndTime); return [{ type: 'matchWon', team: ahead ?? 'lawmen' }, phaseEv(s)];
}

export function startMatch(s) {
  s.score = { outlaws: 0, lawmen: 0 }; s.lossStreak = { outlaws: 0, lawmen: 0 }; s.round = 1; s.lastWinner = null; s.swapped = false; s.hero = null;
  enter(s, 'freeze', s.cfg.mode === 'gungame' ? Math.min(SHORT_FREEZE, s.cfg.freezeTime) : s.cfg.freezeTime);
  return [{ type: 'matchStart' }, phaseEv(s)];
}
// The lobby starts from nil; the end screen before it still shows how the match ended.
export function stopMatch(s) {
  s.round = 0; s.score = { outlaws: 0, lawmen: 0 }; enter(s, 'lobby', 0); return [phaseEv(s)];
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
      enter(s, 'live', isArena(s.cfg.mode) ? s.cfg.matchTime : s.cfg.roundTime); return [phaseEv(s)];
    case 'live':
      if (isArena(s.cfg.mode)) return tickArena(s, s.cfg.mode === 'gungame' ? LADDER.length : s.cfg.killsToWin);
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
      // The host may change the rounds to win at any time: whoever is ahead then has it, and the sides swap once, not never or twice.
      if (Math.max(s.score.outlaws, s.score.lawmen) >= s.cfg.roundsToWin) {
        const team = s.score.outlaws === s.score.lawmen ? s.lastWinner : s.score.outlaws > s.score.lawmen ? 'outlaws' : 'lawmen';
        enter(s, 'matchEnd', s.cfg.matchEndTime); return [{ type: 'matchWon', team }, phaseEv(s)];
      }
      s.round++; enter(s, 'freeze', s.cfg.freezeTime);
      if (!s.swapped && s.cfg.roundsToWin >= SWAP_MIN_ROUNDS && s.round >= s.cfg.roundsToWin) return [swapSides(s), phaseEv(s)];
      return [phaseEv(s)];
    case 'matchEnd':
      if (s.timeLeft > 0) return [];
      return stopMatch(s);
  }
  return [];
}
