// Titles handed out at the end of a match. A title nobody earned is not handed out; on a tie the first keeps it.
const AWARDS = [
  ['Sharpshooter', 'headshot', p => p.headshots],
  ['Demolition expert', 'dynamite job', p => p.plants + p.defuses],
  ['Gunslinger', 'kill', p => p.kills],
  ['Boot Hill regular', 'death', p => p.deaths],
  ['Powder monkey', 'keg kill', p => p.kegKills],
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
