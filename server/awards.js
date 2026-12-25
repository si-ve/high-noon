// Titles handed out at the end of a match. A title nobody earned is not handed out; on a tie the first keeps it.
import { WEAPONS } from '../shared/weapons.js';

const MIN_SHOTS = 15;                             // fewer prove nothing about an aim
/** @type {[string, string, (p: any) => number][]} */
const AWARDS = [
  ['Sharpshooter', '%', p => (p.shots >= MIN_SHOTS ? Math.round(p.shotsHit / p.shots * 100) : 0)],
  ['Deadeye', 'headshot', p => p.headshots],
  ['Demolition expert', 'dynamite job', p => p.plants + p.defuses],
  ['Gunslinger', 'kill', p => p.kills],
  ['Boot Hill regular', 'death', p => p.deaths],
  ['Powder monkey', 'keg kill', p => p.kegKills],
  ['Life of the party', 'piñata', p => p.pinatas],
];

export function computeAwards(players) {
  const out = [];
  for (const [title, unit, count] of AWARDS) {
    let best = null;
    for (const p of players) if (count(p) > 0 && (!best || count(p) > count(best))) best = p;
    if (best) out.push({ title, id: best.id, name: best.name, value: count(best), unit });
  }
  return out;
}
// The man (or woman) of a round: who did the job that won it, else the most kills on the side that won, then the most damage. Null
// when nobody did anything.
export function roundMvp(players, team, reason) {
  const side = players.filter(p => p.team === team), job = { defused: 'defused', explosion: 'planted' }[reason];
  const hero = job && side.find(p => p.roundJob === job);
  if (hero) return { id: hero.id, name: hero.name, why: `${job} the dynamite` };
  const best = side.reduce((a, p) => (!a || p.roundKills > a.roundKills || (p.roundKills === a.roundKills && p.roundDamage > a.roundDamage) ? p : a), null);
  return best?.roundKills > 0 ? { id: best.id, name: best.name, why: `${best.roundKills} kill${best.roundKills === 1 ? '' : 's'}` } : null;
}
// For everybody's own summary: the longest streak in one life and the longest shot that killed. Call after the streak went up.
export function noteFeat(p, victim, weaponId) {
  p.bestStreak = Math.max(p.bestStreak, p.streak);
  if (WEAPONS[weaponId]?.kind !== 'hitscan') return;
  const far = Math.round(Math.hypot(p.x - victim.x, p.z - victim.z));
  if (far > p.longest) { p.longest = far; p.longestGun = weaponId; }
}
export const taleOf = p => ({ id: p.id, kills: p.kills, deaths: p.deaths, streak: p.bestStreak, longest: p.longest, gun: p.longestGun, hits: p.shots >= MIN_SHOTS ? Math.round(p.shotsHit / p.shots * 100) : null });
