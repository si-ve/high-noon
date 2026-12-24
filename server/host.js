// What a host would otherwise do by hand all evening: the next map after each match, the start when enough people are there,
// bots for the empty seats. Everything is off until it is switched on in the admin page, and is remembered in a file.
import fs from 'node:fs';
import path from 'node:path';
import { MAPS } from '../shared/maps.js';
import { MAX_PLAYERS, TEAMS } from '../shared/constants.js';
import { closeVote, openVote } from './vote.js';
import { arena } from './modes.js';

export const AUTO_START_DELAY = 10;                    // seconds between "enough people" and the start
const FILL_EVERY = 0.5;                                // one bot comes or goes at a time
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isMap = id => Object.hasOwn(MAPS, id);
const VALID = {
  rotation: v => ['off', 'order', 'random', 'vote'].includes(v),
  playlist: v => Array.isArray(v) && v.length > 0 && v.every(isMap) && new Set(v).size === v.length,
  rounds: v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([id, n]) => isMap(id) && whole(n, 1, 30)),      // map -> rounds to win, instead of the usual
  autoStart: v => whole(v, 0, MAX_PLAYERS),            // this many people; 0: the host starts
  botFill: v => whole(v, 0, MAX_PLAYERS / 2),          // players a side, filled up with bots; 0: off
};
const REMEMBERED = ['roundTime', 'freezeTime', 'bombTime', 'deadCam', 'nightRounds', 'botSkill', 'mode', 'killsToWin', 'matchTime'];

export function createHost(game, { file = null, rng = Math.random } = {}) {
  const settings = { rotation: 'off', playlist: Object.keys(MAPS), rounds: {}, autoStart: 0, botFill: 0 };
  let usualRounds = game.cfg.roundsToWin, last = game.phase, wait = null, fillIn = 0;

  function set(changes) {
    const wanted = changes && typeof changes === 'object' ? Object.keys(VALID).filter(k => changes[k] !== undefined) : null;
    if (!wanted || wanted.some(k => !VALID[k](changes[k]))) return { ok: false, reason: 'invalid' };
    for (const k of wanted) settings[k] = structuredClone(changes[k]);
    if (game.phase === 'lobby') game.cfg.roundsToWin = roundsOn(game.map.id);
    save(); return { ok: true };
  }
  const roundsOn = map => settings.rounds[map] ?? usualRounds;
  // The settings of the game itself. The rounds to win are the usual number; a map may have its own.
  function config(changes) {
    const r = game.setConfig(changes); if (!r.ok) return r;
    if (changes?.roundsToWin !== undefined) usualRounds = changes.roundsToWin;
    else if (changes?.map !== undefined) game.cfg.roundsToWin = roundsOn(changes.map);
    save(); return r;
  }

  function load() {
    if (!file || !fs.existsSync(file)) return;
    try {
      const { game: g = {}, host = {} } = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!config({ ...g }).ok || !set(host).ok) console.error(`Some settings in ${file} were not valid and are left out`);
    } catch (err) {                                    // keep the damaged file for the host instead of writing over it
      try { fs.renameSync(file, file + '.bak'); } catch { /* it stays where it is */ }
      console.error(`Settings file was unreadable, saved as ${file}.bak: ${err.message}`);
    }
  }
  let loading = true;
  function save() {
    if (!file || loading) return;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify({ game: { map: game.map.id, roundsToWin: usualRounds, ...Object.fromEntries(REMEMBERED.map(k => [k, game.cfg[k]])) }, host: settings }, null, 1));
      fs.renameSync(file + '.tmp', file);
    } catch (err) { console.error('Could not save the settings:', err.message); }
  }
  load(); loading = false;

  function nextMap() {
    const chosen = closeVote(game, rng);
    if (settings.rotation === 'off') return;
    const list = settings.playlist, here = game.map.id, others = list.filter(id => id !== here);
    const id = chosen ?? (settings.rotation === 'order' ? list[(list.indexOf(here) + 1) % list.length] : others.length ? others[Math.floor(rng() * others.length)] : here);
    game.setConfig({ map: id, roundsToWin: roundsOn(id) });
  }
  const people = () => [...game.players.values()].filter(p => !p.bot && p.away === null && !p.asleep).length;
  function countDown(dt) {
    if (!settings.autoStart || people() < settings.autoStart) { wait = null; return; }
    const before = wait === null ? Infinity : Math.ceil(wait);
    wait = wait === null ? AUTO_START_DELAY : wait - dt;
    if (wait <= 0) { wait = null; game.startMatch(); }
    else if (Math.ceil(wait) < before) game.events.push({ type: 'autostart', seconds: Math.ceil(wait) });
  }
  function fill() {
    if (!settings.botFill || people() === 0) return;
    const all = game.teamCounts(p => !p.asleep), own = game.teamCounts(p => !p.bot && !p.asleep), seats = Math.min(MAX_PLAYERS / 2, Math.max(settings.botFill, own.outlaws, own.lawmen));
    const full = TEAMS.find(t => all[t] > seats), short = TEAMS.find(t => all[t] < seats);
    if (full) { const bot = [...game.players.values()].findLast(p => p.bot && p.team === full); if (bot) return void game.removeBot(bot.id); }
    if (short) { const r = game.addBot(short); if (r.ok) r.player.placed = false; }
  }
  return {
    settings, set, config,
    tick(dt) {
      if (game.phase !== last) {
        if (game.phase === 'lobby') nextMap(); else game.vote = null;
        if (game.phase === 'matchEnd' && settings.rotation === 'vote') openVote(game, settings.playlist.filter(id => id !== game.map.id), rng);
        last = game.phase; wait = null;
      }
      if (game.phase === 'lobby') countDown(dt);
      if ((game.phase === 'lobby' || game.phase === 'freeze' || (arena(game) && game.phase === 'live')) && !game.paused && (fillIn -= dt) <= 0) { fillIn = FILL_EVERY; fill(); }
    },
  };
}
