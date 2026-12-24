// The words for what kind of match it is (shared/modes.js).
import { LADDER, MODES, gunAt } from '../../shared/modes.js';

const gunName = step => gunAt(step).short ?? gunAt(step).name;
// The line under the score.
export function modeGoal({ mode = 'dynamite', phase, round, roundsToWin, target, step = 0 }) {
  if (mode === 'deathmatch') return `Team Deathmatch · first to ${target} kills`;
  if (mode === 'gungame') return phase === 'lobby' ? `Gun Game · ${LADDER.length} guns` : `Gun Game · gun ${Math.min(step, LADDER.length - 1) + 1} of ${LADDER.length}: ${gunName(step)}`;
  return phase === 'lobby' ? `First to ${roundsToWin} rounds` : `Round ${round} · first to ${roundsToWin}`;
}
// The line that says what to do now.
export function modeObjective({ mode, phase, me }) {
  if (phase !== 'live' && phase !== 'freeze') return '';
  if (mode === 'deathmatch') return me.alive && me.shop && phase === 'live' ? 'The shop is open for a moment' : '';
  const next = me.step ?? 0;
  return next >= LADDER.length - 1 ? '🔪 One more kill with the knife wins the match!' : `Next gun: ${gunName(next + 1)}`;
}
export const modeStart = (mode, usual) => (mode === 'deathmatch' ? 'Buy time! Then the side with the most kills wins' : mode === 'gungame' ? 'Gun Game: every kill gives you the next gun' : usual);
export const modeName = mode => MODES[mode]?.name ?? MODES.dynamite.name;
// A new gun, or one lost to somebody's knife.
export function stepText(e, myId) {
  if (e.id === myId) return e.step >= LADDER.length ? '' : `▲ ${gunName(e.step)}`;
  return e.from === myId ? '▼ Knifed: one gun back' : '';
}
