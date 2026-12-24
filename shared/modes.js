// What a match is about. Dynamite is the usual game in rounds; the other two are one long fight in which the dead come back
// (server/modes.js).
import { WEAPONS } from './weapons.js';

export const MODES = {
  dynamite: { name: 'Dynamite', blurb: 'Rounds: plant the bundle or stop it' },
  deathmatch: { name: 'Team Deathmatch', blurb: 'The dead come back; the side with the most kills wins' },
  gungame: { name: 'Gun Game', blurb: 'Every kill gives the next gun; the first kill with the last one wins' },
};
export const isArena = mode => mode === 'deathmatch' || mode === 'gungame';
// Gun Game, from the strong to the awkward. The knife counts at every step (and sends its victim one down), so nobody is stuck
// on a gun they cannot use; as the last step it wins.
export const LADDER = ['rifle', 'evans', 'carbine', 'shotgun', 'colts', 'walker', 'revolver', 'sawedoff', 'bow', 'dynamite', 'knife'];
export const gunAt = step => WEAPONS[LADDER[Math.max(0, Math.min(LADDER.length - 1, step))]];
