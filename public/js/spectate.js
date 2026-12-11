// Pure helpers for choosing which player a dead player watches.
function candidates(players, myTeam, localId) {
  const alive = players.filter(p => p.alive && p.id !== localId).sort((a, b) => a.id - b.id);
  const mates = alive.filter(p => p.team === myTeam);
  return mates.length ? mates : alive;
}
export function chooseSpectateTarget(players, myTeam, localId, preferredId) {
  if (preferredId != null && preferredId !== localId && players.some(p => p.id === preferredId && p.alive)) return preferredId;
  return candidates(players, myTeam, localId)[0]?.id ?? null;
}
export function nextTarget(players, myTeam, localId, currentId) {
  const c = candidates(players, myTeam, localId);
  if (!c.length) return null;
  const i = c.findIndex(p => p.id === currentId);
  return c[(i + 1) % c.length].id;
}
