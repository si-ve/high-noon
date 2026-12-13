// Totals over all matches, kept in a small JSON file (or only in memory when no file is given).
import fs from 'node:fs';
import path from 'node:path';

export function createLeaderboard(file) {
  const entries = new Map();                       // lower-case name -> entry
  if (file && fs.existsSync(file)) {
    try {
      for (const e of JSON.parse(fs.readFileSync(file, 'utf8'))) entries.set(e.name.toLowerCase(), e);
    } catch (err) {                                // keep the damaged file for the host instead of writing over it
      entries.clear(); fs.renameSync(file, file + '.bak');
      console.error(`Leaderboard file was unreadable, saved as ${file}.bak: ${err.message}`);
    }
  }
  function save() {
    if (!file) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify([...entries.values()], null, 1));
      fs.renameSync(file + '.tmp', file);          // never leave a half-written file behind
    } catch (err) { console.error('Could not save the leaderboard:', err.message); }
  }
  return {
    record(players, winner) {
      for (const p of players) {
        const key = p.name.toLowerCase();
        const e = entries.get(key) ?? { name: p.name, matches: 0, wins: 0, kills: 0, deaths: 0, headshots: 0 };
        e.name = p.name; e.matches++; e.wins += p.team === winner ? 1 : 0;
        e.kills += p.kills; e.deaths += p.deaths; e.headshots += p.headshots ?? 0;
        entries.set(key, e);
      }
      save();
    },
    top: (n = 10) => [...entries.values()].sort((a, b) => b.wins - a.wins || b.kills - a.kills || a.deaths - b.deaths).slice(0, n),
    reset() { entries.clear(); save(); },
  };
}
