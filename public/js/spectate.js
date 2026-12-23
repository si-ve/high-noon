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
// Where the big screen's camera is: on an oval over the edge of the map, looking at its middle. Out on a larger map, farther away and higher.
export function orbit({ minX, maxX, minZ, maxZ }, angle) {
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, dx = Math.cos(angle) * (maxX - minX) * 0.3375, dz = Math.sin(angle) * (maxZ - minZ) / 3;
  const y = 17 * Math.max(1, Math.min(2, (maxX - minX) / 80));
  return { x: cx + dx, y, z: cz + dz, yaw: Math.atan2(dx, dz), pitch: -Math.atan2(y - 1, Math.hypot(dx, dz)) };
}
