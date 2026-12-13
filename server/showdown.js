// Showdown: when a team fight comes down to one against one, both hold their fire until "DRAW!".
import { SHOWDOWN_BONUS, SHOWDOWN_HOLD } from '../shared/constants.js';
import { addMoney } from './economy.js';

export function createShowdown() { return { active: false, eligible: false, done: false, ids: [], until: 0, called: false }; }
export const resetShowdown = game => { Object.assign(game.showdown, createShowdown()); };

const alive = game => [...game.players.values()].filter(p => p.alive);
const count = (list, team) => list.filter(p => p.team === team).length;

export function armShowdown(game) {          // at the start of the fight
  const list = alive(game);
  game.showdown.eligible = count(list, 'outlaws') >= 2 && count(list, 'lawmen') >= 2;
}
export function tickShowdown(game) {
  const s = game.showdown;
  if (game.phase !== 'live') return;
  if (!s.done && s.eligible && game.bomb.state !== 'planted') {
    const list = alive(game);
    if (count(list, 'outlaws') === 1 && count(list, 'lawmen') === 1) {
      Object.assign(s, { active: true, done: true, ids: list.map(p => p.id), until: game.time + SHOWDOWN_HOLD });
      game.events.push({ type: 'showdown', ids: s.ids });
    }
  }
  if (s.active && !s.called && game.time >= s.until) { s.called = true; game.events.push({ type: 'draw' }); }
}
export const holdFire = game => game.showdown.active && game.time < game.showdown.until;
export function rewardShowdown(game, winningTeam) {
  if (!game.showdown.active) return;
  for (const id of game.showdown.ids) {
    const p = game.players.get(id);
    if (p?.alive && p.team === winningTeam) { addMoney(p, SHOWDOWN_BONUS); game.rosterDirty = true; }
  }
}
export function showdownView(game) {
  const s = game.showdown;
  return s.active && game.phase === 'live' ? { ids: s.ids, hold: Math.max(0, s.until - game.time) } : null;
}
