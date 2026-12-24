// What kind of gunfighter a computer player is. Each bot of a side gets another one, so that they do not all come the same way and
// fight at the same distance. Everything is a small change to what server/bots.js does anyway; how well it aims is the host's
// setting for all of them.
//   reach    how far away it starts a fight (x the usual for the gun)     near     in a fight: closer than this it backs away
//   push     in a fight: goes at them until this near                      chase    seconds it goes after somebody out of sight
//   crouch   how readily it shoots crouched (x)                            sneaks   walks without a sound this near to an enemy
//   lanes    'middle', 'round' (always an alley) or as it comes             guns     what it wants from the shop, best first
export const PERSONAS = {
  gunhand: { name: 'Gunhand', reach: 1, push: 0, near: 0, chase: 5, crouch: 1, sneaks: 0, lanes: null, guns: null },
  rusher: { name: 'Rusher', reach: 0.95, push: 7, near: 0, chase: 8, crouch: 0, sneaks: 0, lanes: 'middle', guns: ['evans', 'shotgun'] },
  careful: { name: 'Careful', reach: 1.15, push: 0, near: 9, chase: 2.5, crouch: 1.8, sneaks: 0, lanes: null, guns: ['rifle', 'buffalo'] },
  flanker: { name: 'Flanker', reach: 0.9, push: 0, near: 0, chase: 6, crouch: 1, sneaks: 0, lanes: 'round', guns: ['carbine', 'evans', 'rifle'] },
  sneak: { name: 'Sneak', reach: 0.85, push: 0, near: 0, chase: 5, crouch: 1.3, sneaks: 16, lanes: 'round', guns: ['rifle', 'carbine'] },
};
export const personaOf = p => PERSONAS[p.persona] ?? PERSONAS.gunhand;
// The kind the side has fewest of.
export function choosePersona(game, team) {
  const count = id => [...game.players.values()].filter(p => p.bot && p.team === team && p.persona === id).length;
  return Object.keys(PERSONAS).reduce((a, b) => (count(b) < count(a) ? b : a));
}
