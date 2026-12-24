// What do we play next? One ballot with a question for the game and one for the map: at the end of a match, or in the warm-up when
// the host calls it. Everybody has one vote for each question and may change it until the time is up. The host (server/host.js)
// opens it and puts the result into force.
export const CHOICES = 3;               // maps to choose from
export const ALL_IN = 3;                // everybody has answered everything: this many seconds are left at most
export const RESULT_TIME = 4;           // everybody sees what won, then it is set up

const voters = game => [...game.players.values()].filter(p => !p.bot && p.away === null && !p.asleep).map(p => p.id);
const answers = (game, q) => { const here = new Set(voters(game)), list = q.options.map(() => []); for (const [id, i] of q.by) if (here.has(id)) list[i].push(id); return list; };
const finished = game => voters(game).filter(id => game.vote.questions.every(q => q.by.has(id))).length;

export function draw(list, n, rng) {
  const pool = [...list], picked = [];
  while (pool.length && picked.length < n) picked.push(...pool.splice(Math.floor(rng() * pool.length), 1));
  return picked;
}
// questions: [{ id, options, now }]; `now` is what is set already, if that is one of the options. One option is no choice.
export function openVote(game, questions, seconds) {
  const real = questions.filter(q => q.options.length > 1);
  game.vote = real.length ? { questions: real.map(q => ({ ...q, by: new Map() })), left: seconds, won: null } : null;
}
export function castVote(game, id, what, n) {
  const p = game.players.get(id), q = game.vote?.questions.find(x => x.id === what);
  if (!q || game.vote.won || !p || p.bot || !Number.isInteger(n) || q.options[n] === undefined) return;
  q.by.set(id, n);
}
// The most votes win. Among several with the most, what is set already stays; if that is not one of them, chance decides.
function winner(game, q, rng) {
  const votes = answers(game, q).map(v => v.length), most = Math.max(...votes), first = votes.flatMap((n, i) => (n === most ? [i] : [])), now = q.options.indexOf(q.now);
  return first.includes(now) ? now : first[Math.floor(rng() * first.length)];
}
// Time goes on: true when the ballot is closed and the result has been seen.
export function tickVote(game, dt, rng) {
  const v = game.vote, people = voters(game).length;
  if (!v.won && people > 0 && finished(game) === people) v.left = Math.min(v.left, ALL_IN);
  v.left -= dt;
  if (v.left > 0) return false;
  if (v.won) return true;
  v.won = v.questions.map(q => winner(game, q, rng)); v.left = RESULT_TIME;
  return false;
}
export const voteTimeLeft = game => (game.vote ? Math.max(0, game.vote.left) + (game.vote.won ? 0 : RESULT_TIME) : 0);
// Ends it, at whatever point it is: { mode, map } as far as they were asked, or null when there was no ballot.
export function closeVote(game, rng) {
  const v = game.vote; if (!v) return null;
  const won = v.won ?? v.questions.map(q => winner(game, q, rng)), here = new Set(voters(game)), cast = new Set(v.questions.flatMap(q => [...q.by.keys()].filter(id => here.has(id))));
  game.vote = null;
  return { chosen: Object.fromEntries(v.questions.map((q, i) => [q.id, q.options[won[i]]])), voted: cast.size, people: here.size };
}
// For everybody: who wants what, by player number, and in the end which option won.
export const voteView = game => (game.vote ? {
  left: Math.ceil(game.vote.left - 1e-6), voted: finished(game), voters: voters(game).length,
  ask: game.vote.questions.map((q, i) => { const now = q.options.indexOf(q.now); return { id: q.id, options: q.options, ...(now >= 0 && { now }), votes: answers(game, q), ...(game.vote.won && { won: game.vote.won[i] }) }; }),
} : null);
