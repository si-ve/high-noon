// Where people die: one line per death, for the map viewer (/maps). No names. Only on the host's own machine: data/ is not in
// the repository. Without a file (tests) the deaths stay in memory.
import fs from 'node:fs';
import path from 'node:path';

export const MAX_DEATH_BYTES = 2 * 1024 * 1024;           // about 20,000 deaths; one older file is kept next to it
const place = p => [p.x, p.y, p.z].map(v => Math.round(v * 10) / 10 + 0);
const read = file => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : []).flatMap(line => { try { const d = JSON.parse(line); return Array.isArray(d?.at) ? [d] : []; } catch { return []; } });

export function createDeathLog(file) {
  const memory = []; let complained = false;
  return {
    note(map, victim, killer, weapon) {
      const d = { map, team: victim.team, at: place(victim), ...(killer && killer !== victim && killer.x !== undefined && { from: place(killer) }), weapon, ...(victim.bot && { bot: true }) };
      if (!file) return void memory.push(d);
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        if (fs.existsSync(file) && fs.statSync(file).size >= MAX_DEATH_BYTES) fs.renameSync(file, file + '.old');
        fs.appendFileSync(file, JSON.stringify(d) + '\n');
      } catch (err) { if (!complained) { complained = true; console.error('Could not write down a death:', err.message); } }
    },
    of: map => (file ? [...read(file + '.old'), ...read(file)] : memory).filter(d => d.map === map),
  };
}
