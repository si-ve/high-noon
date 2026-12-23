// The election of the next map on the end screen: up to three maps, one vote for every person, which can be changed until the
// screen closes. The host opens and counts it (server/host.js, rotation 'vote').
export const CHOICES = 3;
const count = game => { const n = game.vote.maps.map(() => 0); for (const [id, i] of game.vote.by) if (game.players.has(id)) n[i]++; return n; };

export function openVote(game, maps, rng) {
  const pool = [...maps], picked = [];
  while (pool.length && picked.length < CHOICES) picked.push(...pool.splice(Math.floor(rng() * pool.length), 1));
  game.vote = picked.length > 1 ? { maps: picked, by: new Map() } : null;        // a single map is no choice
}
export function castVote(game, id, n) {
  const p = game.players.get(id);
  if (!game.vote || !p || p.bot || !Number.isInteger(n) || !game.vote.maps[n]) return;
  game.vote.by.set(id, n);
}
// The winner; a tie (or no vote at all) is settled by chance between the first ones. Null when there was no election.
export function closeVote(game, rng) {
  if (!game.vote) return null;
  const n = count(game), most = Math.max(...n), first = game.vote.maps.filter((_, i) => n[i] === most);
  game.vote = null; return first[Math.floor(rng() * first.length)];
}
export const voteView = game => (game.vote ? { maps: game.vote.maps, counts: count(game) } : null);
