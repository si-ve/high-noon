// Totals over all matches, kept in a small JSON file (or only in memory when no file is given).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const hashOf = token => createHash('sha256').update(String(token)).digest('hex').slice(0, 16);

export function createLeaderboard(file) {
  // A player is told apart by the token of the browser (kept only as a hash), a name alone only for old files and
  // for players without one. Two people called Ann are then two entries, and one person renaming is still one.
  const entries = new Map();                       // 'n:' + lower-case name, or 'u:' + hash of the token -> entry
  if (file && fs.existsSync(file)) {
    try {
      for (const e of JSON.parse(fs.readFileSync(file, 'utf8'))) entries.set(e.id ? 'u:' + e.id : 'n:' + e.name.toLowerCase(), e);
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
    // A win counts by the share of the match somebody was there for: joining the winners for the last round is not a whole win.
    record(players, winner, rounds = 0) {
      for (const p of players) {
        const id = p.token ? hashOf(p.token) : null;
        let key = id ? 'u:' + id : 'n:' + p.name.toLowerCase();
        const old = id && !entries.has(key) ? entries.get('n:' + p.name.toLowerCase()) : null;
        if (old && !old.id) { entries.delete('n:' + p.name.toLowerCase()); entries.set(key, old); old.id = id; }   // an old name-only entry is claimed by its first token
        const e = entries.get(key) ?? { name: p.name, ...(id && { id }), matches: 0, wins: 0, kills: 0, deaths: 0, headshots: 0 };
        e.name = p.name; e.matches++; e.wins += p.team !== winner ? 0 : rounds > 0 ? Math.min(1, (p.rounds ?? rounds) / rounds) : 1;
        e.kills += p.kills; e.deaths += p.deaths; e.headshots += p.headshots ?? 0;
        entries.set(key, e);
      }
      save();
    },
    // Kills for each death, drawn towards 1 as long as there is little to go by.
    skill(token) { const e = token && entries.get('u:' + hashOf(token)); return e ? (e.kills + 8) / (e.deaths + 8) : 1; },
    top: (n = 10) => [...entries.values()].sort((a, b) => b.wins - a.wins || b.kills - a.kills || a.deaths - b.deaths).slice(0, n).map(({ id, ...shown }) => ({ ...shown, wins: Math.round(shown.wins * 10) / 10 })),
    reset() { entries.clear(); save(); },
  };
}
