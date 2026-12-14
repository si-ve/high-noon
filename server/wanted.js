// Wanted: a killing streak puts a bounty on your head.
import { BOUNTY, WANTED_STREAK } from '../shared/constants.js';
import { addMoney } from './economy.js';

export function resetWanted(p) { p.streak = 0; p.wanted = false; p.bountyBonus = 0; }

// Call for every death; `killer` is null when the town itself got them (keg, big explosion).
export function noteKill(game, killer, victim) {
  if (victim.wanted && killer && killer !== victim) {
    const amount = BOUNTY + (victim.bountyBonus ?? 0);      // more, if they played it cool
    addMoney(killer, amount);
    game.events.push({ type: 'bounty', id: killer.id, target: victim.id, amount });
  }
  resetWanted(victim);
  if (!killer || killer === victim) return;
  killer.streak = (killer.streak ?? 0) + 1;
  if (killer.streak >= WANTED_STREAK && !killer.wanted && killer.alive) {
    killer.wanted = true;
    game.events.push({ type: 'wanted', id: killer.id, amount: BOUNTY });
  }
}
