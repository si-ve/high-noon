// What a host would otherwise do by hand all evening: the next map and game after each match, the start when enough people are there,
// bots for the empty seats. Everything is off until it is switched on in the admin page, and is remembered in a file.
import fs from 'node:fs';
import path from 'node:path';
import { MAPS } from '../shared/maps.js';
import { MAX_PLAYERS, TEAMS } from '../shared/constants.js';
import { CHOICES, closeVote, draw, openVote, tickVote, voteTimeLeft } from './vote.js';
import { MODES } from '../shared/modes.js';
import { arena } from './modes.js';

export const AUTO_START_DELAY = 10;                    // seconds between "enough people" and the start
const FILL_EVERY = 0.5;                                // one bot comes or goes at a time
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const isMap = id => Object.hasOwn(MAPS, id);
const VALID = {
  rotation: v => ['off', 'order', 'random', 'vote'].includes(v),
  voteMode: v => typeof v === 'boolean',               // the players choose the game as well
  voteTime: v => whole(v, 5, 60),
  evenTeams: v => typeof v === 'boolean',              // after a match the sides are made anew, by how good everybody was
  playlist: v => Array.isArray(v) && v.length > 0 && v.every(isMap) && new Set(v).size === v.length,
  rounds: v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([id, n]) => isMap(id) && whole(n, 1, 30)),      // map -> rounds to win, instead of the usual
  autoStart: v => whole(v, 0, MAX_PLAYERS),            // this many people; 0: the host starts
  botFill: v => whole(v, 0, MAX_PLAYERS / 2),          // players a side, filled up with bots; 0: off
};
const REMEMBERED = ['roundTime', 'freezeTime', 'bombTime', 'deadCam', 'nightRounds', 'pinata', 'botSkill', 'mode', 'killsToWin', 'matchTime'];

export function createHost(game, { file = null, rng = Math.random, record = (..._) => {} } = {}) {
  const settings = { rotation: 'off', voteMode: false, voteTime: 15, evenTeams: false, playlist: Object.keys(MAPS), rounds: {}, autoStart: 0, botFill: 0 };
  let usualRounds = game.cfg.roundsToWin, last = game.phase, wait = null, fillIn = 0, asked = false;      // asked: there was a vote on the match that comes next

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
    if (changes?.map !== undefined || changes?.mode !== undefined) game.vote = null;      // the host has decided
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

  // What the players chose, put into force.
  function settle() {
    const r = closeVote(game, rng); if (!r) return {};
    game.setConfig({ ...r.chosen, ...(r.chosen.map && { roundsToWin: roundsOn(r.chosen.map) }) });
    record('vote', { mode: game.cfg.mode, map: game.map.id, voted: r.voted, people: r.people });
    return r.chosen;
  }
  function nextUp() {
    if (settle().map || settings.rotation === 'off') return;
    const list = settings.playlist, here = game.map.id, others = list.filter(id => id !== here);
    const id = settings.rotation === 'order' ? list[(list.indexOf(here) + 1) % list.length] : others.length ? others[Math.floor(rng() * others.length)] : here;
    game.setConfig({ map: id, roundsToWin: roundsOn(id) });
  }
  // `again`: the map that is set stands for election too (it has not been played yet).
  function ask({ mode, map, again = false }) {
    const here = game.map.id, others = settings.playlist.filter(id => id !== here), maps = again ? [here, ...draw(others, CHOICES - 1, rng)] : draw(others, CHOICES, rng);
    openVote(game, [...(mode ? [{ id: 'mode', options: Object.keys(MODES), now: game.cfg.mode }] : []), ...(map ? [{ id: 'map', options: maps, now: here }] : [])], settings.voteTime);
  }
  // The host asks before a match: for the first one of the evening, or because nobody likes what is set.
  function callVote() {
    const reason = game.phase !== 'lobby' ? 'not-in-lobby' : game.vote ? 'already-voting' : people() === 0 ? 'no-players' : null;
    if (reason) return { ok: false, reason };
    ask({ mode: true, map: true, again: true }); asked = true; return { ok: true };
  }
  function start() { if (game.phase === 'lobby') settle(); return game.startMatch(); }
  // Out of a running match as well: that one is over then.
  function next() {
    const list = settings.playlist, id = list[(list.indexOf(game.map.id) + 1) % list.length];
    game.vote = null; game.stopMatch(); last = game.phase; wait = null;
    game.setConfig({ map: id, roundsToWin: roundsOn(id) }); return { ok: true, map: id };
  }
  function even() {
    const before = new Map([...game.players.values()].map(p => [p, p.team])), r = game.balanceTeams();
    for (const [p, team] of before) if (!p.bot && p.team !== team) game.events.push({ type: 'moved', id: p.id, why: 'even' });
    return r;
  }
  // The one button: votes, starts, bots and sides by themselves. A match starts when two thirds of those who are there now are there.
  const night = () => settings.rotation === 'vote' && settings.voteMode && settings.evenTeams && settings.autoStart > 0 && settings.botFill > 0;
  const gameNight = on => set(on ? { rotation: 'vote', voteMode: true, evenTeams: true, botFill: settings.botFill || 4, autoStart: Math.max(2, Math.ceil(people() * 2 / 3)) } : { rotation: 'off', voteMode: false, evenTeams: false, botFill: 0, autoStart: 0 });
  // What the host does from inside the game (shared/protocol.js has the same list).
  const COMMANDS = { start, next, vote: callVote, balance: even, stop: () => { game.stopMatch(); return { ok: true }; }, pause: () => game.setPaused(!game.paused), night: () => gameNight(!night()) };
  const command = what => (Object.hasOwn(COMMANDS, what) ? COMMANDS[what]() : { ok: false, reason: 'invalid' });
  function tickBallot(dt) {
    if (game.paused || game.emptyFor !== null) return;
    const over = tickVote(game, dt, rng);
    if (game.phase === 'matchEnd') game.rounds.timeLeft = over ? 0 : voteTimeLeft(game) + 1;      // the end screen waits for the vote
    else if (over) settle();
  }
  const people = () => [...game.players.values()].filter(p => !p.bot && p.away === null && !p.asleep).length;
  function countDown(dt) {
    if (people() === 0) asked = false;                 // the next evening begins with a vote again
    if (!settings.autoStart || game.vote || people() < settings.autoStart) { wait = null; return; }
    if (!asked) { asked = true; ask({ mode: settings.voteMode, map: settings.rotation === 'vote', again: true }); if (game.vote) return; }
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
    settings, set, config, callVote, start, command, night,
    tick(dt) {
      if (game.phase !== last) {
        if (game.phase === 'lobby') { nextUp(); if (settings.evenTeams) even(); } else game.vote = null;
        if (game.phase === 'matchEnd') { asked = true; ask({ mode: settings.voteMode, map: settings.rotation === 'vote' }); }
        last = game.phase; wait = null;
      }
      if (game.vote) tickBallot(dt);
      if (game.phase === 'lobby') countDown(dt);
      if ((game.phase === 'lobby' || game.phase === 'freeze' || (arena(game) && game.phase === 'live')) && !game.paused && (fillIn -= dt) <= 0) { fillIn = FILL_EVERY; fill(); }
    },
  };
}
