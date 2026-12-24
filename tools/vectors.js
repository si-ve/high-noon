// The numbers behind the nine areas in which the game keeps improving, for the skill in .claude/skills/vectors.
//   npm run vectors              what the host's own files know (data/), and the code
//   npm run vectors -- --play 60   also 60 rounds of bots against bots on every map (a few minutes)
// It only reads. It prints counts and never a name, so that they can go into docs/vectors.md.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../shared/maps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NIGHT = 6 * 3600 * 1000;                            // a longer pause than this in the log starts another game night
const LOST = new Set([1005, 1006]);                       // the connection was gone without a goodbye
const pct = (n, of) => (of ? `${Math.round(100 * n / of)} %` : '-');
const count = (list, of) => { const n = new Map(); for (const e of list) n.set(of(e), (n.get(of(e)) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); };
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];
const sum = (list, key) => list.reduce((n, e) => n + (e[key] ?? 0), 0);

// data/connections.log, one event a line. Whoever drops out gets the device they joined with.
export function parseLog(text) {
  const device = new Map(), events = [];
  for (const line of text.split('\n')) {
    const [, at, event, rest] = /^(\d{4}-\S+Z) ([\w-]+) ?(.*)$/.exec(line) ?? []; if (!at) continue;
    const e = { at: Date.parse(at), event };
    for (const [, key, quoted, plain] of rest.matchAll(/(\w+)=(?:("(?:[^"\\]|\\.)*")|(\S+))/g)) { const v = quoted ? JSON.parse(quoted) : plain; e[key] = /^\d+s?$/.test(plain ?? '') ? parseInt(plain, 10) : v; }
    if (e.event === 'join' || e.event === 'rejoin') device.set(e.id, e.device); else if (e.id !== undefined) e.device ??= device.get(e.id);
    events.push(e);
  }
  return events;
}
export function evening(events) {
  const nights = [];
  for (const e of events) { if (!nights.length || e.at - nights.at(-1).at(-1).at > NIGHT) nights.push([]); nights.at(-1).push(e); }
  return nights.map(list => {
    const joins = list.filter(e => e.event === 'join'), lost = list.filter(e => e.event === 'drop' && LOST.has(e.code)), on = device => joins.filter(e => e.device === device).length;
    // What was played (server/matchlog.js). A match without an end was cut off with the server.
    const matches = [], guest = joins[0]?.at;
    for (const e of list) {
      if (e.event === 'match-start') matches.push({ at: e.at, map: e.map, mode: e.mode, people: e.phones + e.computers, minutes: 0, finished: false });
      else if (e.event === 'match-end' && matches.length) Object.assign(matches.at(-1), { minutes: Math.round(e.after / 60), finished: e.winner !== 'nobody' });
    }
    const frames = Object.fromEntries(['phone', 'computer'].flatMap(device => { const own = list.filter(e => e.event === 'frames' && e.device === device); return own.length ? [[device, { fps: middle(own.map(e => e.fps)), low: middle(own.map(e => e.low)), devices: new Set(own.map(e => e.id)).size }]] : []; }));
    return { matches, frames, firstMatch: matches.length && guest ? Math.round((matches[0].at - guest) / 60000) : null, asleep: list.filter(e => e.event === 'asleep').length, day: new Date(list[0].at).toISOString().slice(0, 10), minutes: Math.round((list.at(-1).at - list[0].at) / 60000), phones: on('phone'), computers: on('computer'), lost: lost.length, lostPhones: lost.filter(e => e.device === 'phone').length,
      quiet: list.filter(e => e.event === 'drop').map(e => e.silent ?? 0).filter(s => s >= 10), back: list.filter(e => e.event === 'rejoin').length, kicked: list.filter(e => e.event === 'kick').length, errors: list.filter(e => e.event === 'browser-error').length };
  });
}
export function gunfight(deaths) {
  if (!deaths.length) return ['no deaths written down yet'];
  const far = deaths.filter(d => d.from).map(d => Math.hypot(d.at[0] - d.from[0], d.at[2] - d.from[2]));
  return [`deaths written down: ${deaths.length}; by weapon: ${count(deaths, d => d.weapon).slice(0, 6).map(([w, n]) => `${w} ${pct(n, deaths.length)}`).join(', ')}`, ...(far.length ? [`distance of a kill: half within ${Math.round(middle(far))} m`] : [])];
}
// Kills for each death on phones and on computers: the hall of fame has no devices, the log does. Matched by name, so only roughly.
function devices(events, board) {
  const device = new Map(events.filter(e => e.device && e.name).map(e => [String(e.name).toLowerCase(), e.device]));
  return ['phone', 'computer'].map(d => { const own = board.filter(e => device.get(e.name.toLowerCase()) === d), k = sum(own, 'kills'), n = sum(own, 'deaths'); return `kills for each death on a ${d}: ${n ? (k / n).toFixed(2) : '-'} (${own.length} people, ${sum(own, 'matches')} matches played)`; });
}
const files = (dir, ending) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).filter(f => f.isFile() && ending.test(f.name)).map(f => path.join(dir, f.name).replaceAll('\\', '/'));
const lines = file => fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n').length;
const kB = dir => Math.round(fs.readdirSync(path.join(ROOT, dir), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).reduce((n, f) => n + fs.statSync(path.join(f.parentPath, f.name)).size, 0) / 1024);

export function report({ log, board, deaths, played = [] }) {
  const events = parseLog(log), nights = evening(events), last = nights.at(-1), all = nights.flatMap(n => n.matches), smooth = last?.frames ?? {};
  const tally = (list, of) => count(list, of).map(([what, n]) => `${what} ${n}`).join(', '), pace = f => (f ? `${f.fps} (slow moments ${f.low})` : '-');
  const areas = {
    'A Gunfight': [...gunfight(deaths), `headshots: ${pct(sum(board, 'headshots'), sum(board, 'kills'))} of ${sum(board, 'kills')} kills`],
    'B Rules and modes': all.length ? [`${all.length} matches: ${tally(all, m => m.map)}; ${tally(all, m => m.mode)}; ${all.filter(m => !m.finished).length} stopped early`] : ['no matches written down yet'],
    'C Maps': Object.keys(MAPS).map(id => `${id}: ${deaths.filter(d => d.map === id).length} deaths written down (${deaths.filter(d => d.map === id && d.bot).length} of bots)`),
    'D Bots': played.length ? played : ['not measured: npm run vectors -- --play 60'],
    'E Phones': [`people on the last night: ${last ? `phones ${last.phones}, computers ${last.computers}` : '-'}`, ...devices(events, board), `frames a second on the last night: phones ${pace(smooth.phone)}, computers ${pace(smooth.computer)}`],
    'F Connection and speed': nights.length ? nights.slice(-3).map(n => `${n.day}: ${n.minutes} min, connections lost ${n.lost} (phones ${n.lostPhones}), came back ${n.back}, errors in browsers ${n.errors}, silent before they went (s): ${n.quiet.join(', ') || 'none'}`) : ['no connections written down yet'],
    'G Look and sound': [`pictures ${kB('public/art')} kB, sounds ${kB('public/sounds')} kB; no number says how it looks`],
    'H Game night': [`last night: ${last?.matches.length ? `first match after ${last.firstMatch} min, ${sum(last.matches, 'minutes')} of ${last.minutes} min played` : 'no matches written down'}`, `nights in the log: ${nights.length}; kicked on the last one: ${last?.kicked ?? '-'}`, `hall of fame: ${board.length} people, ${board.filter(e => e.matches > 1).length} of them for more than one match`],
    'I Clean code': [['server', 'server'], ['page', 'public/js'], ['shared', 'shared'], ['tests', 'test']].map(([name, dir]) => {
      const all = files(dir, /\.js$/).map(f => [f, lines(f)]).sort((a, b) => b[1] - a[1]);
      return `${name}: ${all.length} files, ${all.reduce((n, [, l]) => n + l, 0)} lines; longest ${all.slice(0, 3).map(([f, l]) => `${path.posix.basename(f)} ${l}`).join(', ')}`;
    }),
  };
  return Object.entries(areas).map(([area, found]) => [area, ...found].join('\n  ')).join('\n\n');
}
const read = name => { const f = path.join(ROOT, 'data', name); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
function play(rounds) {
  return Object.keys(MAPS).map(id => {
    const said = execFileSync(process.execPath, ['tools/map-balance.js', id, String(rounds), '4'], { cwd: ROOT, encoding: 'utf8' });
    return `${id}: Outlaws won ${/Outlaws won \d+ \((\d+ %)\)/.exec(said)?.[1]} of ${rounds} rounds, ${/dynamite planted: (.*)/.exec(said)?.[1]}`;
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--play'), deaths = [read('deaths.jsonl.old'), read('deaths.jsonl')].join('\n').split('\n').flatMap(l => { try { const d = JSON.parse(l); return Array.isArray(d?.at) ? [d] : []; } catch { return []; } });
  console.log(report({ log: read('connections.log'), board: JSON.parse(read('leaderboard.json') || '[]'), deaths, played: at > 0 ? play(Number(process.argv[at + 1]) || 60) : [] }));
}
